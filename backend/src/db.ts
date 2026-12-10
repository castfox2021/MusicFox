import { Pool } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

const connectionString =
  process.env.DATABASE_URL ??
  'postgresql://musicfox:musicfox_dev_password@localhost:5432/musicfox';

export const pool = new Pool({
  connectionString,
});

export const USER_PUBLIC_COLUMNS =
  'id, email, display_name, avatar_url, membership_tier, fox_points, ad_views_count, creator_earnings_won, email_verified, role, created_at, trial_ends_at';

export async function migrateSchema(): Promise<void> {
  await pool.query(`
    CREATE EXTENSION IF NOT EXISTS "pgcrypto";

    ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS auth_provider TEXT NOT NULL DEFAULT 'email';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS provider_sub TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS trial_ends_at TIMESTAMPTZ;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
    ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 1;
    ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
    ALTER TABLE users ADD CONSTRAINT users_role_check
      CHECK (role IN ('user', 'moderator', 'admin'));
    ALTER TABLE users ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

    CREATE TABLE IF NOT EXISTS auth_action_tokens (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
      token_hash TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_sub
      ON users (auth_provider, provider_sub)
      WHERE provider_sub IS NOT NULL;

    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS audio_key TEXT;
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS video_key TEXT;
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS thumbnail_key TEXT;
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS thumbnail_url TEXT;
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS lyrics TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS media_type TEXT NOT NULL DEFAULT 'audio';
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS monetized BOOLEAN NOT NULL DEFAULT TRUE;
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS inspired_by_track_id TEXT;
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'approved';
    ALTER TABLE tracks DROP CONSTRAINT IF EXISTS tracks_moderation_status_check;
    ALTER TABLE tracks ADD CONSTRAINT tracks_moderation_status_check
      CHECK (moderation_status IN ('pending', 'approved', 'rejected'));
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS moderation_note TEXT NOT NULL DEFAULT '';
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS audio_sha256 TEXT;
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS copyright_status TEXT NOT NULL DEFAULT 'clear';
    ALTER TABLE tracks DROP CONSTRAINT IF EXISTS tracks_copyright_status_check;
    ALTER TABLE tracks ADD CONSTRAINT tracks_copyright_status_check
      CHECK (copyright_status IN ('clear', 'review_required', 'blocked'));
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS copyright_note TEXT NOT NULL DEFAULT '';
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS rights_attested BOOLEAN NOT NULL DEFAULT FALSE;
    ALTER TABLE tracks ADD COLUMN IF NOT EXISTS rights_attested_at TIMESTAMPTZ;
    CREATE INDEX IF NOT EXISTS idx_tracks_audio_sha256 ON tracks (audio_sha256) WHERE audio_sha256 IS NOT NULL;

    CREATE TABLE IF NOT EXISTS comments (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      track_id TEXT NOT NULL,
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      body TEXT NOT NULL,
      likes_count INTEGER NOT NULL DEFAULT 0,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS play_events (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      track_id TEXT NOT NULL,
      listened_sec INTEGER NOT NULL DEFAULT 0,
      is_muted BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('stripe', 'toss', 'apple_iap', 'google_play')),
      external_sub_id TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'canceled', 'expired')),
      plan_amount_won INTEGER NOT NULL DEFAULT 9900,
      current_period_end TIMESTAMPTZ NOT NULL DEFAULT (NOW() + INTERVAL '30 days'),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS reports (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      reporter_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
      target_type TEXT NOT NULL CHECK (target_type IN ('track', 'comment')),
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reviewed', 'dismissed')),
      resolution_note TEXT NOT NULL DEFAULT '',
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE reports ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'open';
    ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_status_check;
    ALTER TABLE reports ADD CONSTRAINT reports_status_check
      CHECK (status IN ('open', 'reviewed', 'dismissed'));
    ALTER TABLE reports ADD COLUMN IF NOT EXISTS resolution_note TEXT NOT NULL DEFAULT '';
    ALTER TABLE reports ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ;

    CREATE TABLE IF NOT EXISTS user_likes (
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      track_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, track_id)
    );

    CREATE TABLE IF NOT EXISTS user_subscriptions (
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      artist_id TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, artist_id)
    );

    CREATE TABLE IF NOT EXISTS user_playlists (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      track_ids TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
      accent_color TEXT NOT NULL DEFAULT '#ff4e45',
      secondary_color TEXT NOT NULL DEFAULT '#2b1055',
      is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS user_search_history (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      query TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS payout_requests (
      id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount_won INTEGER NOT NULL,
      bank_name TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      account_holder TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'processing', 'paid', 'failed')),
      failure_reason TEXT NOT NULL DEFAULT '',
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    CREATE TABLE IF NOT EXISTS consumed_play_sessions (
      jti TEXT PRIMARY KEY,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );

    ALTER TABLE reward_ledger DROP CONSTRAINT IF EXISTS reward_ledger_kind_check;
    ALTER TABLE reward_ledger ADD CONSTRAINT reward_ledger_kind_check
      CHECK (kind IN (
        'listener_ad_reward',
        'creator_ad_share',
        'creator_premium_share',
        'creator_day1_play',
        'creator_prompt_royalty',
        'creator_tip',
        'creator_withdraw',
        'redeem'
      ));
  `);
}
