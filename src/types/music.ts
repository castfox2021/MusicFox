export type NavTab = 'home' | 'samples' | 'explore' | 'library' | 'studio';

export type MembershipTier = 'guest' | 'free' | 'premium';

export type MoodFilter =
  | '전체'
  | '휴식'
  | '운동'
  | '집중'
  | '출퇴근/등하교'
  | '파티'
  | '행복'
  | '슬픔';

export type RepeatMode = 'off' | 'all' | 'one';

export type PlayerTab = 'upnext' | 'lyrics' | 'related' | 'comments';

export interface TrackComment {
  id: string;
  trackId: string;
  authorName: string;
  body: string;
  createdAt: string;
}

export type MediaMode = 'song' | 'video';

export interface AudioProfile {
  bpm: number;
  rootMidi: number;
  scale: 'major' | 'minor' | 'pentatonic' | 'dorian';
  chords: number[][];
  synthType: 'lofi' | 'synthwave' | 'pop' | 'acoustic' | 'chill' | 'hiphop';
}

export interface Track {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  albumId: string;
  year: number;
  durationSec: number;
  plays: string;
  genre: string;
  moods: MoodFilter[];
  accentColor: string;
  secondaryColor: string;
  artPattern: 'vinyl' | 'waves' | 'prism' | 'fox' | 'grid' | 'sunset' | 'neon' | 'minimal';
  audio: AudioProfile;
  lyrics: string[];
  isExplicit?: boolean;
  isAiGenerated?: boolean;
  aiTool?: string;
  aiPrompt?: string;
  inspiredByTrackId?: string;
  audioUrl?: string;
  videoUrl?: string;
  thumbnailUrl?: string | null;
  audioKey?: string | null;
  videoKey?: string | null;
  thumbnailKey?: string | null;
  mediaType?: 'audio' | 'video' | 'both';
  uploadedByUser?: boolean;
  creatorUserId?: string | null;
  moderationStatus?: 'pending' | 'approved' | 'rejected';
  moderationNote?: string | null;
  audioSha256?: string | null;
  earningsWon?: number;
  adImpressions?: number;
}

export interface Album {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  year: number;
  type: '앨범' | '싱글' | 'EP';
  accentColor: string;
  secondaryColor: string;
  artPattern: Track['artPattern'];
  trackIds: string[];
}

export interface Artist {
  id: string;
  name: string;
  subscribers: string;
  genre: string;
  bio: string;
  accentColor: string;
  secondaryColor: string;
}

export interface Playlist {
  id: string;
  title: string;
  description: string;
  creator: string;
  trackIds: string[];
  accentColor: string;
  secondaryColor: string;
  isUserCreated?: boolean;
  isPinned?: boolean;
}

export type DetailView =
  | { kind: 'album'; id: string }
  | { kind: 'playlist'; id: string }
  | { kind: 'artist'; id: string }
  | { kind: 'liked' };

export interface AdConfig {
  interstitial_interval_tracks: number;
  new_user_ad_free_days: number;
  first_social_login_trial_days: number;
  interstitial_mode: 'auto' | 'rewarded_prompt' | 'off';
  rewarded_ad_fp: number;
  interstitial_ad_fp: number;
  ad_provider?: 'adsense' | 'house';
  adsense_client_id?: string;
  adsense_slot_id?: string;
}

export interface UserAccount {
  id?: string;
  loggedIn: boolean;
  name: string;
  avatarUrl?: string | null;
  tier: MembershipTier;
  foxPoints: number;
  adViewsCount: number;
  creatorEarningsWon: number;
  emailVerified?: boolean;
  role?: 'user' | 'moderator' | 'admin';
  createdAt?: string;
  trialEndsAt?: string | null;
}
