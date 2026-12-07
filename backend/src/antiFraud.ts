import { pool } from './db.js';

const MIN_AD_INTERVAL_MS = 25_000; // Minimum 25 seconds between rewarded ad claims
const MAX_DAILY_AD_REWARDS = 100; // Daily cap per user to prevent bot farming

export interface AntiFraudCheckResult {
  allowed: boolean;
  reason?: string;
}

export async function checkAdRewardEligibility(params: {
  userId: string;
  isMuted?: boolean;
  watchedSec?: number;
  minWatchedSec?: number;
}): Promise<AntiFraudCheckResult> {
  if (params.isMuted) {
    return { allowed: false, reason: 'Muted playback is not eligible for rewards' };
  }
  const minSec = params.minWatchedSec ?? 5;
  if (
    params.watchedSec === undefined ||
    !Number.isFinite(params.watchedSec) ||
    params.watchedSec < minSec
  ) {
    return { allowed: false, reason: `Minimum ${minSec}s ad watch required` };
  }

  // Check last ad_event timestamp for this user
  const recentRes = await pool.query(
    `SELECT created_at FROM ad_events
     WHERE listener_user_id = $1
     ORDER BY created_at DESC
     LIMIT 1`,
    [params.userId]
  );
  const lastAt = recentRes.rows[0]?.created_at
    ? new Date(recentRes.rows[0].created_at).getTime()
    : 0;
  if (lastAt && Date.now() - lastAt < MIN_AD_INTERVAL_MS) {
    return {
      allowed: false,
      reason: 'Ad reward cooldown active (min 25s interval)',
    };
  }

  // Check daily ad reward cap
  const dailyRes = await pool.query(
    `SELECT COUNT(*)::int AS cnt FROM ad_events
     WHERE listener_user_id = $1
       AND created_at >= NOW() - INTERVAL '24 hours'`,
    [params.userId]
  );
  const dailyCount = dailyRes.rows[0]?.cnt ?? 0;
  if (dailyCount >= MAX_DAILY_AD_REWARDS) {
    return {
      allowed: false,
      reason: 'Daily ad reward limit reached (100/day)',
    };
  }

  return { allowed: true };
}
