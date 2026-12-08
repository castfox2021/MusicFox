import crypto from 'node:crypto';
import { pool, USER_PUBLIC_COLUMNS } from './db.js';

export const PREMIUM_PRICE_WON = 9900;

export class SubscriptionConflictError extends Error {
  statusCode = 409;
}

export async function activatePremiumSubscription(params: {
  userId: string;
  provider: 'stripe' | 'toss' | 'apple_iap' | 'google_play';
  externalSubId: string;
  amountWon?: number;
  currentPeriodEnd?: Date;
}) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existingRes = await client.query(
      `SELECT user_id FROM subscriptions WHERE external_sub_id = $1 FOR UPDATE`,
      [params.externalSubId]
    );
    const existingUserId = existingRes.rows[0]?.user_id as string | undefined;
    if (existingUserId && existingUserId !== params.userId) {
      throw new SubscriptionConflictError(
        'Subscription transaction is already linked to another account'
      );
    }

    const periodEnd = params.currentPeriodEnd ?? null;
    await client.query(
      `INSERT INTO subscriptions (user_id, provider, external_sub_id, status, plan_amount_won, current_period_end)
       VALUES ($1, $2, $3, 'active', $4, COALESCE($5, NOW() + INTERVAL '30 days'))
       ON CONFLICT (external_sub_id)
       DO UPDATE SET
         status = 'active',
         current_period_end = COALESCE($5, subscriptions.current_period_end)`,
      [
        params.userId,
        params.provider,
        params.externalSubId,
        params.amountWon ?? PREMIUM_PRICE_WON,
        periodEnd,
      ]
    );

    const userRes = await client.query(
      `UPDATE users
       SET membership_tier = 'premium'
       WHERE id = $1
       RETURNING ${USER_PUBLIC_COLUMNS}`,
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

export async function syncExpiredSubscriptionsForUser(userId: string): Promise<void> {
  await pool.query(
    `UPDATE subscriptions
     SET status = 'expired'
     WHERE user_id = $1
       AND status = 'active'
       AND current_period_end <= NOW()`,
    [userId]
  );

  const activeRes = await pool.query(
    `SELECT 1 FROM subscriptions
     WHERE user_id = $1
       AND status = 'active'
       AND current_period_end > NOW()
     LIMIT 1`,
    [userId]
  );
  if ((activeRes.rowCount ?? 0) === 0) {
    await pool.query(
      `UPDATE users
       SET membership_tier = 'free'
       WHERE id = $1
         AND membership_tier = 'premium'`,
      [userId]
    );
  }
}

export async function updateSubscriptionByExternalId(params: {
  externalSubId: string;
  status: 'active' | 'canceled' | 'expired';
  currentPeriodEnd?: Date;
}): Promise<{ found: boolean; userId?: string }> {
  const res = await pool.query(
    `UPDATE subscriptions
     SET status = $2,
         current_period_end = COALESCE($3, current_period_end)
     WHERE external_sub_id = $1
     RETURNING user_id`,
    [params.externalSubId, params.status, params.currentPeriodEnd ?? null]
  );
  const userId = res.rows[0]?.user_id as string | undefined;
  if (!userId) return { found: false };

  if (
    params.status === 'active' &&
    (!params.currentPeriodEnd || params.currentPeriodEnd.getTime() > Date.now())
  ) {
    await pool.query(`UPDATE users SET membership_tier = 'premium' WHERE id = $1`, [
      userId,
    ]);
  } else {
    await syncExpiredSubscriptionsForUser(userId);
  }
  return { found: true, userId };
}

export function verifyWebhookHmac(
  payload: string,
  signature: string | undefined,
  secret: string | undefined
): boolean {
  if (!secret || !signature) return false;
  const expected = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('hex');
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
