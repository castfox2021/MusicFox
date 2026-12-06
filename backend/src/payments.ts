import crypto from 'node:crypto';
import { pool } from './db.js';

export const PREMIUM_PRICE_WON = 9900;

export async function activatePremiumSubscription(params: {
  userId: string;
  provider: 'stripe' | 'toss' | 'apple_iap' | 'google_play';
  externalSubId: string;
  amountWon?: number;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    await client.query(
      `INSERT INTO subscriptions (user_id, provider, external_sub_id, status, plan_amount_won)
       VALUES ($1, $2, $3, 'active', $4)
       ON CONFLICT (external_sub_id)
       DO UPDATE SET status = 'active', current_period_end = NOW() + INTERVAL '30 days'`,
      [
        params.userId,
        params.provider,
        params.externalSubId,
        params.amountWon ?? PREMIUM_PRICE_WON,
      ]
    );

    const userRes = await client.query(
      `UPDATE users
       SET membership_tier = 'premium'
       WHERE id = $1
       RETURNING id, email, display_name, membership_tier, fox_points, ad_views_count, creator_earnings_won`,
      [params.userId]
    );

    await client.query('COMMIT');
    return userRes.rows[0];
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export function verifyWebhookHmac(
  payload: string,
  signature: string | undefined,
  secret: string | undefined
): boolean {
  if (!secret) return true; // Allow local dev testing when secret is unset
  if (!signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
