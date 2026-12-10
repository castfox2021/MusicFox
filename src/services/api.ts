const API_BASE =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';

const TOKEN_KEY = 'musicfox_jwt';
const DEFAULT_TIMEOUT_MS = 12_000;
const UPLOAD_TIMEOUT_MS = 30_000;

const unauthorizedListeners = new Set<() => void>();

export function onUnauthorized(listener: () => void): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

function notifyUnauthorized() {
  setAuthToken(null);
  unauthorizedListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // ignore listener errors
    }
  });
}

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string | null) {
  try {
    if (token) {
      localStorage.setItem(TOKEN_KEY, token);
    } else {
      localStorage.removeItem(TOKEN_KEY);
    }
  } catch {
    // ignore storage errors in restricted environments
  }
}

function mergeAbortSignals(
  externalSignal: AbortSignal | null | undefined,
  timeoutMs: number
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      globalThis.clearTimeout(timer);
      externalSignal?.removeEventListener('abort', onExternalAbort);
    },
  };
}

async function apiFetch<T>(
  path: string,
  options: RequestInit & { timeoutMs?: number } = {}
): Promise<T | null> {
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...fetchOptions } = options;
  const method = (fetchOptions.method ?? 'GET').toUpperCase();
  const isIdempotentGet = method === 'GET';
  const maxAttempts = isIdempotentGet ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const token = getAuthToken();
    const isBinaryBody =
      fetchOptions.body instanceof Blob || fetchOptions.body instanceof FormData;
    const headers: Record<string, string> = {
      ...(!isBinaryBody ? { 'Content-Type': 'application/json' } : {}),
      ...(fetchOptions.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const { signal, cleanup } = mergeAbortSignals(externalSignal, timeoutMs);
    try {
      const res = await fetch(`${API_BASE}${path}`, {
        ...fetchOptions,
        headers,
        signal,
      });

      if (res.status === 401 && token) {
        notifyUnauthorized();
        return null;
      }

      if (!res.ok) {
        if (isIdempotentGet && res.status >= 500 && attempt < maxAttempts) {
          await new Promise((r) => globalThis.setTimeout(r, 400));
          continue;
        }
        return null;
      }

      if (res.status === 204) return null;
      return (await res.json()) as T;
    } catch {
      if (externalSignal?.aborted || attempt >= maxAttempts) {
        return null;
      }
      await new Promise((r) => globalThis.setTimeout(r, 400));
    } finally {
      cleanup();
    }
  }
  return null;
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
  email_verified?: boolean;
  role?: 'user' | 'moderator' | 'admin';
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
  ad_provider?: 'adsense' | 'house';
  adsense_client_id?: string;
  adsense_slot_id?: string;
}

export type AuthAttemptResult =
  | { ok: true; token: string; user: ApiUser }
  | { ok: false; status: number; networkError: boolean; error: string };

async function apiAuthPost(
  path: string,
  body: Record<string, unknown>
): Promise<AuthAttemptResult> {
  const { signal, cleanup } = mergeAbortSignals(undefined, DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const errBody = (await res.json()) as { error?: string };
        if (errBody?.error) message = errBody.error;
      } catch {
        // ignore invalid json error body
      }
      return {
        ok: false,
        status: res.status,
        networkError: res.status >= 500,
        error: message,
      };
    }
    const data = (await res.json()) as { token: string; user: ApiUser };
    if (data?.token) setAuthToken(data.token);
    return { ok: true, token: data.token, user: data.user };
  } catch {
    return {
      ok: false,
      status: 0,
      networkError: true,
      error: 'Network error',
    };
  } finally {
    cleanup();
  }
}

export async function apiRegisterDetailed(params: {
  email: string;
  password: string;
  display_name: string;
}): Promise<AuthAttemptResult> {
  return apiAuthPost('/auth/register', params);
}

export async function apiLoginDetailed(params: {
  email: string;
  password: string;
}): Promise<AuthAttemptResult> {
  return apiAuthPost('/auth/login', params);
}

export async function apiRegister(params: {
  email: string;
  password: string;
  display_name: string;
}): Promise<{ token: string; user: ApiUser } | null> {
  const res = await apiRegisterDetailed(params);
  return res.ok ? { token: res.token, user: res.user } : null;
}

export async function apiLogin(params: {
  email: string;
  password: string;
}): Promise<{ token: string; user: ApiUser } | null> {
  const res = await apiLoginDetailed(params);
  return res.ok ? { token: res.token, user: res.user } : null;
}

