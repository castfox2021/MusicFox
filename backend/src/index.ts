import fs from 'node:fs';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import express from 'express';
import cors from 'cors';
import { migrateSchema, pool, USER_PUBLIC_COLUMNS } from './db.js';
import {
  generateOneTimeCode,
  hashOneTimeToken,
  sendAuthActionEmail,
  timingSafeEqualHex,
} from './authTokens.js';
import {
  optionalAuth,
  requireAuth,
  signAdSessionToken,
  signAuthToken,
  signPlaySessionToken,
  verifyAdSessionTokenDetails,
  verifyAuthToken,
  verifyPlaySessionTokenDetails,
  type AuthedRequest,
} from './auth.js';
import {
  isJwsToken,
  verifyAppleServerNotificationV2,
  verifyAppleStoreKit2Jws,
} from './appleIap.js';
import {
  verifyAppleIdToken,
  verifyGoogleIdToken,
  type VerifiedSocialProfile,
} from './oauth.js';
import { checkAdRewardEligibility } from './antiFraud.js';
import {
  activatePremiumSubscription,
  PREMIUM_PRICE_WON,
  SubscriptionConflictError,
  syncExpiredSubscriptionsForUser,
  updateSubscriptionByExternalId,
  verifyWebhookHmac,
} from './payments.js';
import {
  getGoogleServiceAccountCredentials,
  verifyGooglePlaySubscription,
} from './googlePlay.js';
import {
  buildMediaKey,
  computeStoredMediaSha256,
  createPresignedUploadUrl,
  createSignedPlaybackUrl,
  ensureLocalDirForKey,
  getAvatarMimeType,
  getR2Bucket,
  getR2Client,
  isR2Enabled,
  resolveSafeLocalPath,
  saveAvatarBuffer,
  verifyLocalStreamSignature,
  verifyLocalUploadSignature,
} from './storage.js';
import { GetObjectCommand } from '@aws-sdk/client-s3';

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

function getApiOrigin(req: express.Request): string {
  const proto = req.headers['x-forwarded-proto'] ?? req.protocol;
  const host = req.headers['x-forwarded-host'] ?? req.get('host') ?? `localhost:${port}`;
  return `${proto}://${host}`;
}

export interface AdConfig {
  interstitial_interval_tracks: number;
  new_user_ad_free_days: number;
  first_social_login_trial_days: number;
  interstitial_mode: 'auto' | 'rewarded_prompt' | 'off';
  rewarded_ad_fp: number;
  interstitial_ad_fp: number;
  ad_provider: 'adsense' | 'house';
  adsense_client_id: string;
  adsense_slot_id: string;
}

const DEFAULT_AD_CONFIG: AdConfig = {
  interstitial_interval_tracks: 8,
  new_user_ad_free_days: 7,
  first_social_login_trial_days: 3,
  interstitial_mode: 'auto',
  rewarded_ad_fp: 15,
  interstitial_ad_fp: 5,
  ad_provider: process.env.ADSENSE_CLIENT_ID ? 'adsense' : 'house',
  adsense_client_id: (process.env.ADSENSE_CLIENT_ID ?? '').trim(),
  adsense_slot_id: (process.env.ADSENSE_SLOT_ID ?? '').trim(),
};

async function getAdConfig(): Promise<AdConfig> {
  try {
    const res = await pool.query(
      "SELECT value FROM app_settings WHERE key = 'ad_config' LIMIT 1"
    );
    const val = res.rows[0]?.value;
    if (!val || typeof val !== 'object') return DEFAULT_AD_CONFIG;
    return {
      ...DEFAULT_AD_CONFIG,
      ...val,
    };
  } catch {
    return DEFAULT_AD_CONFIG;
  }
}

app.get('/api/config/ads', async (_req, res) => {
  const config = await getAdConfig();
  res.json(config);
});

