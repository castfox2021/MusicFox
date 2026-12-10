-- MusicFox PostgreSQL Schema (No SQLite)

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT,
  auth_provider TEXT NOT NULL DEFAULT 'email' CHECK (auth_provider IN ('email', 'google', 'apple')),
  provider_sub TEXT,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  membership_tier TEXT NOT NULL DEFAULT 'free' CHECK (membership_tier IN ('free', 'premium')),
  fox_points INTEGER NOT NULL DEFAULT 0 CHECK (fox_points >= 0),
  ad_views_count INTEGER NOT NULL DEFAULT 0,
  creator_earnings_won INTEGER NOT NULL DEFAULT 0,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin')),
  token_version INTEGER NOT NULL DEFAULT 1,
  trial_ends_at TIMESTAMPTZ,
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

CREATE TABLE IF NOT EXISTS tracks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  title TEXT NOT NULL,
  artist TEXT NOT NULL,
  album TEXT NOT NULL DEFAULT 'AI Creator Single',
  genre TEXT NOT NULL,
  moods TEXT[] NOT NULL DEFAULT ARRAY['휴식']::TEXT[],
  duration_sec INTEGER NOT NULL DEFAULT 180,
  is_ai_generated BOOLEAN NOT NULL DEFAULT TRUE,
  ai_tool TEXT,
  ai_prompt TEXT,
  audio_url TEXT,
  audio_key TEXT,
  video_key TEXT,
  thumbnail_key TEXT,
  thumbnail_url TEXT,
  media_type TEXT NOT NULL DEFAULT 'audio' CHECK (media_type IN ('audio', 'video', 'both')),
  monetized BOOLEAN NOT NULL DEFAULT TRUE,
  inspired_by_track_id TEXT,
  moderation_status TEXT NOT NULL DEFAULT 'approved' CHECK (moderation_status IN ('pending', 'approved', 'rejected')),
  moderation_note TEXT NOT NULL DEFAULT '',
  reviewed_at TIMESTAMPTZ,
  audio_sha256 TEXT,
  copyright_status TEXT NOT NULL DEFAULT 'clear' CHECK (copyright_status IN ('clear', 'review_required', 'blocked')),
  copyright_note TEXT NOT NULL DEFAULT '',
  rights_attested BOOLEAN NOT NULL DEFAULT FALSE,
  rights_attested_at TIMESTAMPTZ,
  accent_color TEXT NOT NULL DEFAULT '#ff4e45',
  secondary_color TEXT NOT NULL DEFAULT '#2b1055',
  plays_count BIGINT NOT NULL DEFAULT 0,
  ad_impressions BIGINT NOT NULL DEFAULT 0,
  earnings_won BIGINT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_sub
  ON users (auth_provider, provider_sub)
  WHERE provider_sub IS NOT NULL;

CREATE TABLE IF NOT EXISTS ad_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  listener_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  track_id UUID REFERENCES tracks(id) ON DELETE SET NULL,
  ad_revenue_won INTEGER NOT NULL DEFAULT 75,
  listener_reward_fp INTEGER NOT NULL DEFAULT 15,   -- 20% to logged-in listener
  creator_share_won INTEGER NOT NULL DEFAULT 45,    -- 60% to AI track creator
  platform_share_won INTEGER NOT NULL DEFAULT 15,   -- 20% to platform
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_sub
  ON users (auth_provider, provider_sub)
  WHERE provider_sub IS NOT NULL;

CREATE TABLE IF NOT EXISTS reward_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('listener_ad_reward', 'creator_ad_share', 'creator_premium_share', 'creator_day1_play', 'creator_prompt_royalty', 'creator_tip', 'creator_withdraw', 'redeem')),
  amount_fp_or_won INTEGER NOT NULL,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_provider_sub
  ON users (auth_provider, provider_sub)
  WHERE provider_sub IS NOT NULL;

-- Seed default creator user and AI tracks
INSERT INTO users (id, email, display_name, membership_tier, fox_points, ad_views_count, creator_earnings_won)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'creator@musicfox.live',
  'FoxCreator',
  'free',
  320,
  14,
  12400
) ON CONFLICT (email) DO NOTHING;

INSERT INTO tracks (creator_user_id, title, artist, album, genre, moods, duration_sec, is_ai_generated, ai_tool, ai_prompt, accent_color, secondary_color, plays_count, ad_impressions, earnings_won)
VALUES
  ('11111111-1111-1111-1111-111111111111', '새벽 두 시의 여우', '여우비 (Foxrain)', 'Midnight Fox', '신스팝', ARRAY['휴식', '집중'], 214, TRUE, 'Suno v4', 'Dreamy Korean synthpop, 96 BPM, analog warm pad, late night Seoul street mood', '#ff4e45', '#2b1055', 14200000, 42100, 184200),
  ('11111111-1111-1111-1111-111111111111', '한강 드라이브 (88 MHz)', 'NEON SEOUL', 'Seoul City Lights', '시티팝', ARRAY['출퇴근/등하교', '행복'], 198, TRUE, 'Udio 1.5', '80s Tokyo & Seoul city pop drive, 112 BPM, slap bass, retro brass synth', '#00d2ff', '#1e3c72', 8900000, 28400, 129500),
  ('11111111-1111-1111-1111-111111111111', 'SUPERNOVA RUSH', '루나 (LUNA K)', 'HYPERNOVA', 'K-POP', ARRAY['운동', '파티', '행복'], 189, TRUE, 'Suno v4', 'High energy futuristic K-POP dance anthem, 128 BPM, explosive chorus', '#f953c6', '#5b0e42', 48100000, 96300, 412800)
ON CONFLICT DO NOTHING;
