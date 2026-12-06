import express from 'express';
import cors from 'cors';
import { pool } from './db.js';

const app = express();
const port = Number(process.env.PORT ?? 4000);
const allowedOrigins = (
  process.env.CORS_ORIGIN ??
  'https://musicfox.live,https://www.musicfox.live,http://localhost:5173'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
  })
);
app.use(express.json());

const DEMO_USER_ID = '11111111-1111-1111-1111-111111111111';

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ ok: true, database: 'postgresql', domain: process.env.APP_DOMAIN ?? 'musicfox.live' });
  } catch (err) {
    res.status(500).json({ ok: false, database: 'postgresql', error: String(err) });
  }
});

app.get('/api/me', async (_req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, email, display_name, membership_tier, fox_points, ad_views_count, creator_earnings_won FROM users WHERE id = $1',
      [DEMO_USER_ID]
    );
    res.json(result.rows[0] ?? null);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.patch('/api/me/membership', async (req, res) => {
  const tier = req.body?.membership_tier;
  if (tier !== 'free' && tier !== 'premium') {
    res.status(400).json({ error: 'membership_tier must be free or premium' });
    return;
  }
  try {
    const result = await pool.query(
      'UPDATE users SET membership_tier = $1 WHERE id = $2 RETURNING id, email, display_name, membership_tier, fox_points, ad_views_count, creator_earnings_won',
      [tier, DEMO_USER_ID]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/tracks', async (_req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM tracks ORDER BY created_at DESC'
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/tracks', async (req, res) => {
  const { title, artist, genre, moods, ai_tool, ai_prompt, audio_url } = req.body ?? {};
  if (!title || !artist || !genre) {
    res.status(400).json({ error: 'title, artist, genre are required' });
    return;
  }
  try {
    const result = await pool.query(
      `INSERT INTO tracks (creator_user_id, title, artist, genre, moods, is_ai_generated, ai_tool, ai_prompt, audio_url)
       VALUES ($1, $2, $3, $4, $5, TRUE, $6, $7, $8)
       RETURNING *`,
      [
        DEMO_USER_ID,
        title,
        artist,
        genre,
        Array.isArray(moods) && moods.length > 0 ? moods : ['휴식'],
        ai_tool ?? 'Suno v4',
        ai_prompt ?? '',
        audio_url ?? null,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// Record ad completion: 20% (15 FP) to logged-in listener, 60% (45 won) to AI track creator
app.post('/api/ads/complete', async (req, res) => {
  const { track_id } = req.body ?? {};
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO ad_events (listener_user_id, track_id, ad_revenue_won, listener_reward_fp, creator_share_won, platform_share_won)
       VALUES ($1, $2, 75, 15, 45, 15)`,
      [DEMO_USER_ID, track_id ?? null]
    );

    const userRes = await client.query(
      `UPDATE users
       SET fox_points = fox_points + 15,
           ad_views_count = ad_views_count + 1
       WHERE id = $1
       RETURNING id, email, display_name, membership_tier, fox_points, ad_views_count, creator_earnings_won`,
      [DEMO_USER_ID]
    );

    await client.query(
      `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
       VALUES ($1, 'listener_ad_reward', 15, '광고 시청 완료 청취 리워드 (+15 FP)')`,
      [DEMO_USER_ID]
    );

    if (track_id) {
      const trkRes = await client.query(
        `UPDATE tracks
         SET ad_impressions = ad_impressions + 1,
             earnings_won = earnings_won + 45
         WHERE id = $1
         RETURNING creator_user_id`,
        [track_id]
      );
      const creatorId = trkRes.rows[0]?.creator_user_id;
      if (creatorId) {
        await client.query(
          `UPDATE users SET creator_earnings_won = creator_earnings_won + 45 WHERE id = $1`,
          [creatorId]
        );
      }
    }

    await client.query('COMMIT');
    res.json({ user: userRes.rows[0], reward_fp: 15 });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.listen(port, () => {
  console.log(`MusicFox PostgreSQL API listening on http://localhost:${port}`);
});