app.get('/ads.txt', async (_req, res) => {
  const config = await getAdConfig();
  const rawClient = (config.adsense_client_id || process.env.ADSENSE_CLIENT_ID || '').trim();
  const pubId = rawClient.startsWith('ca-pub-')
    ? rawClient.slice(3)
    : rawClient.startsWith('pub-')
      ? rawClient
      : '';
  res.type('text/plain; charset=utf-8');
  if (!pubId) {
    res.status(404).send('# Google AdSense publisher ID (ADSENSE_CLIENT_ID) is not configured yet.\n');
    return;
  }
  res.send(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`);
});

function hasValidAdminKey(req: express.Request): { configured: boolean; valid: boolean } {
  const adminKey = process.env.ADMIN_KEY;
  if (!adminKey) return { configured: false, valid: false };
  const provided = String(req.headers['x-admin-key'] ?? '');
  if (!provided) return { configured: true, valid: false };
  const a = Buffer.from(adminKey, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  return {
    configured: true,
    valid: a.length === b.length && crypto.timingSafeEqual(a, b),
  };
}

async function getBearerUserRole(req: express.Request): Promise<{ userId: string; role: string } | null> {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return null;
  const payload = verifyAuthToken(header.slice(7));
  if (!payload?.userId) return null;
  const result = await pool.query('SELECT id, role FROM users WHERE id = $1', [payload.userId]);
  const row = result.rows[0];
  if (!row) return null;
  return { userId: String(row.id), role: String(row.role ?? 'user') };
}

async function requireAdmin(
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const keyCheck = hasValidAdminKey(req);
  if (keyCheck.valid) {
    next();
    return;
  }
  const actor = await getBearerUserRole(req).catch(() => null);
  if (actor?.role === 'admin') {
    req.userId = actor.userId;
    next();
    return;
  }
  if (!keyCheck.configured && !req.headers.authorization) {
    res.status(503).json({ error: 'ADMIN_KEY is not configured on the server' });
    return;
  }
  res.status(403).json({ error: 'Forbidden: admin permission required' });
}

async function requireModerator(
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const keyCheck = hasValidAdminKey(req);
  if (keyCheck.valid) {
    next();
    return;
  }
  const actor = await getBearerUserRole(req).catch(() => null);
  if (actor && (actor.role === 'moderator' || actor.role === 'admin')) {
    req.userId = actor.userId;
    next();
    return;
  }
  res.status(403).json({ error: 'Forbidden: moderator or admin permission required' });
}

app.patch('/api/admin/users/:userId/role', requireAdmin, async (req, res) => {
  const role = String(req.body?.role ?? '');
  if (role !== 'user' && role !== 'moderator' && role !== 'admin') {
    res.status(400).json({ error: 'role must be user, moderator, or admin' });
    return;
  }
  try {
    const result = await pool.query(
      `UPDATE users SET role = $2 WHERE id::text = $1 RETURNING ${USER_PUBLIC_COLUMNS}`,
      [req.params.userId, role]
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ ok: true, user: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/admin/users', requireAdmin, async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const result = q
    ? await pool.query(
        `SELECT ${USER_PUBLIC_COLUMNS}
         FROM users
         WHERE email ILIKE $1 OR display_name ILIKE $1
         ORDER BY created_at DESC
         LIMIT 50`,
        [`%${q}%`]
      )
    : await pool.query(
        `SELECT ${USER_PUBLIC_COLUMNS}
         FROM users
         ORDER BY created_at DESC
         LIMIT 50`
      );
  res.json(result.rows);
});

app.get('/api/admin/ads', requireAdmin, async (_req, res) => {
  const config = await getAdConfig();
  res.json(config);
});

app.get('/api/admin/payouts', requireAdmin, async (_req, res) => {
  try {
    const result = await pool.query(
      `SELECT p.id, p.user_id, p.amount_won, p.bank_name, p.account_number, p.account_holder,
              p.status, p.failure_reason, p.created_at, p.updated_at,
              u.display_name, u.email
       FROM payout_requests p
       LEFT JOIN users u ON u.id = p.user_id
       ORDER BY p.created_at DESC
       LIMIT 100`
    );
    res.json({ payouts: result.rows });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.patch('/api/admin/payouts/:payoutId', requireAdmin, async (req, res) => {
  const { status, failure_reason } = req.body ?? {};
  if (status !== 'processing' && status !== 'paid' && status !== 'failed') {
    res.status(400).json({ error: 'status must be processing, paid, or failed' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const existingRes = await client.query(
      `SELECT id, user_id, amount_won, status
       FROM payout_requests
       WHERE id = $1
       FOR UPDATE`,
      [req.params.payoutId]
    );
    const existing = existingRes.rows[0];
    if (!existing) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Payout request not found' });
      return;
    }
    if (existing.status === 'paid' || existing.status === 'failed') {
      await client.query('ROLLBACK');
      res.status(409).json({ error: `Payout already finalized (${existing.status})` });
      return;
    }

    const reasonText =
      status === 'failed'
        ? String(failure_reason ?? '송금 실패로 인한 잔액 환원').slice(0, 200)
        : '';

    const updated = await client.query(
      `UPDATE payout_requests
       SET status = $2, failure_reason = $3, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [req.params.payoutId, status, reasonText]
    );

    if (status === 'failed') {
      const refundWon = Number(existing.amount_won ?? 0);
      if (refundWon > 0) {
        await client.query(
          `UPDATE users SET creator_earnings_won = creator_earnings_won + $2 WHERE id = $1`,
          [existing.user_id, refundWon]
        );
        await client.query(
          `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
           VALUES ($1, 'creator_withdraw', $2, $3)`,
          [existing.user_id, refundWon, `출금 실패 환원 (+₩${refundWon.toLocaleString()})`]
        );
      }
    }

    await client.query('COMMIT');
    res.json({ ok: true, payout: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.put('/api/admin/ads', requireAdmin, async (req, res) => {
  const current = await getAdConfig();
  const body = req.body ?? {};
  const mode = body.interstitial_mode;
  const next: AdConfig = {
    interstitial_interval_tracks: Math.max(
      1,
      Math.min(50, Number(body.interstitial_interval_tracks ?? current.interstitial_interval_tracks) || current.interstitial_interval_tracks)
    ),
    new_user_ad_free_days: Math.max(
      0,
      Math.min(90, Number(body.new_user_ad_free_days ?? current.new_user_ad_free_days) || 0)
    ),
    first_social_login_trial_days: Math.max(
      0,
      Math.min(30, Number(body.first_social_login_trial_days ?? current.first_social_login_trial_days) || 0)
    ),
    interstitial_mode:
      mode === 'auto' || mode === 'rewarded_prompt' || mode === 'off'
        ? mode
        : current.interstitial_mode,
    rewarded_ad_fp: Math.max(
      1,
      Math.min(200, Number(body.rewarded_ad_fp ?? current.rewarded_ad_fp) || current.rewarded_ad_fp)
    ),
    interstitial_ad_fp: Math.max(
      0,
      Math.min(100, Number(body.interstitial_ad_fp ?? current.interstitial_ad_fp) ?? current.interstitial_ad_fp)
    ),
    ad_provider:
      body.ad_provider === 'adsense' || body.ad_provider === 'house'
        ? body.ad_provider
        : current.ad_provider,
    adsense_client_id:
      typeof body.adsense_client_id === 'string'
        ? body.adsense_client_id.trim().slice(0, 64)
        : current.adsense_client_id,
    adsense_slot_id:
      typeof body.adsense_slot_id === 'string'
        ? body.adsense_slot_id.trim().slice(0, 32)
        : current.adsense_slot_id,
  };

  try {
    await pool.query(
      `INSERT INTO app_settings (key, value, updated_at)
       VALUES ('ad_config', $1::jsonb, NOW())
       ON CONFLICT (key)
       DO UPDATE SET value = $1::jsonb, updated_at = NOW()`,
      [JSON.stringify(next)]
    );
    res.json(next);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/admin/tracks', requireModerator, async (req, res) => {
  const status = String(req.query.status ?? 'pending');
  try {
    const result =
      status === 'all'
        ? await pool.query(
            `SELECT t.*, u.email AS creator_email, u.display_name AS creator_display_name
             FROM tracks t
             LEFT JOIN users u ON u.id = t.creator_user_id
             ORDER BY t.created_at DESC
             LIMIT 100`
          )
        : await pool.query(
            `SELECT t.*, u.email AS creator_email, u.display_name AS creator_display_name
             FROM tracks t
             LEFT JOIN users u ON u.id = t.creator_user_id
             WHERE t.moderation_status = $1
             ORDER BY t.created_at DESC
             LIMIT 100`,
            [status]
          );
    const rows = await attachSignedThumbnails(result.rows, getApiOrigin(req));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.patch('/api/admin/tracks/:trackId/moderation', requireModerator, async (req, res) => {
  const { status, note, copyright_blocked } = req.body ?? {};
  if (status !== 'approved' && status !== 'rejected' && status !== 'pending') {
    res.status(400).json({ error: 'status must be approved, rejected, or pending' });
    return;
  }
  const noteText = typeof note === 'string' ? note.trim().slice(0, 500) : '';
  const isCopyrightBlocked = status === 'rejected' && copyright_blocked === true;
  try {
    const result = await pool.query(
      `UPDATE tracks
       SET moderation_status = $2,
           moderation_note = $3,
           reviewed_at = CASE WHEN $2 = 'pending' THEN NULL ELSE NOW() END,
           copyright_status = CASE
             WHEN $2 = 'approved' THEN 'clear'
             WHEN $4::boolean THEN 'blocked'
             ELSE copyright_status
           END,
           copyright_note = CASE
             WHEN $2 = 'approved' THEN ''
             WHEN $4::boolean THEN CASE WHEN $3 <> '' THEN $3 ELSE '저작권 침해 또는 권리자 요청으로 차단됨' END
             ELSE copyright_note
           END
       WHERE id::text = $1
       RETURNING *`,
      [req.params.trackId, status, noteText, isCopyrightBlocked]
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'Track not found' });
      return;
    }
    res.json({ ok: true, track: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/admin/reports', requireModerator, async (req, res) => {
  const status = String(req.query.status ?? 'open');
  try {
    const result =
      status === 'all'
        ? await pool.query(
            `SELECT r.*, u.email AS reporter_email
             FROM reports r
             LEFT JOIN users u ON u.id = r.reporter_user_id
             ORDER BY r.created_at DESC
             LIMIT 100`
          )
        : await pool.query(
            `SELECT r.*, u.email AS reporter_email
             FROM reports r
             LEFT JOIN users u ON u.id = r.reporter_user_id
             WHERE r.status = $1
             ORDER BY r.created_at DESC
             LIMIT 100`,
            [status]
          );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.patch('/api/admin/reports/:reportId', requireModerator, async (req, res) => {
  const { status, resolution_note, reject_track } = req.body ?? {};
  if (status !== 'reviewed' && status !== 'dismissed') {
    res.status(400).json({ error: 'status must be reviewed or dismissed' });
    return;
  }
  const noteText = typeof resolution_note === 'string' ? resolution_note.trim().slice(0, 500) : '';
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const updated = await client.query(
      `UPDATE reports
       SET status = $2, resolution_note = $3, reviewed_at = NOW()
       WHERE id::text = $1
       RETURNING *`,
      [req.params.reportId, status, noteText]
    );
    const report = updated.rows[0];
    if (!report) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Report not found' });
      return;
    }
    if (reject_track === true && report.target_type === 'track') {
      await client.query(
        `UPDATE tracks
         SET moderation_status = 'rejected',
             moderation_note = CASE WHEN $2 <> '' THEN $2 ELSE '신고 검토 후 비공개 처리됨' END,
             reviewed_at = NOW()
         WHERE id::text = $1`,
        [report.target_id, noteText]
      );
    }
    await client.query('COMMIT');
    res.json({ ok: true, report });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({
      ok: true,
      database: 'postgresql',
      storage: isR2Enabled() ? 'r2' : 'local',
      domain: process.env.APP_DOMAIN ?? 'musicfox.live',
    });
  } catch (err) {
    res.status(500).json({ ok: false, database: 'postgresql', error: String(err) });
  }
});

// --- Auth Routes ---
const authRateBuckets = new Map<string, { count: number; resetAt: number }>();

function createAuthRateLimiter(maxRequests: number, windowMs: number) {
  return (req: express.Request, res: express.Response, next: express.NextFunction) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const key = `${req.path}:${ip}`;
    const now = Date.now();
    const existing = authRateBuckets.get(key);
    if (!existing || now > existing.resetAt) {
      authRateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      if (authRateBuckets.size > 5000) {
        for (const [k, v] of authRateBuckets.entries()) {
          if (now > v.resetAt) authRateBuckets.delete(k);
        }
      }
      next();
      return;
    }
    if (existing.count >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSec));
      res.status(429).json({
        error: '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',
      });
      return;
    }
    existing.count += 1;
    next();
  };
}

const authLoginLimiter = createAuthRateLimiter(12, 60_000);
const authCodeLimiter = createAuthRateLimiter(6, 5 * 60_000);

app.post('/api/auth/register', authLoginLimiter, async (req, res) => {
  const { email, password, display_name } = req.body ?? {};
  if (!email || !password || String(password).length < 6) {
    res.status(400).json({ error: 'Valid email and password (min 6 chars) required' });
    return;
  }
  try {
    const hash = await bcrypt.hash(String(password), 10);
    const result = await pool.query(
      `INSERT INTO users (email, password_hash, display_name)
       VALUES ($1, $2, $3)
       RETURNING ${USER_PUBLIC_COLUMNS}`,
      [String(email).toLowerCase().trim(), hash, String(display_name || email.split('@')[0]).trim()]
    );
    const user = result.rows[0];
    const token = signAuthToken({ userId: user.id, email: user.email });
    res.status(201).json({ token, user });
  } catch (err: unknown) {
    const pgErr = err as { code?: string };
    if (pgErr?.code === '23505') {
      res.status(409).json({ error: 'Email already registered' });
      return;
    }
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/auth/login', authLoginLimiter, async (req, res) => {
  const { email, password } = req.body ?? {};
  if (!email || !password) {
    res.status(400).json({ error: 'Email and password required' });
    return;
  }
  try {
    const result = await pool.query(
      `SELECT id, email, password_hash, display_name, avatar_url, membership_tier, fox_points, ad_views_count, creator_earnings_won, email_verified, role, token_version
       FROM users WHERE email = $1`,
      [String(email).toLowerCase().trim()]
    );
    const row = result.rows[0];
    if (!row || !row.password_hash) {
      res.status(401).json({
        error: !row
          ? 'Invalid credentials'
          : 'This account uses social login (Google/Apple). Please sign in with your social provider.',
      });
      return;
    }
    const ok = await bcrypt.compare(String(password), row.password_hash);
    if (!ok) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }
    const { password_hash: _ignored, token_version: tokenVersion, ...user } = row;
    const token = signAuthToken({
      userId: user.id,
      email: user.email,
      tokenVersion: Number(tokenVersion ?? 1),
    });
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/auth/request-email-verification', authCodeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  try {
    const userRes = await pool.query(
      'SELECT id, email, email_verified FROM users WHERE id = $1',
      [req.userId]
    );
    const user = userRes.rows[0];
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    if (user.email_verified) {
      res.json({ ok: true, already_verified: true });
      return;
    }

    const code = generateOneTimeCode();
    const tokenHash = hashOneTimeToken(user.email, 'verify_email', code);
    await pool.query(
      `INSERT INTO auth_action_tokens (user_id, purpose, token_hash, expires_at)
       VALUES ($1, 'verify_email', $2, NOW() + INTERVAL '15 minutes')`,
      [user.id, tokenHash]
    );

    const mail = await sendAuthActionEmail({
      to: user.email,
      purpose: 'verify_email',
      code,
    });

    res.json({
      ok: true,
      delivered: mail.delivered,
      ...(process.env.NODE_ENV !== 'production' && !mail.delivered ? { dev_code: code } : {}),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/auth/verify-email', authCodeLimiter, requireAuth, async (req: AuthedRequest, res) => {
  const code = String(req.body?.code ?? '').trim();
  if (!code) {
    res.status(400).json({ error: 'Verification code is required' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userRes = await client.query('SELECT id, email FROM users WHERE id = $1 FOR UPDATE', [
      req.userId,
    ]);
    const user = userRes.rows[0];
    if (!user) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'User not found' });
      return;
    }

    const expectedHash = hashOneTimeToken(user.email, 'verify_email', code);
    const tokRes = await client.query(
      `SELECT id, token_hash
       FROM auth_action_tokens
       WHERE user_id = $1 AND purpose = 'verify_email' AND used_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 5`,
      [user.id]
    );

    const matched = tokRes.rows.find((r) => timingSafeEqualHex(String(r.token_hash), expectedHash));
    if (!matched) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Invalid or expired verification code' });
      return;
    }

    await client.query('UPDATE auth_action_tokens SET used_at = NOW() WHERE id = $1', [matched.id]);
    const updated = await client.query(
      `UPDATE users SET email_verified = TRUE WHERE id = $1 RETURNING ${USER_PUBLIC_COLUMNS}`,
      [user.id]
    );
    await client.query('COMMIT');
    res.json({ ok: true, user: updated.rows[0] });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.post('/api/auth/forgot-password', authCodeLimiter, async (req, res) => {
  const email = String(req.body?.email ?? '').toLowerCase().trim();
  if (!email || !email.includes('@')) {
    res.status(400).json({ error: 'Valid email is required' });
    return;
  }

  try {
    const userRes = await pool.query(
      'SELECT id, email, password_hash FROM users WHERE email = $1',
      [email]
    );
    const user = userRes.rows[0];
    if (!user || !user.password_hash) {
      res.json({ ok: true, delivered: false });
      return;
    }

    const code = generateOneTimeCode();
    const tokenHash = hashOneTimeToken(user.email, 'reset_password', code);
    await pool.query(
      `INSERT INTO auth_action_tokens (user_id, purpose, token_hash, expires_at)
       VALUES ($1, 'reset_password', $2, NOW() + INTERVAL '15 minutes')`,
      [user.id, tokenHash]
    );

    const mail = await sendAuthActionEmail({
      to: user.email,
      purpose: 'reset_password',
      code,
    });

    res.json({
      ok: true,
      delivered: mail.delivered,
      ...(process.env.NODE_ENV !== 'production' && !mail.delivered ? { dev_code: code } : {}),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/auth/reset-password', authCodeLimiter, async (req, res) => {
  const email = String(req.body?.email ?? '').toLowerCase().trim();
  const code = String(req.body?.code ?? '').trim();
  const newPassword = String(req.body?.new_password ?? '');

  if (!email || !code || newPassword.length < 6) {
    res.status(400).json({ error: 'Valid email, code, and new_password (min 6 chars) required' });
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userRes = await client.query(
      'SELECT id, email, password_hash FROM users WHERE email = $1 FOR UPDATE',
      [email]
    );
    const user = userRes.rows[0];
    if (!user || !user.password_hash) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Invalid or expired reset code' });
      return;
    }

    const expectedHash = hashOneTimeToken(user.email, 'reset_password', code);
    const tokRes = await client.query(
      `SELECT id, token_hash
       FROM auth_action_tokens
       WHERE user_id = $1 AND purpose = 'reset_password' AND used_at IS NULL AND expires_at > NOW()
       ORDER BY created_at DESC
       LIMIT 5`,
      [user.id]
    );

    const matched = tokRes.rows.find((r) => timingSafeEqualHex(String(r.token_hash), expectedHash));
    if (!matched) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Invalid or expired reset code' });
      return;
    }

    const hash = await bcrypt.hash(newPassword, 10);
    await client.query(
      'UPDATE users SET password_hash = $2, token_version = token_version + 1 WHERE id = $1',
      [user.id, hash]
    );
    await client.query('UPDATE auth_action_tokens SET used_at = NOW() WHERE id = $1', [matched.id]);
    await client.query('COMMIT');
    res.json({ ok: true });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

async function upsertSocialUser(profile: VerifiedSocialProfile) {
  const existing = await pool.query(
    `SELECT ${USER_PUBLIC_COLUMNS}
     FROM users
     WHERE (auth_provider = $1 AND provider_sub = $2) OR email = $3
     LIMIT 1`,
    [profile.provider, profile.sub, profile.email]
  );

  if (existing.rows[0]) {
    const updated = await pool.query(
      `UPDATE users
       SET auth_provider = $1,
           provider_sub = $2,
           avatar_url = COALESCE(avatar_url, $3)
       WHERE id = $4
       RETURNING ${USER_PUBLIC_COLUMNS}`,
      [profile.provider, profile.sub, profile.avatarUrl ?? null, existing.rows[0].id]
    );
    return updated.rows[0];
  }

  const config = await getAdConfig();
  const trialDays = Math.max(0, config.first_social_login_trial_days);
  const inserted = await pool.query(
    `INSERT INTO users (email, auth_provider, provider_sub, display_name, avatar_url, trial_ends_at)
     VALUES (
       $1, $2, $3, $4, $5,
       CASE WHEN $6::int > 0 THEN NOW() + make_interval(days => $6::int) ELSE NULL END
     )
     RETURNING ${USER_PUBLIC_COLUMNS}`,
    [
      profile.email,
      profile.provider,
      profile.sub,
      profile.displayName,
      profile.avatarUrl ?? null,
      trialDays,
    ]
  );
  return inserted.rows[0];
}

app.post('/api/auth/google', async (req, res) => {
  const { id_token } = req.body ?? {};
  if (!id_token) {
    res.status(400).json({ error: 'id_token is required' });
    return;
  }
  try {
    const profile = await verifyGoogleIdToken(String(id_token));
    const user = await upsertSocialUser(profile);
    const token = signAuthToken({ userId: user.id, email: user.email });
    res.json({ token, user });
  } catch (err) {
    res.status(401).json({ error: String(err) });
  }
});

app.post('/api/auth/apple', async (req, res) => {
  const { id_token, display_name } = req.body ?? {};
  if (!id_token) {
    res.status(400).json({ error: 'id_token is required' });
    return;
  }
  try {
    const profile = await verifyAppleIdToken(
      String(id_token),
      display_name ? String(display_name) : undefined
    );
    const user = await upsertSocialUser(profile);
    const token = signAuthToken({ userId: user.id, email: user.email });
    res.json({ token, user });
  } catch (err) {
    res.status(401).json({ error: String(err) });
  }
});

app.get('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await syncExpiredSubscriptionsForUser(req.userId!);
    const result = await pool.query(
      `SELECT ${USER_PUBLIC_COLUMNS} FROM users WHERE id = $1`,
      [req.userId]
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.patch('/api/me/profile', requireAuth, async (req: AuthedRequest, res) => {
  const { display_name } = req.body ?? {};
  const trimmedName = typeof display_name === 'string' ? display_name.trim().slice(0, 60) : '';
  if (!trimmedName) {
    res.status(400).json({ error: 'display_name is required' });
    return;
  }
  try {
    const result = await pool.query(
      `UPDATE users SET display_name = $1 WHERE id = $2 RETURNING ${USER_PUBLIC_COLUMNS}`,
      [trimmedName, req.userId]
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.put(
  '/api/me/avatar',
  requireAuth,
  express.raw({ type: 'image/*', limit: '5mb' }),
  async (req: AuthedRequest, res) => {
    const contentType = String(req.headers['content-type'] ?? '');
    const buffer = req.body;
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
      res.status(400).json({ error: 'Image body is required (max 5MB)' });
      return;
    }
    try {
      const { avatarUrl } = await saveAvatarBuffer({
        userId: req.userId!,
        contentType,
        buffer,
        apiOrigin: getApiOrigin(req),
      });
      const result = await pool.query(
        `UPDATE users SET avatar_url = $1 WHERE id = $2 RETURNING ${USER_PUBLIC_COLUMNS}`,
        [avatarUrl, req.userId]
      );
      if (!result.rows[0]) {
        res.status(404).json({ error: 'User not found' });
        return;
      }
      res.json(result.rows[0]);
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  }
);

app.delete('/api/me/avatar', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      `UPDATE users SET avatar_url = NULL WHERE id = $1 RETURNING ${USER_PUBLIC_COLUMNS}`,
      [req.userId]
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/avatars/:fileName', async (req, res) => {
  const fileName = String(req.params.fileName ?? '');
  if (!/^[a-zA-Z0-9._-]+$/.test(fileName)) {
    res.status(400).json({ error: 'Invalid avatar filename' });
    return;
  }
  const key = `avatars/${fileName}`;
  const mimeType = getAvatarMimeType(fileName);
  try {
    if (isR2Enabled()) {
      const obj = await getR2Client().send(
        new GetObjectCommand({ Bucket: getR2Bucket(), Key: key })
      );
      if (!obj.Body) {
        res.status(404).json({ error: 'Avatar not found' });
        return;
      }
      res.setHeader('Content-Type', obj.ContentType ?? mimeType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      const bytes = await obj.Body.transformToByteArray();
      res.send(Buffer.from(bytes));
      return;
    }

    const filePath = resolveSafeLocalPath(key);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Avatar not found' });
      return;
    }
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    fs.createReadStream(filePath).pipe(res);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// App Store Guideline 5.1.1(v): In-app Account Deletion
app.delete('/api/auth/me', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query('DELETE FROM users WHERE id = $1', [req.userId]);
    res.json({ ok: true, deleted: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// App Store Guideline 1.2: UGC Report (track / comment)
app.post('/api/reports', optionalAuth, async (req: AuthedRequest, res) => {
  const { targetType, targetId, reason } = req.body ?? {};
  const trimmedTargetId = String(targetId ?? '').trim();
  const trimmedReason = String(reason ?? '').trim();
  if ((targetType !== 'track' && targetType !== 'comment') || !trimmedTargetId || !trimmedReason) {
    res.status(400).json({ error: 'targetType (track|comment), targetId, and reason are required' });
    return;
  }
  try {
    const result = await pool.query(
      `INSERT INTO reports (reporter_user_id, target_type, target_id, reason)
       VALUES ($1, $2, $3, $4)
       RETURNING id, target_type, target_id, created_at`,
      [req.userId ?? null, targetType, trimmedTargetId, trimmedReason.slice(0, 500)]
    );
    res.status(201).json({ ok: true, report: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// --- Media Upload & 6-hour Signed Playback ---
app.post('/api/media/upload-url', requireAuth, async (req: AuthedRequest, res) => {
  const { fileName, contentType, mediaKind } = req.body ?? {};
  if (
    !fileName ||
    (mediaKind !== 'audio' && mediaKind !== 'video' && mediaKind !== 'thumbnail')
  ) {
    res.status(400).json({ error: 'fileName and mediaKind (audio|video|thumbnail) are required' });
    return;
  }
  try {
    const key = buildMediaKey(mediaKind, String(fileName));
    const defaultType =
      mediaKind === 'video'
        ? 'video/mp4'
        : mediaKind === 'thumbnail'
          ? 'image/jpeg'
          : 'audio/mpeg';
    const result = await createPresignedUploadUrl({
      key,
      contentType: contentType ?? defaultType,
      apiOrigin: getApiOrigin(req),
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.put(
  '/api/media/local-upload',
  express.raw({ type: '*/*', limit: '250mb' }),
  (req, res) => {
    const key = String(req.query.key ?? '');
    const exp = Number(req.query.exp ?? 0);
    const sig = String(req.query.sig ?? '');
    if (!key || !key.startsWith('tracks/') || !verifyLocalUploadSignature(key, exp, sig)) {
      res.status(403).json({ error: 'Invalid or expired upload signature' });
      return;
    }
    try {
      const targetPath = ensureLocalDirForKey(key);
      fs.writeFileSync(targetPath, req.body as Buffer);
      res.json({ ok: true, key, mode: 'local' });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  }
);

app.get('/api/media/play-url/:trackId', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      'SELECT id, creator_user_id, moderation_status, audio_key, video_key, audio_url, media_type FROM tracks WHERE id::text = $1',
      [req.params.trackId]
    );
    const track = result.rows[0];
    if (!track) {
      res.status(404).json({ error: 'Track not found' });
      return;
    }
    const isOwner = Boolean(req.userId && track.creator_user_id && String(track.creator_user_id) === req.userId);
    if (track.moderation_status !== 'approved' && !isOwner) {
      const hasAdminKey = hasValidAdminKey(req).valid;
      const actor = !hasAdminKey && req.userId ? await getBearerUserRole(req).catch(() => null) : null;
      const isReviewer = hasAdminKey || actor?.role === 'moderator' || actor?.role === 'admin';
      if (!isReviewer) {
        res.status(404).json({ error: 'Track not found' });
        return;
      }
    }

    const origin = getApiOrigin(req);
    const audio = track.audio_key
      ? await createSignedPlaybackUrl(track.audio_key, origin)
      : null;
    const video = track.video_key
      ? await createSignedPlaybackUrl(track.video_key, origin)
      : null;

    res.json({
      trackId: track.id,
      mediaType: track.media_type,
      audioUrl: audio?.url ?? track.audio_url ?? null,
      videoUrl: video?.url ?? null,
      expiresInSec: audio?.expiresInSec ?? video?.expiresInSec ?? 21600,
      storage: audio?.mode ?? video?.mode ?? (isR2Enabled() ? 'r2' : 'local'),
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/media/stream', optionalAuth, async (req: AuthedRequest, res) => {
  const key = String(req.query.key ?? '');
  const exp = Number(req.query.exp ?? 0);
  const sig = String(req.query.sig ?? '');

  if (!key || !verifyLocalStreamSignature(key, exp, sig)) {
    res.status(403).json({ error: 'Invalid or expired media signature' });
    return;
  }

  try {
    const trkRes = await pool.query(
      `SELECT creator_user_id, moderation_status, copyright_status
       FROM tracks
       WHERE audio_key = $1 OR video_key = $1 OR thumbnail_key = $1
       LIMIT 1`,
      [key]
    );
    const trk = trkRes.rows[0];
    if (trk && (trk.moderation_status !== 'approved' || trk.copyright_status === 'blocked')) {
      const isOwner = Boolean(req.userId && trk.creator_user_id && String(trk.creator_user_id) === req.userId);
      const hasAdminKey = hasValidAdminKey(req).valid;
      const actor = !hasAdminKey && req.userId ? await getBearerUserRole(req).catch(() => null) : null;
      const isReviewer = hasAdminKey || actor?.role === 'moderator' || actor?.role === 'admin';
      if (!isOwner && !isReviewer) {
        res.status(403).json({ error: 'This media is no longer available' });
        return;
      }
    }

    const filePath = resolveSafeLocalPath(key);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ error: 'Media file not found' });
      return;
    }

    const stat = fs.statSync(filePath);
    const total = stat.size;
    const range = req.headers.range;

    if (range) {
      const [startStr, endStr] = range.replace(/bytes=/, '').split('-');
      const start = parseInt(startStr, 10);
      const end = endStr ? parseInt(endStr, 10) : total - 1;
      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
      });
      fs.createReadStream(filePath, { start, end }).pipe(res);
    } else {
      res.writeHead(200, {
        'Content-Length': total,
        'Accept-Ranges': 'bytes',
      });
      fs.createReadStream(filePath).pipe(res);
    }
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

// --- Membership, Tracks, Ads, Ledger ---
app.patch('/api/me/membership', requireAuth, async (req: AuthedRequest, res) => {
  const tier = req.body?.membership_tier;
  if (tier === 'premium') {
    res.status(403).json({
      error: 'Premium upgrade requires a verified payment.',
    });
    return;
  }
  if (tier !== 'free') {
    res.status(400).json({ error: 'membership_tier must be free' });
    return;
  }
  try {
    const result = await pool.query(
      `UPDATE users SET membership_tier = 'free' WHERE id = $1 RETURNING ${USER_PUBLIC_COLUMNS}`,
      [req.userId]
    );
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/me/library', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const [likesRes, subsRes, playlistsRes, recentRes] = await Promise.all([
      pool.query(
        'SELECT track_id FROM user_likes WHERE user_id = $1 ORDER BY created_at DESC',
        [req.userId]
      ),
      pool.query(
        'SELECT artist_id FROM user_subscriptions WHERE user_id = $1 ORDER BY created_at DESC',
        [req.userId]
      ),
      pool.query(
        'SELECT id, title, description, track_ids, accent_color, secondary_color, is_pinned, created_at FROM user_playlists WHERE user_id = $1 ORDER BY created_at DESC',
        [req.userId]
      ),
      pool.query(
        `SELECT track_id
         FROM (
           SELECT track_id, MAX(created_at) AS last_played
           FROM play_events
           WHERE user_id = $1
           GROUP BY track_id
         ) t
         ORDER BY last_played DESC
         LIMIT 20`,
        [req.userId]
      ),
    ]);
    res.json({
      likedTrackIds: likesRes.rows.map((r) => String(r.track_id)),
      subscribedArtistIds: subsRes.rows.map((r) => String(r.artist_id)),
      recentlyPlayedIds: recentRes.rows.map((r) => String(r.track_id)),
      playlists: playlistsRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.put('/api/me/likes/:trackId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query(
      'INSERT INTO user_likes (user_id, track_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [req.userId, String(req.params.trackId)]
    );
    res.json({ ok: true, liked: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.delete('/api/me/likes/:trackId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query(
      'DELETE FROM user_likes WHERE user_id = $1 AND track_id = $2',
      [req.userId, String(req.params.trackId)]
    );
    res.json({ ok: true, liked: false });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.put('/api/me/subscriptions/:artistId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query(
      'INSERT INTO user_subscriptions (user_id, artist_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [req.userId, String(req.params.artistId)]
    );
    res.json({ ok: true, subscribed: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.delete('/api/me/subscriptions/:artistId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query(
      'DELETE FROM user_subscriptions WHERE user_id = $1 AND artist_id = $2',
      [req.userId, String(req.params.artistId)]
    );
    res.json({ ok: true, subscribed: false });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/me/playlists', requireAuth, async (req: AuthedRequest, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 80) : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 200) : '';
  if (!title) {
    res.status(400).json({ error: 'title is required' });
    return;
  }
  try {
    const result = await pool.query(
      `INSERT INTO user_playlists (user_id, title, description, accent_color, secondary_color)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, title, description, track_ids, accent_color, secondary_color, is_pinned, created_at`,
      [
        req.userId,
        title,
        description,
        req.body?.accent_color ?? '#ff4e45',
        req.body?.secondary_color ?? '#2b1055',
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/me/playlists/:playlistId/tracks', requireAuth, async (req: AuthedRequest, res) => {
  const trackId = String(req.body?.trackId ?? '').trim();
  if (!trackId) {
    res.status(400).json({ error: 'trackId is required' });
    return;
  }
  try {
    const result = await pool.query(
      `UPDATE user_playlists
       SET track_ids = CASE
         WHEN NOT ($1 = ANY(track_ids)) THEN array_append(track_ids, $1)
         ELSE track_ids
       END
       WHERE id = $2 AND user_id = $3
       RETURNING id, title, description, track_ids, accent_color, secondary_color, is_pinned, created_at`,
      [trackId, req.params.playlistId, req.userId]
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'Playlist not found' });
      return;
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.delete('/api/me/playlists/:playlistId/tracks/:trackId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      `UPDATE user_playlists
       SET track_ids = array_remove(track_ids, $1)
       WHERE id = $2 AND user_id = $3
       RETURNING id, title, description, track_ids, accent_color, secondary_color, is_pinned, created_at`,
      [String(req.params.trackId), req.params.playlistId, req.userId]
    );
    if (!result.rows[0]) {
      res.status(404).json({ error: 'Playlist not found' });
      return;
    }
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.delete('/api/me/playlists/:playlistId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query(
      'DELETE FROM user_playlists WHERE id = $1 AND user_id = $2',
      [req.params.playlistId, req.userId]
    );
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

async function attachSignedThumbnails(
  rows: Record<string, unknown>[],
  origin: string
) {
  return Promise.all(
    rows.map(async (row) => {
      if (typeof row.thumbnail_key === 'string' && row.thumbnail_key) {
        const signed = await createSignedPlaybackUrl(row.thumbnail_key, origin);
        return { ...row, thumbnail_url: signed.url };
      }
      return row;
    })
  );
}

app.get('/api/tracks', async (req, res) => {
  const limit = Math.max(1, Math.min(100, Number(req.query.limit ?? 60) || 60));
  const offset = Math.max(0, Number(req.query.offset ?? 0) || 0);
  const paginated = req.query.paginated === '1';
  try {
    const [countRes, result] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int AS total FROM tracks WHERE moderation_status = 'approved'`),
      pool.query(
        `SELECT * FROM tracks
         WHERE moderation_status = 'approved'
         ORDER BY created_at DESC
         LIMIT $1 OFFSET $2`,
        [limit, offset]
      ),
    ]);
    const total = countRes.rows[0]?.total ?? 0;
    const rows = await attachSignedThumbnails(result.rows, getApiOrigin(req));
    res.setHeader('X-Total-Count', String(total));
    if (paginated) {
      res.json({ tracks: rows, total, limit, offset });
      return;
    }
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/me/tracks', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM tracks WHERE creator_user_id = $1 ORDER BY created_at DESC LIMIT 100`,
      [req.userId]
    );
    const rows = await attachSignedThumbnails(result.rows, getApiOrigin(req));
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/search', async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const genre = String(req.query.genre ?? '').trim();
  const limit = Math.max(1, Math.min(50, Number(req.query.limit ?? 20) || 20));
  const offset = Math.max(0, Number(req.query.offset ?? 0) || 0);

  try {
    const conditions: string[] = [`moderation_status = 'approved'`];
    const params: unknown[] = [];

    if (q) {
      params.push(`%${q}%`);
      const idx = params.length;
      conditions.push(
        `(title ILIKE $${idx} OR artist ILIKE $${idx} OR album ILIKE $${idx} OR genre ILIKE $${idx} OR COALESCE(ai_prompt, '') ILIKE $${idx} OR COALESCE(ai_tool, '') ILIKE $${idx})`
      );
    }
    if (genre && genre !== '전체') {
      params.push(genre);
      conditions.push(`genre = $${params.length}`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const countRes = await pool.query(
      `SELECT COUNT(*)::int AS total FROM tracks ${whereClause}`,
      params
    );

    const listParams = [...params, limit, offset];
    const listRes = await pool.query(
      `SELECT * FROM tracks ${whereClause}
       ORDER BY plays_count DESC, created_at DESC
       LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
      listParams
    );

    const tracks = await attachSignedThumbnails(listRes.rows, getApiOrigin(req));
    res.json({
      tracks,
      total: countRes.rows[0]?.total ?? 0,
      limit,
      offset,
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/me/search-history', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT query
       FROM (
         SELECT query, MAX(created_at) AS last_searched
         FROM user_search_history
         WHERE user_id = $1
         GROUP BY query
       ) t
       ORDER BY last_searched DESC
       LIMIT 10`,
      [req.userId]
    );
    res.json({ queries: result.rows.map((r) => String(r.query)) });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/me/search-history', requireAuth, async (req: AuthedRequest, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim().slice(0, 80) : '';
  if (!query) {
    res.status(400).json({ error: 'query is required' });
    return;
  }
  try {
    await pool.query(
      'INSERT INTO user_search_history (user_id, query) VALUES ($1, $2)',
      [req.userId, query]
    );
    res.status(201).json({ ok: true, query });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.delete('/api/me/search-history', requireAuth, async (req: AuthedRequest, res) => {
  try {
    await pool.query('DELETE FROM user_search_history WHERE user_id = $1', [
      req.userId,
    ]);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/recommendations', optionalAuth, async (req: AuthedRequest, res) => {
  try {
    let preferredGenres: string[] = [];
    if (req.userId) {
      const prefRes = await pool.query(
        `SELECT t.genre, COUNT(*)::int AS weight
         FROM tracks t
         WHERE t.id::text IN (
           SELECT track_id FROM user_likes WHERE user_id = $1
           UNION
           SELECT track_id FROM play_events WHERE user_id = $1
         )
         GROUP BY t.genre
         ORDER BY weight DESC
         LIMIT 3`,
        [req.userId]
      );
      preferredGenres = prefRes.rows.map((r) => String(r.genre));
    }

    const result =
      preferredGenres.length > 0
        ? await pool.query(
            `SELECT *,
               CASE WHEN genre = ANY($1::text[]) THEN 1 ELSE 0 END AS pref_score
             FROM tracks
             WHERE moderation_status = 'approved'
             ORDER BY pref_score DESC, plays_count DESC, created_at DESC
             LIMIT 12`,
            [preferredGenres]
          )
        : await pool.query(
            `SELECT * FROM tracks
             WHERE moderation_status = 'approved'
             ORDER BY plays_count DESC, created_at DESC
             LIMIT 12`
          );

    const tracks = await attachSignedThumbnails(result.rows, getApiOrigin(req));
    res.json({ preferredGenres, tracks });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/tracks', requireAuth, async (req: AuthedRequest, res) => {
    const {
      title,
      artist,
      genre,
      moods,
      is_ai_generated,
      ai_tool,
      ai_prompt,
      audio_url,
      audio_key,
      video_key,
      thumbnail_key,
      thumbnail_url,
      lyrics,
      inspired_by_track_id,
      duration_sec,
      audio_sha256,
      rights_attested,
    } = req.body ?? {};
    if (!title || !artist || !genre) {
      res.status(400).json({ error: 'title, artist, genre are required' });
      return;
    }

    const clientSha256 =
      typeof audio_sha256 === 'string' && /^[a-f0-9]{64}$/i.test(audio_sha256.trim())
        ? audio_sha256.trim().toLowerCase()
        : null;
    const serverSha256 =
      typeof audio_key === 'string' && audio_key
        ? await computeStoredMediaSha256(audio_key)
        : null;
    const effectiveSha256 = serverSha256 ?? clientSha256;
    const isRightsAttested = rights_attested === true;

    const parsedDuration = Number(duration_sec);
    const durationSec =
      Number.isFinite(parsedDuration) && parsedDuration > 0
        ? Math.min(86400, Math.max(1, Math.round(parsedDuration)))
        : 185;

    const isAi = is_ai_generated !== false;
    const mediaType =
      audio_key && video_key ? 'both' : video_key ? 'video' : 'audio';
    const albumName =
      video_key && !audio_key
        ? 'Music Video'
        : isAi
          ? 'AI Creator Single'
          : 'Original Single';
    const lyricsArr = Array.isArray(lyrics)
      ? lyrics.map((l) => String(l)).slice(0, 300)
      : [];

    try {
      let copyrightStatus: 'clear' | 'review_required' = 'clear';
      let copyrightNote = '';

      if (effectiveSha256) {
        const dupRes = await pool.query(
          `SELECT id, moderation_status, copyright_status
           FROM tracks
           WHERE audio_sha256 = $1
           LIMIT 5`,
          [effectiveSha256]
        );
        const hasBlocked = dupRes.rows.some(
          (r) => r.moderation_status === 'rejected' || r.copyright_status === 'blocked'
        );
        if (hasBlocked) {
          res.status(409).json({
            error: '저작권 또는 운영정책 위반으로 차단된 음원 지문과 일치하여 업로드할 수 없습니다.',
          });
          return;
        }
        if (dupRes.rows.length > 0) {
          copyrightStatus = 'review_required';
          copyrightNote = '동일 음원 해시 중복 감지 — 원저작권자 확인 필요';
        }
      }

      const result = await pool.query(
        `INSERT INTO tracks (creator_user_id, title, artist, album, genre, moods, is_ai_generated, ai_tool, ai_prompt, audio_url, audio_key, video_key, thumbnail_key, thumbnail_url, lyrics, media_type, inspired_by_track_id, duration_sec, moderation_status, audio_sha256, copyright_status, copyright_note, rights_attested, rights_attested_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, 'pending', $19, $20, $21, $22, CASE WHEN $22 THEN NOW() ELSE NULL END)
         RETURNING *`,
        [
          req.userId,
          title,
          artist,
          albumName,
          genre,
          Array.isArray(moods) && moods.length > 0 ? moods : ['휴식'],
          isAi,
          isAi ? (ai_tool ?? 'Suno v4') : (ai_tool ?? '오리지널 / 일반 음악'),
          ai_prompt ?? '',
          audio_url ?? null,
          audio_key ?? null,
          video_key ?? null,
          thumbnail_key ?? null,
          thumbnail_url ?? null,
          lyricsArr,
          mediaType,
          inspired_by_track_id ?? null,
          durationSec,
          effectiveSha256,
          copyrightStatus,
          copyrightNote,
          isRightsAttested,
        ]
      );
      const created = result.rows[0];
      if (created?.thumbnail_key) {
        const signed = await createSignedPlaybackUrl(
          created.thumbnail_key,
          getApiOrigin(req)
        );
        created.thumbnail_url = signed.url;
      }
      res.status(201).json(created);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/tracks/:trackId/appeal', requireAuth, async (req: AuthedRequest, res) => {
  const appealNote = String(req.body?.appeal_note ?? '').trim().slice(0, 500);
  if (!appealNote) {
    res.status(400).json({ error: 'appeal_note is required' });
    return;
  }
  try {
    const existing = await pool.query(
      'SELECT id, creator_user_id, moderation_status FROM tracks WHERE id::text = $1',
      [req.params.trackId]
    );
    const track = existing.rows[0];
    if (!track || String(track.creator_user_id) !== req.userId) {
      res.status(404).json({ error: 'Track not found' });
      return;
    }
    if (track.moderation_status !== 'rejected') {
      res.status(409).json({ error: 'Only rejected tracks can be appealed' });
      return;
    }
    const updated = await pool.query(
      `UPDATE tracks
       SET moderation_status = 'pending',
           copyright_status = 'review_required',
           copyright_note = $2,
           reviewed_at = NULL
       WHERE id::text = $1
       RETURNING *`,
      [req.params.trackId, `[이의 제기] ${appealNote}`]
    );
    res.json({ ok: true, track: updated.rows[0] });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.patch('/api/tracks/:trackId', requireAuth, async (req: AuthedRequest, res) => {
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
  const genre = typeof req.body?.genre === 'string' ? req.body.genre.trim().slice(0, 60) : undefined;
  const moods = Array.isArray(req.body?.moods)
    ? req.body.moods.map((m: unknown) => String(m).trim()).filter(Boolean).slice(0, 5)
    : undefined;
  const lyrics = Array.isArray(req.body?.lyrics)
    ? req.body.lyrics.map((l: unknown) => String(l)).slice(0, 200)
    : undefined;
  const aiPrompt =
    typeof req.body?.ai_prompt === 'string'
      ? req.body.ai_prompt.trim().slice(0, 500)
      : undefined;

  if (!title) {
    res.status(400).json({ error: 'title is required' });
    return;
  }

  try {
    const result = await pool.query(
      `UPDATE tracks
       SET title = $3,
           genre = COALESCE($4, genre),
           moods = COALESCE($5, moods),
           lyrics = COALESCE($6, lyrics),
           ai_prompt = COALESCE($7, ai_prompt)
       WHERE id::text = $1 AND creator_user_id = $2
       RETURNING *`,
      [
        req.params.trackId,
        req.userId,
        title,
        genre || null,
        moods && moods.length > 0 ? moods : null,
        lyrics ?? null,
        aiPrompt ?? null,
      ]
    );
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Track not found or not owned by user' });
      return;
    }
    res.json({ ok: true, track: result.rows[0] });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.delete('/api/tracks/:trackId', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      'DELETE FROM tracks WHERE id::text = $1 AND creator_user_id = $2 RETURNING id',
      [req.params.trackId, req.userId]
    );
    if (result.rowCount === 0) {
      res.status(404).json({ error: 'Track not found or not owned by user' });
      return;
    }
    res.json({ ok: true, deletedId: String(result.rows[0].id) });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/tracks/:trackId/comments', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT id, track_id, author_name, body, likes_count, created_at FROM comments WHERE track_id = $1 ORDER BY created_at DESC LIMIT 50',
      [req.params.trackId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/tracks/:trackId/comments', requireAuth, async (req: AuthedRequest, res) => {
  const body = String(req.body?.body ?? '').trim();
  if (!body) {
    res.status(400).json({ error: 'Comment body is required' });
    return;
  }
  try {
    const userRes = await pool.query('SELECT display_name FROM users WHERE id = $1', [
      req.userId,
    ]);
    const authorName = userRes.rows[0]?.display_name ?? 'MusicFox User';
    const result = await pool.query(
      `INSERT INTO comments (track_id, user_id, author_name, body)
       VALUES ($1, $2, $3, $4)
       RETURNING id, track_id, author_name, body, likes_count, created_at`,
      [req.params.trackId, req.userId, authorName, body]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/tracks/:trackId/tip', requireAuth, async (req: AuthedRequest, res) => {
  const tipFp = Math.max(10, Math.min(1000, Number(req.body?.amount_fp ?? 10)));
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userRes = await client.query(
      'SELECT fox_points FROM users WHERE id = $1 FOR UPDATE',
      [req.userId]
    );
    const currentFp = Number(userRes.rows[0]?.fox_points ?? 0);
    if (currentFp < tipFp) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Not enough Fox Points' });
      return;
    }

    const trackCheck = await client.query(
      `SELECT creator_user_id, title FROM tracks WHERE id::text = $1 FOR UPDATE`,
      [req.params.trackId]
    );
    if ((trackCheck.rowCount ?? 0) === 0) {
      await client.query('ROLLBACK');
      res.status(404).json({ error: 'Track not found' });
      return;
    }

    const updatedSender = await client.query(
      `UPDATE users SET fox_points = fox_points - $2 WHERE id = $1
       RETURNING ${USER_PUBLIC_COLUMNS}`,
      [req.userId, tipFp]
    );

    const trkRes = await client.query(
      `UPDATE tracks SET earnings_won = earnings_won + $2 WHERE id::text = $1
       RETURNING creator_user_id, title`,
      [req.params.trackId, tipFp]
    );
    const creatorId = trkRes.rows[0]?.creator_user_id;
    const trackTitle = trkRes.rows[0]?.title ?? 'AI 트랙';

    await client.query(
      `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
       VALUES ($1, 'redeem', $2, $3)`,
      [req.userId, -tipFp, `"${trackTitle}" 크리에이터 응원 후원 (-${tipFp} FP)`]
    );

    if (creatorId) {
      await client.query(
        `UPDATE users SET creator_earnings_won = creator_earnings_won + $2 WHERE id = $1`,
        [creatorId, tipFp]
      );
      await client.query(
        `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
         VALUES ($1, 'creator_tip', $2, $3)`,
        [creatorId, tipFp, `"${trackTitle}" 팬 FP 응원 후원 (+₩${tipFp})`]
      );
    }

    await client.query('COMMIT');
    res.json({ user: updatedSender.rows[0], tippedFp: tipFp });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.post('/api/tracks/:trackId/play-start', optionalAuth, (req: AuthedRequest, res) => {
  const startedAt = Date.now();
  const token = signPlaySessionToken({
    trackId: String(req.params.trackId),
    userId: req.userId ?? null,
    startedAt,
  });
  res.json({ play_session_token: token, started_at: startedAt });
});

app.post('/api/tracks/:trackId/play', optionalAuth, async (req: AuthedRequest, res) => {
  const rawListened = Number(req.body?.listened_sec ?? 0);
  const listenedSec = Number.isFinite(rawListened) ? Math.max(0, Math.min(3600, rawListened)) : 0;
  const isMuted = Boolean(req.body?.is_muted ?? false);
  const userId = req.userId ?? null;
  const sessionCheck = verifyPlaySessionTokenDetails(req.body?.play_session_token, {
    trackId: String(req.params.trackId),
    userId,
    minElapsedMs: 25_000,
  });
  const DAY1_PLAY_REWARD_WON = 12;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    let withinCooldown = true;
    let sessionUnused = false;
    if (userId && listenedSec >= 30 && !isMuted) {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
        `play:${userId}:${req.params.trackId}`,
      ]);
      const cooldownRes = await client.query(
        `SELECT 1 FROM play_events
         WHERE user_id = $1
           AND track_id = $2
           AND listened_sec >= 30
           AND is_muted = FALSE
           AND created_at > NOW() - INTERVAL '3 minutes'
         LIMIT 1`,
        [userId, req.params.trackId]
      );
      withinCooldown = (cooldownRes.rowCount ?? 0) > 0;

      if (!withinCooldown && sessionCheck.valid && sessionCheck.jti) {
        const consumeRes = await client.query(
          `INSERT INTO consumed_play_sessions (jti)
           VALUES ($1)
           ON CONFLICT (jti) DO NOTHING
           RETURNING jti`,
          [sessionCheck.jti]
        );
        sessionUnused = (consumeRes.rowCount ?? 0) > 0;
      }
    }

    await client.query(
      `INSERT INTO play_events (user_id, track_id, listened_sec, is_muted)
       VALUES ($1, $2, $3, $4)`,
      [userId, req.params.trackId, listenedSec, isMuted]
    );

    let creatorCreditedWon = 0;

    if (userId && listenedSec >= 30 && !isMuted && !withinCooldown && sessionUnused) {
      const trkCheck = await client.query(
        `SELECT creator_user_id, title, inspired_by_track_id, moderation_status, monetized
         FROM tracks
         WHERE id::text = $1`,
        [req.params.trackId]
      );
      const trackRow = trkCheck.rows[0];
      if (trackRow && trackRow.moderation_status === 'approved') {
        const isSelfPlay =
          Boolean(trackRow.creator_user_id) && String(trackRow.creator_user_id) === userId;
        const canMonetize = Boolean(trackRow.monetized) && !isSelfPlay;
        const rewardWon = canMonetize ? DAY1_PLAY_REWARD_WON : 0;

        await client.query(
          `UPDATE tracks
           SET plays_count = plays_count + 1,
               earnings_won = earnings_won + $2
           WHERE id::text = $1`,
          [req.params.trackId, rewardWon]
        );

        const creatorId = trackRow.creator_user_id;
        const trackTitle = trackRow.title ?? 'AI 트랙';
        const inspiredById = trackRow.inspired_by_track_id;

        if (canMonetize && creatorId) {
          creatorCreditedWon = DAY1_PLAY_REWARD_WON;
          await client.query(
            `UPDATE users SET creator_earnings_won = creator_earnings_won + $2 WHERE id = $1`,
            [creatorId, DAY1_PLAY_REWARD_WON]
          );
          await client.query(
            `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
             VALUES ($1, 'creator_day1_play', $2, $3)`,
            [creatorId, DAY1_PLAY_REWARD_WON, `"${trackTitle}" Day-1 완청 수익 (+₩${DAY1_PLAY_REWARD_WON})`]
          );
        }

        // Prompt-to-Earn: 10% secondary royalty (+2 won) to original prompt creator (no self-royalty)
        if (canMonetize && inspiredById) {
          const origRes = await client.query(
            `SELECT creator_user_id, title FROM tracks WHERE id::text = $1 AND moderation_status = 'approved'`,
            [inspiredById]
          );
          const origCreatorId = origRes.rows[0]?.creator_user_id;
          if (origCreatorId && String(origCreatorId) !== userId) {
            await client.query(
              `UPDATE users SET creator_earnings_won = creator_earnings_won + 2 WHERE id = $1`,
              [origCreatorId]
            );
            await client.query(
              `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
               VALUES ($1, 'creator_prompt_royalty', 2, $2)`,
              [origCreatorId, `"${trackTitle}" 프롬프트 로열티 10% (+₩2)`]
            );
          }
        }
      }
    }

    await client.query('COMMIT');
    res.json({
      ok: true,
      counted: listenedSec >= 30 && !isMuted,
      creatorCreditedWon,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.post('/api/ads/start', requireAuth, (req: AuthedRequest, res) => {
  const adType = req.body?.ad_type === 'interstitial' ? 'interstitial' : 'rewarded';
  const startedAt = Date.now();
  const token = signAdSessionToken({
    userId: req.userId!,
    adType,
    startedAt,
  });
  res.json({ ad_session_token: token, started_at: startedAt });
});

app.post('/api/ads/complete', requireAuth, async (req: AuthedRequest, res) => {
  const { track_id, is_muted, watched_sec, ad_type, ad_session_token } = req.body ?? {};
  const isLoggedIn = Boolean(req.userId);
  const minElapsedMs = ad_type === 'interstitial' ? 1000 : 4000;
  const adSession = verifyAdSessionTokenDetails(ad_session_token, {
    userId: req.userId!,
    minElapsedMs,
  });

  if (!adSession.valid || !adSession.jti) {
    res.status(429).json({
      error: 'Valid ad session token and minimum watch time required',
      reward_fp: 0,
    });
    return;
  }

  if (isLoggedIn) {
    try {
      const check = await checkAdRewardEligibility({
        userId: req.userId!,
        isMuted: Boolean(is_muted),
        watchedSec: Number(watched_sec),
        minWatchedSec: ad_type === 'interstitial' ? 1 : 5,
      });
      if (!check.allowed) {
        res.status(429).json({ error: check.reason, reward_fp: 0 });
        return;
      }
    } catch (err) {
      res.status(500).json({ error: String(err) });
      return;
    }
  }

  const client = await pool.connect();
  try {
    const adConfig = await getAdConfig();
    const rewardAmount =
      ad_type === 'interstitial'
        ? adConfig.interstitial_ad_fp
        : adConfig.rewarded_ad_fp;

    await client.query('BEGIN');

    if (isLoggedIn) {
      await client.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [
        `ad:${req.userId}`,
      ]);
      const recheck = await checkAdRewardEligibility({
        userId: req.userId!,
        isMuted: Boolean(is_muted),
        watchedSec: Number(watched_sec),
        minWatchedSec: ad_type === 'interstitial' ? 1 : 5,
      });
      if (!recheck.allowed) {
        await client.query('ROLLBACK');
        res.status(429).json({ error: recheck.reason, reward_fp: 0 });
        return;
      }
      const consumeAdRes = await client.query(
        `INSERT INTO consumed_play_sessions (jti)
         VALUES ($1)
         ON CONFLICT (jti) DO NOTHING
         RETURNING jti`,
        [adSession.jti!]
      );
      if ((consumeAdRes.rowCount ?? 0) === 0) {
        await client.query('ROLLBACK');
        res.status(429).json({ error: 'Ad session already redeemed', reward_fp: 0 });
        return;
      }
    }

    const listenerRewardFp = isLoggedIn ? rewardAmount : 0;
    await client.query(
      `INSERT INTO ad_events (listener_user_id, track_id, ad_revenue_won, listener_reward_fp, creator_share_won, platform_share_won)
       VALUES ($1, $2, 75, $3, 45, 15)`,
      [req.userId ?? null, track_id ?? null, listenerRewardFp]
    );

    let updatedUser = null;
    if (isLoggedIn) {
      const userRes = await client.query(
        `UPDATE users
         SET fox_points = fox_points + $2,
             ad_views_count = ad_views_count + 1
         WHERE id = $1
         RETURNING ${USER_PUBLIC_COLUMNS}`,
        [req.userId, listenerRewardFp]
      );
      updatedUser = userRes.rows[0] ?? null;

      const label =
        ad_type === 'interstitial'
          ? `전면 광고 시청 리워드 (+${listenerRewardFp} FP)`
          : `보상형 광고 시청 리워드 (+${listenerRewardFp} FP)`;
      await client.query(
        `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
         VALUES ($1, 'listener_ad_reward', $2, $3)`,
        [req.userId, listenerRewardFp, label]
      );
    }

    if (track_id) {
      const trkRes = await client.query(
        `UPDATE tracks
         SET ad_impressions = ad_impressions + 1,
             earnings_won = earnings_won + 45
         WHERE id::text = $1
         RETURNING creator_user_id, title`,
        [track_id]
      );
      const creatorId = trkRes.rows[0]?.creator_user_id;
      const trackTitle = trkRes.rows[0]?.title ?? 'AI 트랙';
      if (creatorId) {
        await client.query(
          `UPDATE users SET creator_earnings_won = creator_earnings_won + 45 WHERE id = $1`,
          [creatorId]
        );
        await client.query(
          `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
           VALUES ($1, 'creator_ad_share', 45, $2)`,
          [creatorId, `"${trackTitle}" 광고 수익 배분 (+₩45, 60%)`]
        );
      }
    }

    await client.query('COMMIT');
    res.json({
      user: updatedUser,
      reward_fp: listenerRewardFp,
      split: {
        totalAdWon: 75,
        listenerShareFp: listenerRewardFp,
        listenerPercent: isLoggedIn ? 20 : 0,
        creatorShareWon: 45,
        creatorPercent: 60,
        platformPercent: isLoggedIn ? 20 : 40,
      },
    });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.get('/api/studio/ledger', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      'SELECT id, kind, amount_fp_or_won, description, created_at FROM reward_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50',
      [req.userId]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/studio/redeem', requireAuth, async (req: AuthedRequest, res) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userRes = await client.query(
      'SELECT fox_points FROM users WHERE id = $1 FOR UPDATE',
      [req.userId]
    );
    const points = Number(userRes.rows[0]?.fox_points ?? 0);
    if (points < 100) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: 'Minimum 100 FP required to redeem' });
      return;
    }

    const updated = await client.query(
      `UPDATE users SET fox_points = 0 WHERE id = $1
       RETURNING ${USER_PUBLIC_COLUMNS}`,
      [req.userId]
    );
    await client.query(
      `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
       VALUES ($1, 'redeem', $2, 'Fox Point 정산 / 할인 적용')`,
      [req.userId, -points]
    );
    await client.query('COMMIT');
    res.json({ user: updated.rows[0], redeemed: points });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.get('/api/studio/payouts', requireAuth, async (req: AuthedRequest, res) => {
  try {
    const result = await pool.query(
      `SELECT id, amount_won, bank_name, account_number, account_holder, status, failure_reason, created_at, updated_at
       FROM payout_requests
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 30`,
      [req.userId]
    );
    res.json({ payouts: result.rows });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/studio/withdraw-creator', requireAuth, async (req: AuthedRequest, res) => {
  const MIN_PAYOUT_WON = 10000;
  const bankName = String(req.body?.bank_name ?? '').trim().slice(0, 60);
  const accountNumber = String(req.body?.account_number ?? '').trim().slice(0, 60);
  const accountHolder = String(req.body?.account_holder ?? '').trim().slice(0, 60);
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const userRes = await client.query(
      'SELECT creator_earnings_won FROM users WHERE id = $1 FOR UPDATE',
      [req.userId]
    );
    const earnings = Number(userRes.rows[0]?.creator_earnings_won ?? 0);
    if (earnings < MIN_PAYOUT_WON) {
      await client.query('ROLLBACK');
      res.status(400).json({ error: `Minimum ₩${MIN_PAYOUT_WON.toLocaleString()} required to withdraw` });
      return;
    }

    const updated = await client.query(
      `UPDATE users SET creator_earnings_won = 0 WHERE id = $1
       RETURNING ${USER_PUBLIC_COLUMNS}`,
      [req.userId]
    );
    const payoutRes = await client.query(
      `INSERT INTO payout_requests (user_id, amount_won, bank_name, account_number, account_holder, status)
       VALUES ($1, $2, $3, $4, $5, 'pending')
       RETURNING id, amount_won, bank_name, account_number, account_holder, status, failure_reason, created_at, updated_at`,
      [req.userId, earnings, bankName, accountNumber, accountHolder]
    );
    await client.query(
      `INSERT INTO reward_ledger (user_id, kind, amount_fp_or_won, description)
       VALUES ($1, 'creator_withdraw', $2, '크리에이터 Day-1 수익 출금 신청 (검토 대기)')`,
      [req.userId, -earnings]
    );
    await client.query('COMMIT');
    res.json({
      user: updated.rows[0],
      withdrawnWon: earnings,
      payoutRequest: payoutRes.rows[0],
    });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: String(err) });
  } finally {
    client.release();
  }
});

app.post('/api/payments/checkout', requireAuth, async (req: AuthedRequest, res) => {
  const provider = req.body?.provider === 'toss' ? 'toss' : 'stripe';
  const orderId = `mf_${provider}_${Date.now()}`;
  const domain = process.env.APP_DOMAIN ?? 'musicfox.live';

  res.json({
    orderId,
    provider,
    amountWon: PREMIUM_PRICE_WON,
    currency: 'KRW',
    checkoutUrl: `https://${domain}/checkout?orderId=${orderId}&provider=${provider}`,
  });
});

app.post('/api/payments/webhook', async (req, res) => {
  const sig = req.headers['x-musicfox-signature'] as string | undefined;
  const secret = process.env.STRIPE_WEBHOOK_SECRET || process.env.TOSS_SECRET_KEY;
  const rawBody = JSON.stringify(req.body ?? {});

  if (!verifyWebhookHmac(rawBody, sig, secret)) {
    res.status(401).json({ error: 'Invalid webhook signature' });
    return;
  }

  const { userId, provider, externalSubId, amountWon } = req.body ?? {};
  if (!userId || !externalSubId) {
    res.status(400).json({ error: 'userId and externalSubId required' });
    return;
  }

  try {
    const user = await activatePremiumSubscription({
      userId: String(userId),
      provider: provider ?? 'stripe',
      externalSubId: String(externalSubId),
      amountWon: amountWon ? Number(amountWon) : PREMIUM_PRICE_WON,
    });
    res.json({ ok: true, user });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/payments/verify-iap', requireAuth, async (req: AuthedRequest, res) => {
  const { platform, receiptToken } = req.body ?? {};
  if ((platform !== 'ios' && platform !== 'android') || !receiptToken) {
    res.status(400).json({ error: 'platform (ios|android) and receiptToken required' });
    return;
  }

  try {
    if (platform === 'ios') {
      const tokenStr = String(receiptToken);
      if (isJwsToken(tokenStr)) {
        const jwsResult = verifyAppleStoreKit2Jws(tokenStr);
        if (!jwsResult.valid) {
          res.status(402).json({ error: jwsResult.reason ?? 'Invalid Apple StoreKit 2 JWS' });
          return;
        }
        const user = await activatePremiumSubscription({
          userId: req.userId!,
          provider: 'apple_iap',
          externalSubId: jwsResult.externalSubId,
          currentPeriodEnd: jwsResult.expiresDate,
        });
        res.json({ ok: true, user });
        return;
      }

      const secret = process.env.APPLE_IAP_SHARED_SECRET;
      if (!secret) {
        res.status(501).json({
          error: 'Apple IAP verification is not configured (APPLE_IAP_SHARED_SECRET)',
        });
        return;
      }
      const verifyApple = async (url: string) => {
        const resp = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            'receipt-data': tokenStr,
            password: secret,
            'exclude-old-transactions': true,
          }),
        });
        return (await resp.json()) as {
          status?: number;
          latest_receipt_info?: Array<{
            product_id?: string;
            transaction_id?: string;
            original_transaction_id?: string;
            expires_date_ms?: string;
            cancellation_date_ms?: string;
          }>;
        };
      };
      let data = await verifyApple('https://buy.itunes.apple.com/verifyReceipt');
      if (data.status === 21007) {
        data = await verifyApple('https://sandbox.itunes.apple.com/verifyReceipt');
      }
      if (data.status !== 0) {
        res.status(402).json({ error: `Invalid Apple receipt (status: ${data.status})` });
        return;
      }
      const expectedAppleProduct =
        process.env.APPLE_IAP_PRODUCT_ID ?? 'musicfox_premium_monthly';
      const receipts = (data.latest_receipt_info ?? [])
        .filter((r) => !r.product_id || r.product_id === expectedAppleProduct)
        .sort((a, b) => Number(b.expires_date_ms ?? 0) - Number(a.expires_date_ms ?? 0));
      const latest = receipts[0];
      const expiresMs = Number(latest?.expires_date_ms ?? 0);
      if (!latest || latest.cancellation_date_ms || !Number.isFinite(expiresMs) || expiresMs <= Date.now()) {
        res.status(402).json({ error: 'Apple subscription is expired or cancelled' });
        return;
      }
      const txId = latest.original_transaction_id ?? latest.transaction_id;
      if (!txId) {
        res.status(402).json({ error: 'Missing Apple transaction identifier' });
        return;
      }
      const user = await activatePremiumSubscription({
        userId: req.userId!,
        provider: 'apple_iap',
        externalSubId: `ios_${txId}`,
        currentPeriodEnd: new Date(expiresMs),
      });
      res.json({ ok: true, user });
      return;
    }

    if (!getGoogleServiceAccountCredentials()) {
      res.status(501).json({
        error: 'Google Play IAP verification is not configured (GOOGLE_PLAY_SERVICE_ACCOUNT_JSON)',
      });
      return;
    }

    const gpResult = await verifyGooglePlaySubscription({
      purchaseToken: String(receiptToken),
    });
    if (!gpResult.active) {
      res.status(402).json({ error: gpResult.reason ?? 'Invalid Google Play subscription' });
      return;
    }
    const user = await activatePremiumSubscription({
      userId: req.userId!,
      provider: 'google_play',
      externalSubId: gpResult.externalSubId,
      currentPeriodEnd: gpResult.expiryDate,
    });
    res.json({ ok: true, user });
  } catch (err) {
    if (err instanceof SubscriptionConflictError) {
      res.status(err.statusCode).json({ error: err.message });
      return;
    }
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/payments/apple-notifications', async (req, res) => {
  const signedPayload = req.body?.signedPayload;
  if (typeof signedPayload !== 'string' || !signedPayload) {
    res.status(400).json({ error: 'signedPayload is required' });
    return;
  }
  const result = verifyAppleServerNotificationV2(signedPayload);
  if (!result.valid || !result.externalSubId) {
    res.status(400).json({ error: result.reason ?? 'Invalid Apple notification payload' });
    return;
  }
  try {
    if (result.action === 'activate') {
      await updateSubscriptionByExternalId({
        externalSubId: result.externalSubId,
        status: 'active',
        currentPeriodEnd: result.expiresDate,
      });
    } else if (result.action === 'deactivate') {
      await updateSubscriptionByExternalId({
        externalSubId: result.externalSubId,
        status: result.notificationType === 'EXPIRED' ? 'expired' : 'canceled',
        currentPeriodEnd: new Date(),
      });
    }
    res.json({ ok: true, notificationType: result.notificationType });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.post('/api/payments/google-rtdn', async (req, res) => {
  const expectedToken = process.env.GOOGLE_RTDN_VERIFICATION_TOKEN;
  if (expectedToken && req.query.token !== expectedToken) {
    res.status(401).json({ error: 'Invalid RTDN verification token' });
    return;
  }
  const dataB64 = req.body?.message?.data;
  if (typeof dataB64 !== 'string' || !dataB64) {
    res.status(400).json({ error: 'Pub/Sub message.data is required' });
    return;
  }
  try {
    const decoded = JSON.parse(
      Buffer.from(dataB64, 'base64').toString('utf8')
    ) as {
      subscriptionNotification?: {
        purchaseToken?: string;
        notificationType?: number;
      };
    };
    const purchaseToken = decoded.subscriptionNotification?.purchaseToken;
    if (!purchaseToken) {
      res.json({ ok: true, ignored: true });
      return;
    }
    if (!getGoogleServiceAccountCredentials()) {
      res.status(501).json({ error: 'Google Play credentials not configured' });
      return;
    }
    const gpResult = await verifyGooglePlaySubscription({ purchaseToken });
    await updateSubscriptionByExternalId({
      externalSubId: gpResult.externalSubId,
      status: gpResult.active ? 'active' : 'expired',
      currentPeriodEnd: gpResult.expiryDate,
    });
    res.json({ ok: true, active: gpResult.active });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.get('/api/stats', async (_req, res) => {
  try {
    const [tracksRes, usersRes, adsRes] = await Promise.all([
      pool.query("SELECT COUNT(*)::int AS total_tracks, COALESCE(SUM(plays_count),0)::bigint AS total_plays, COALESCE(SUM(earnings_won),0)::bigint AS total_creator_won FROM tracks WHERE moderation_status = 'approved'"),
      pool.query('SELECT COUNT(*)::int AS total_users, COALESCE(SUM(fox_points),0)::bigint AS total_fp FROM users'),
      pool.query('SELECT COUNT(*)::int AS total_ads FROM ad_events'),
    ]);
    res.json({
      tracks: tracksRes.rows[0],
      users: usersRes.rows[0],
      ads: adsRes.rows[0],
    });
  } catch (err) {
    res.status(500).json({ error: String(err) });
  }
});

app.use(
  (
    err: unknown,
    req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const message = err instanceof Error ? err.message : String(err);
    console.error(
      JSON.stringify({
        level: 'error',
        ts: new Date().toISOString(),
        method: req.method,
        path: req.originalUrl,
        error: message,
      })
    );
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error' });
    }
  }
);

migrateSchema()
  .then(() => {
    app.listen(port, () => {
      console.log(
        `MusicFox PostgreSQL API listening on http://localhost:${port} (storage: ${isR2Enabled() ? 'Cloudflare R2' : 'Local Disk'})`
      );
    });
  })
  .catch((err) => {
    console.error('Failed to migrate PostgreSQL schema:', err);
    process.exit(1);
  });
