const API_BASE =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';

const TOKEN_KEY = 'musicfox_jwt';

export function getAuthToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T | null> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

export interface ApiUser {
  id: string;
  email: string;
  display_name: string;
  avatar_url?: string | null;
  membership_tier: 'free' | 'premium';
  fox_points: number;
  ad_views_count: number;
  creator_earnings_won: number;
  created_at?: string;
  trial_ends_at?: string | null;
}

export interface ApiAdConfig {
  interstitial_interval_tracks: number;
  new_user_ad_free_days: number;
  first_social_login_trial_days: number;
  interstitial_mode: 'auto' | 'rewarded_prompt' | 'off';
  rewarded_ad_fp: number;
  interstitial_ad_fp: number;
}

export async function apiRegister(params: {
  email: string;
  password: string;
  display_name: string;
}): Promise<{ token: string; user: ApiUser } | null> {
  const data = await apiFetch<{ token: string; user: ApiUser }>('/auth/register', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (data?.token) setAuthToken(data.token);
  return data;
}

export async function apiLogin(params: {
  email: string;
  password: string;
}): Promise<{ token: string; user: ApiUser } | null> {
  const data = await apiFetch<{ token: string; user: ApiUser }>('/auth/login', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  if (data?.token) setAuthToken(data.token);
  return data;
}

export async function apiGoogleLogin(
  idToken: string
): Promise<{ token: string; user: ApiUser } | null> {
  const data = await apiFetch<{ token: string; user: ApiUser }>('/auth/google', {
    method: 'POST',
    body: JSON.stringify({ id_token: idToken }),
  });
  if (data?.token) setAuthToken(data.token);
  return data;
}

export async function apiAppleLogin(
  idToken: string,
  displayName?: string
): Promise<{ token: string; user: ApiUser } | null> {
  const data = await apiFetch<{ token: string; user: ApiUser }>('/auth/apple', {
    method: 'POST',
    body: JSON.stringify({ id_token: idToken, display_name: displayName }),
  });
  if (data?.token) setAuthToken(data.token);
  return data;
}

export async function apiFetchMe(): Promise<ApiUser | null> {
  if (!getAuthToken()) return null;
  return apiFetch<ApiUser>('/auth/me');
}

export async function apiUploadAvatar(file: File): Promise<ApiUser | null> {
  const token = getAuthToken();
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE}/me/avatar`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': file.type || 'image/jpeg',
      },
      body: file,
    });
    if (!res.ok) return null;
    return (await res.json()) as ApiUser;
  } catch {
    return null;
  }
}

export async function apiDeleteAvatar(): Promise<ApiUser | null> {
  if (!getAuthToken()) return null;
  return apiFetch<ApiUser>('/me/avatar', { method: 'DELETE' });
}

export async function apiUpdateMembership(
  tier: 'free' | 'premium'
): Promise<ApiUser | null> {
  return apiFetch<ApiUser>('/me/membership', {
    method: 'PATCH',
    body: JSON.stringify({ membership_tier: tier }),
  });
}

export async function apiFetchAdConfig(): Promise<ApiAdConfig | null> {
  return apiFetch<ApiAdConfig>('/config/ads');
}

export async function apiStartAdSession(
  adType: 'rewarded' | 'interstitial' = 'rewarded'
): Promise<{ ad_session_token: string; started_at: number } | null> {
  return apiFetch<{ ad_session_token: string; started_at: number }>('/ads/start', {
    method: 'POST',
    body: JSON.stringify({ ad_type: adType }),
  });
}

export async function apiCompleteAd(
  trackId?: string,
  adType: 'rewarded' | 'interstitial' = 'rewarded',
  options?: { watchedSec?: number; adSessionToken?: string | null }
): Promise<{ user: ApiUser; reward_fp: number } | null> {
  return apiFetch<{ user: ApiUser; reward_fp: number }>('/ads/complete', {
    method: 'POST',
    body: JSON.stringify({
      track_id: trackId,
      ad_type: adType,
      watched_sec: options?.watchedSec ?? 5,
      ad_session_token: options?.adSessionToken ?? undefined,
    }),
  });
}

export async function apiRedeemPoints(): Promise<{
  user: ApiUser;
  redeemed: number;
} | null> {
  return apiFetch<{ user: ApiUser; redeemed: number }>('/studio/redeem', {
    method: 'POST',
  });
}

export async function apiCreateTrack(params: {
  title: string;
  artist: string;
  genre: string;
  moods: string[];
  is_ai_generated?: boolean;
  ai_tool?: string;
  ai_prompt?: string;
  duration_sec?: number;
  audio_key?: string | null;
  video_key?: string | null;
  thumbnail_key?: string | null;
  lyrics?: string[];
  inspired_by_track_id?: string | null;
}): Promise<Record<string, unknown> | null> {
  return apiFetch<Record<string, unknown>>('/tracks', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function apiGetPlaybackUrls(trackId: string): Promise<{
  audioUrl: string | null;
  videoUrl: string | null;
  expiresInSec: number;
  storage: string;
} | null> {
  return apiFetch(`/media/play-url/${encodeURIComponent(trackId)}`);
}

export interface ApiTrackRow {
  id: string;
  creator_user_id?: string | null;
  title: string;
  artist: string;
  album: string;
  genre: string;
  moods: string[];
  duration_sec: number;
  is_ai_generated: boolean;
  ai_tool?: string;
  ai_prompt?: string;
  audio_url?: string;
  audio_key?: string;
  video_key?: string;
  thumbnail_key?: string;
  thumbnail_url?: string;
  lyrics?: string[];
  media_type?: 'audio' | 'video' | 'both';
  accent_color?: string;
  secondary_color?: string;
  plays_count?: number;
  ad_impressions?: number;
  earnings_won?: number;
}

export async function apiFetchTracks(): Promise<ApiTrackRow[] | null> {
  return apiFetch<ApiTrackRow[]>('/tracks');
}

export interface ApiComment {
  id: string;
  track_id: string;
  author_name: string;
  body: string;
  likes_count: number;
  created_at: string;
}

export async function apiGetComments(trackId: string): Promise<ApiComment[] | null> {
  return apiFetch<ApiComment[]>(`/tracks/${encodeURIComponent(trackId)}/comments`);
}

export async function apiPostComment(
  trackId: string,
  body: string
): Promise<ApiComment | null> {
  return apiFetch<ApiComment>(`/tracks/${encodeURIComponent(trackId)}/comments`, {
    method: 'POST',
    body: JSON.stringify({ body }),
  });
}

export interface ApiLedgerItem {
  id: string;
  kind:
    | 'listener_ad_reward'
    | 'creator_ad_share'
    | 'creator_premium_share'
    | 'creator_day1_play'
    | 'creator_prompt_royalty'
    | 'creator_tip'
    | 'creator_withdraw'
    | 'redeem';
  amount_fp_or_won: number;
  description: string;
  created_at: string;
}

export async function apiTipTrack(
  trackId: string,
  amountFp = 10
): Promise<{ user: ApiUser; tippedFp: number } | null> {
  return apiFetch(`/tracks/${encodeURIComponent(trackId)}/tip`, {
    method: 'POST',
    body: JSON.stringify({ amount_fp: amountFp }),
  });
}

export async function apiGetLedger(): Promise<ApiLedgerItem[] | null> {
  return apiFetch<ApiLedgerItem[]>('/studio/ledger');
}

export async function apiStartPlaySession(trackId: string): Promise<{
  play_session_token: string;
  started_at: number;
} | null> {
  return apiFetch(`/tracks/${encodeURIComponent(trackId)}/play-start`, {
    method: 'POST',
  });
}

export async function apiRecordPlay(params: {
  trackId: string;
  listenedSec: number;
  isMuted: boolean;
  playSessionToken?: string | null;
}): Promise<{ ok: boolean; counted: boolean; creatorCreditedWon?: number } | null> {
  return apiFetch(`/tracks/${encodeURIComponent(params.trackId)}/play`, {
    method: 'POST',
    body: JSON.stringify({
      listened_sec: params.listenedSec,
      is_muted: params.isMuted,
      play_session_token: params.playSessionToken ?? undefined,
    }),
  });
}

export interface ApiPayoutRequest {
  id: string;
  amount_won: number;
  bank_name: string;
  account_number: string;
  account_holder: string;
  status: 'pending' | 'processing' | 'paid' | 'failed';
  failure_reason: string;
  created_at: string;
  updated_at: string;
}

export async function apiFetchPayouts(): Promise<ApiPayoutRequest[]> {
  const res = await apiFetch<{ payouts: ApiPayoutRequest[] }>('/studio/payouts');
  return res?.payouts ?? [];
}

export async function apiWithdrawCreatorEarnings(bankInfo?: {
  bank_name: string;
  account_number: string;
  account_holder: string;
}): Promise<{
  user: ApiUser;
  withdrawnWon: number;
  payoutRequest?: ApiPayoutRequest;
} | null> {
  return apiFetch('/studio/withdraw-creator', {
    method: 'POST',
    body: JSON.stringify(bankInfo ?? {}),
  });
}

export async function apiCreateCheckout(
  provider: 'stripe' | 'toss'
): Promise<{ checkoutUrl: string; orderId: string } | null> {
  return apiFetch<{ checkoutUrl: string; orderId: string }>('/payments/checkout', {
    method: 'POST',
    body: JSON.stringify({ provider }),
  });
}

export async function apiDeleteAccount(): Promise<{ ok: boolean } | null> {
  const res = await apiFetch<{ ok: boolean }>('/auth/me', { method: 'DELETE' });
  if (res?.ok) setAuthToken(null);
  return res;
}

export async function apiReportContent(params: {
  targetType: 'track' | 'comment';
  targetId: string;
  reason: string;
}): Promise<{ ok: boolean } | null> {
  return apiFetch<{ ok: boolean }>('/reports', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export interface ApiUserPlaylist {
  id: string;
  title: string;
  description: string;
  track_ids: string[];
  accent_color: string;
  secondary_color: string;
  is_pinned: boolean;
}

export interface ApiLibraryResponse {
  likedTrackIds: string[];
  subscribedArtistIds: string[];
  recentlyPlayedIds: string[];
  playlists: ApiUserPlaylist[];
}

export async function apiFetchLibrary(): Promise<ApiLibraryResponse | null> {
  if (!getAuthToken()) return null;
  return apiFetch<ApiLibraryResponse>('/me/library');
}

export async function apiSetLike(trackId: string, liked: boolean): Promise<boolean> {
  if (!getAuthToken()) return false;
  const res = await apiFetch<{ ok: boolean }>(
    `/me/likes/${encodeURIComponent(trackId)}`,
    { method: liked ? 'PUT' : 'DELETE' }
  );
  return Boolean(res?.ok);
}

export async function apiSetSubscription(
  artistId: string,
  subscribed: boolean
): Promise<boolean> {
  if (!getAuthToken()) return false;
  const res = await apiFetch<{ ok: boolean }>(
    `/me/subscriptions/${encodeURIComponent(artistId)}`,
    { method: subscribed ? 'PUT' : 'DELETE' }
  );
  return Boolean(res?.ok);
}

export async function apiCreatePlaylist(params: {
  title: string;
  description: string;
  accent_color: string;
  secondary_color: string;
}): Promise<ApiUserPlaylist | null> {
  if (!getAuthToken()) return null;
  return apiFetch<ApiUserPlaylist>('/me/playlists', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function apiAddTrackToPlaylist(
  playlistId: string,
  trackId: string
): Promise<ApiUserPlaylist | null> {
  if (!getAuthToken()) return null;
  return apiFetch<ApiUserPlaylist>(
    `/me/playlists/${encodeURIComponent(playlistId)}/tracks`,
    {
      method: 'POST',
      body: JSON.stringify({ trackId }),
    }
  );
}

export async function apiRemoveTrackFromPlaylist(
  playlistId: string,
  trackId: string
): Promise<ApiUserPlaylist | null> {
  if (!getAuthToken()) return null;
  return apiFetch<ApiUserPlaylist>(
    `/me/playlists/${encodeURIComponent(playlistId)}/tracks/${encodeURIComponent(trackId)}`,
    { method: 'DELETE' }
  );
}

export async function apiSearchTracks(
  q: string,
  opts?: { genre?: string; limit?: number; offset?: number }
): Promise<{ tracks: ApiTrackRow[]; total: number } | null> {
  const params = new URLSearchParams();
  if (q.trim()) params.set('q', q.trim());
  if (opts?.genre) params.set('genre', opts.genre);
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.offset) params.set('offset', String(opts.offset));
  return apiFetch<{ tracks: ApiTrackRow[]; total: number }>(
    `/search?${params.toString()}`
  );
}

export async function apiFetchSearchHistory(): Promise<string[]> {
  if (!getAuthToken()) return [];
  const res = await apiFetch<{ queries: string[] }>('/me/search-history');
  return res?.queries ?? [];
}

export async function apiSaveSearchHistory(query: string): Promise<void> {
  if (!getAuthToken() || !query.trim()) return;
  await apiFetch('/me/search-history', {
    method: 'POST',
    body: JSON.stringify({ query: query.trim() }),
  });
}

export async function apiClearSearchHistory(): Promise<void> {
  if (!getAuthToken()) return;
  await apiFetch('/me/search-history', { method: 'DELETE' });
}

export async function apiFetchRecommendations(): Promise<{
  preferredGenres: string[];
  tracks: ApiTrackRow[];
} | null> {
  return apiFetch<{ preferredGenres: string[]; tracks: ApiTrackRow[] }>(
    '/recommendations'
  );
}
