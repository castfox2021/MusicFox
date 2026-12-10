import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  apiAdminFetchPayouts,
  apiCreateTrackDetailed,
  apiFetchAdConfig,
  apiFetchMe,
  apiFetchMyTracks,
  apiForgotPassword,
  apiLogin,
  apiLoginDetailed,
  apiRegisterDetailed,
  apiResetPassword,
  getAuthToken,
  onUnauthorized,
  setAuthToken,
} from './api';

describe('api client resilience', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('stores and clears JWT tokens safely', () => {
    expect(getAuthToken()).toBeNull();
    setAuthToken('jwt-123');
    expect(getAuthToken()).toBe('jwt-123');
    setAuthToken(null);
    expect(getAuthToken()).toBeNull();
  });

  it('clears token and notifies listeners on 401 for authenticated requests', async () => {
    setAuthToken('expired-jwt');
    const unauthSpy = vi.fn();
    const unsub = onUnauthorized(unauthSpy);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(null, { status: 401 }))
    );

    const res = await apiFetchMe();
    unsub();

    expect(res).toBeNull();
    expect(getAuthToken()).toBeNull();
    expect(unauthSpy).toHaveBeenCalledTimes(1);
  });

  it('retries GET requests once on 5xx and succeeds', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            interstitial_interval_tracks: 3,
            new_user_ad_free_days: 7,
            first_social_login_trial_days: 30,
            interstitial_mode: 'auto',
            rewarded_ad_fp: 10,
            interstitial_ad_fp: 5,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      );

    vi.stubGlobal('fetch', fetchMock);

    const cfg = await apiFetchAdConfig();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(cfg?.rewarded_ad_fp).toBe(10);
  });

  it('does not retry POST requests on 5xx', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 500 }));
    vi.stubGlobal('fetch', fetchMock);

    const res = await apiLogin({ email: 'a@b.com', password: 'secret' });
    expect(res).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('distinguishes 401/409 auth rejections from network errors', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Invalid credentials' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const loginRes = await apiLoginDetailed({ email: 'a@b.com', password: 'wrong' });
    expect(loginRes).toEqual({
      ok: false,
      status: 401,
      networkError: false,
      error: 'Invalid credentials',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Email already registered' }), {
          status: 409,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    const regRes = await apiRegisterDetailed({
      email: 'a@b.com',
      password: 'password123',
      display_name: 'Fox',
    });
    expect(regRes).toEqual({
      ok: false,
      status: 409,
      networkError: false,
      error: 'Email already registered',
    });
  });

  it('normalizes { payouts } response and forwards auth/admin headers in apiAdminFetchPayouts', async () => {
    setAuthToken('mod-jwt');
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          payouts: [
            {
              id: 'pay-1',
              user_id: 'usr-1',
              amount_won: 15000,
              bank_name: '카카오뱅크',
              account_number: '3333-01-123456',
              account_holder: '홍길동',
              status: 'pending',
              failure_reason: '',
              created_at: '2026-12-10T00:00:00Z',
              updated_at: '2026-12-10T00:00:00Z',
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await apiAdminFetchPayouts('secret-admin-key');
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data).toHaveLength(1);
      expect(res.data[0].id).toBe('pay-1');
    }

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    expect(headers['x-admin-key']).toBe('secret-admin-key');
    expect(headers['Authorization']).toBe('Bearer mod-jwt');
  });

  it('skips /me/tracks when unauthenticated and sends forgot/reset password payloads', async () => {
    expect(await apiFetchMyTracks()).toBeNull();

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true, delivered: false, dev_code: '654321' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      );
    vi.stubGlobal('fetch', fetchMock);

    const forgot = await apiForgotPassword('user@musicfox.live');
    expect(forgot?.dev_code).toBe('654321');

    const reset = await apiResetPassword({
      email: 'user@musicfox.live',
      code: '654321',
      new_password: 'newpassword123',
    });
    expect(reset?.ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('returns 409 copyright rejection message from apiCreateTrackDetailed', async () => {
    setAuthToken('valid-jwt');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            error: '저작권 또는 운영정책 위반으로 차단된 음원 지문과 일치하여 업로드할 수 없습니다.',
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } }
        )
      )
    );

    const res = await apiCreateTrackDetailed({
      title: 'Blocked Track',
      artist: 'Fox',
      genre: '신스팝',
      moods: ['휴식'],
      audio_sha256: 'a'.repeat(64),
      rights_attested: true,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.status).toBe(409);
      expect(res.error).toContain('차단된 음원 지문');
    }
  });
});