export async function apiForgotPassword(email: string): Promise<{
  ok: boolean;
  delivered?: boolean;
  dev_code?: string;
} | null> {
  return apiFetch('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export async function apiResetPassword(params: {
  email: string;
  code: string;
  new_password: string;
}): Promise<{ ok: boolean } | null> {
  return apiFetch('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function apiRequestEmailVerification(): Promise<{
  ok: boolean;
  already_verified?: boolean;
  delivered?: boolean;
  dev_code?: string;
} | null> {
  if (!getAuthToken()) return null;
  return apiFetch('/auth/request-email-verification', { method: 'POST' });
}

export async function apiVerifyEmail(
  code: string
): Promise<{ ok: boolean; user?: ApiUser } | null> {
  if (!getAuthToken()) return null;
  return apiFetch('/auth/verify-email', {
    method: 'POST',
    body: JSON.stringify({ code }),
  });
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
  if (!getAuthToken()) return null;
  return apiFetch<ApiUser>('/me/avatar', {
    method: 'PUT',
    headers: {
      'Content-Type': file.type || 'image/jpeg',
    },
    body: file,
    timeoutMs: UPLOAD_TIMEOUT_MS,
  });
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

export type CreateTrackResult =
  | { ok: true; track: Record<string, unknown> }
  | { ok: false; status: number; error: string };

export async function apiCreateTrackDetailed(params: {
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
  audio_sha256?: string | null;
  rights_attested?: boolean;
}): Promise<CreateTrackResult> {
  const token = getAuthToken();
  const { signal, cleanup } = mergeAbortSignals(undefined, DEFAULT_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/tracks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(params),
      signal,
    });
    if (res.status === 401 && token) {
      notifyUnauthorized();
      return { ok: false, status: 401, error: '세션이 만료되었습니다. 다시 로그인해 주세요.' };
    }
    if (!res.ok) {
      let msg = `HTTP ${res.status}`;
      try {
        const body = (await res.json()) as { error?: string };
        if (body?.error) msg = body.error;
      } catch {
        // ignore
      }
      return { ok: false, status: res.status, error: msg };
    }
    const track = (await res.json()) as Record<string, unknown>;
    return { ok: true, track };
  } catch {
    return { ok: false, status: 0, error: '네트워크 오류로 트랙을 등록하지 못했습니다.' };
  } finally {
    cleanup();
  }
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
  audio_sha256?: string | null;
}): Promise<Record<string, unknown> | null> {
  const res = await apiCreateTrackDetailed(params);
  return res.ok ? res.track : null;
}

export async function apiAppealTrack(
  trackId: string,
  appealNote: string
): Promise<{ ok: boolean; track?: ApiTrackRow } | null> {
  if (!getAuthToken()) return null;
  return apiFetch<{ ok: boolean; track?: ApiTrackRow }>(
    `/tracks/${encodeURIComponent(trackId)}/appeal`,
    {
      method: 'POST',
      body: JSON.stringify({ appeal_note: appealNote }),
    }
  );
}

export async function apiGetPlaybackUrls(
  trackId: string,
  adminKey?: string
): Promise<{
  audioUrl: string | null;
  videoUrl: string | null;
  expiresInSec: number;
  storage: string;
} | null> {
  return apiFetch(`/media/play-url/${encodeURIComponent(trackId)}`, {
    headers: adminKey ? { 'x-admin-key': adminKey } : undefined,
  });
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
  moderation_status?: 'pending' | 'approved' | 'rejected';
  moderation_note?: string | null;
  copyright_status?: 'clear' | 'review_required' | 'blocked';
  copyright_note?: string | null;
}

export async function apiFetchTracks(): Promise<ApiTrackRow[] | null> {
  return apiFetch<ApiTrackRow[]>('/tracks');
}

export async function apiFetchTracksPage(params?: {
  limit?: number;
  offset?: number;
}): Promise<{ tracks: ApiTrackRow[]; total: number; limit: number; offset: number } | null> {
  const limit = params?.limit ?? 60;
  const offset = params?.offset ?? 0;
  return apiFetch<{ tracks: ApiTrackRow[]; total: number; limit: number; offset: number }>(
    `/tracks?paginated=1&limit=${encodeURIComponent(String(limit))}&offset=${encodeURIComponent(String(offset))}`
  );
}

export async function apiFetchMyTracks(): Promise<ApiTrackRow[] | null> {
  if (!getAuthToken()) return null;
  return apiFetch<ApiTrackRow[]>('/me/tracks');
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

export async function apiDeletePlaylist(playlistId: string): Promise<boolean> {
  if (!getAuthToken()) return false;
  const res = await apiFetch<{ ok?: boolean }>(
    `/me/playlists/${encodeURIComponent(playlistId)}`,
    { method: 'DELETE' }
  );
  return Boolean(res);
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

export type AdminApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; error: string };

async function adminFetch<T>(
  adminKey: string,
  path: string,
  options: RequestInit = {}
): Promise<AdminApiResult<T>> {
  const { signal, cleanup } = mergeAbortSignals(options.signal, DEFAULT_TIMEOUT_MS);
  const token = getAuthToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (adminKey) {
    headers['x-admin-key'] = adminKey;
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      signal,
    });
    if (!res.ok) {
      let message = `HTTP ${res.status}`;
      try {
        const errBody = (await res.json()) as { error?: string };
        if (errBody?.error) message = errBody.error;
      } catch {
        // ignore non-json error body
      }
      return { ok: false, status: res.status, error: message };
    }
    const data = (await res.json()) as T;
    return { ok: true, data };
  } catch {
    return { ok: false, status: 0, error: '네트워크 오류가 발생했습니다.' };
  } finally {
    cleanup();
  }
}

export interface ApiAdminTrack extends ApiTrackRow {
  creator_email?: string | null;
  creator_display_name?: string | null;
  created_at?: string;
}

export interface ApiAdminReport {
  id: string;
  reporter_user_id?: string | null;
  reporter_email?: string | null;
  target_type: 'track' | 'comment';
  target_id: string;
  reason: string;
  status: 'open' | 'reviewed' | 'dismissed';
  resolution_note?: string;
  created_at: string;
}

export interface ApiAdminPayout extends ApiPayoutRequest {
  email?: string;
  display_name?: string;
}

export async function apiAdminFetchTracks(
  adminKey: string,
  status: 'pending' | 'approved' | 'rejected' | 'all' = 'pending'
): Promise<AdminApiResult<ApiAdminTrack[]>> {
  return adminFetch<ApiAdminTrack[]>(
    adminKey,
    `/admin/tracks?status=${encodeURIComponent(status)}`
  );
}

export async function apiAdminModerateTrack(
  adminKey: string,
  trackId: string,
  status: 'approved' | 'rejected' | 'pending',
  note?: string,
  copyrightBlocked?: boolean
): Promise<AdminApiResult<{ ok: boolean; track: ApiAdminTrack }>> {
  return adminFetch(adminKey, `/admin/tracks/${encodeURIComponent(trackId)}/moderation`, {
    method: 'PATCH',
    body: JSON.stringify({ status, note, copyright_blocked: copyrightBlocked }),
  });
}

export async function apiAdminFetchReports(
  adminKey: string,
  status: 'open' | 'reviewed' | 'dismissed' | 'all' = 'open'
): Promise<AdminApiResult<ApiAdminReport[]>> {
  return adminFetch<ApiAdminReport[]>(
    adminKey,
    `/admin/reports?status=${encodeURIComponent(status)}`
  );
}

export async function apiAdminResolveReport(
  adminKey: string,
  reportId: string,
  params: {
    status: 'reviewed' | 'dismissed';
    resolution_note?: string;
    reject_track?: boolean;
  }
): Promise<AdminApiResult<{ ok: boolean; report: ApiAdminReport }>> {
  return adminFetch(adminKey, `/admin/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    body: JSON.stringify(params),
  });
}

export async function apiAdminFetchPayouts(
  adminKey: string
): Promise<AdminApiResult<ApiAdminPayout[]>> {
  const res = await adminFetch<ApiAdminPayout[] | { payouts: ApiAdminPayout[] }>(
    adminKey,
    '/admin/payouts'
  );
  if (!res.ok) return res;
  const rows = Array.isArray(res.data) ? res.data : (res.data.payouts ?? []);
  return { ok: true, data: rows };
}

export async function apiAdminUpdatePayout(
  adminKey: string,
  payoutId: string,
  status: 'processing' | 'paid' | 'failed',
  failureReason?: string
): Promise<AdminApiResult<{ ok: boolean; payout: ApiAdminPayout }>> {
  return adminFetch(adminKey, `/admin/payouts/${encodeURIComponent(payoutId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, failure_reason: failureReason }),
  });
}

export interface ApiAdminUser {
  id: string;
  email: string;
  display_name: string;
  role: 'user' | 'moderator' | 'admin';
  email_verified?: boolean;
  membership_tier?: string;
  created_at: string;
}

export async function apiAdminFetchUsers(
  adminKey: string,
  query = ''
): Promise<AdminApiResult<ApiAdminUser[]>> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  return adminFetch<ApiAdminUser[]>(adminKey, `/admin/users${qs}`);
}

export async function apiAdminSetUserRole(
  adminKey: string,
  userId: string,
  role: 'user' | 'moderator' | 'admin'
): Promise<AdminApiResult<{ ok: boolean; user: ApiAdminUser }>> {
  return adminFetch(adminKey, `/admin/users/${encodeURIComponent(userId)}/role`, {
    method: 'PATCH',
    body: JSON.stringify({ role }),
  });
}

export async function apiDeleteTrack(
  trackId: string
): Promise<{ ok: boolean; deletedId?: string }> {
  const res = await apiFetch<{ ok: boolean; deletedId: string }>(
    `/tracks/${encodeURIComponent(trackId)}`,
    { method: 'DELETE' }
  );
  if (!res) return { ok: false };
  return res;
}

export async function apiUpdateTrack(
  trackId: string,
  payload: {
    title: string;
    genre?: string;
    moods?: string[];
    lyrics?: string[];
    ai_prompt?: string;
  }
): Promise<{ ok: boolean; track?: ApiTrackRow }> {
  const res = await apiFetch<{ ok: boolean; track: ApiTrackRow }>(
    `/tracks/${encodeURIComponent(trackId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }
  );
  if (!res) return { ok: false };
  return res;
}
