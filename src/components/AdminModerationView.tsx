import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Flag,
  Lock,
  Music,
  Pause,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  apiAdminFetchPayouts,
  apiAdminFetchReports,
  apiAdminFetchTracks,
  apiAdminFetchUsers,
  apiAdminModerateTrack,
  apiAdminResolveReport,
  apiAdminSetUserRole,
  apiAdminUpdatePayout,
  apiGetPlaybackUrls,
  type ApiAdminPayout,
  type ApiAdminReport,
  type ApiAdminTrack,
  type ApiAdminUser,
} from '../services/api';
import { Artwork } from './Artwork';

const SESSION_ADMIN_KEY = 'musicfox_admin_key';

interface AdminModerationViewProps {
  userRole?: 'user' | 'moderator' | 'admin';
  onBack: () => void;
  onNotify: (msg: string) => void;
}

export const AdminModerationView: React.FC<AdminModerationViewProps> = ({
  userRole,
  onBack,
  onNotify,
}) => {
  const hasRoleAccess = userRole === 'moderator' || userRole === 'admin';
  const canViewPayouts = userRole === 'admin' || !hasRoleAccess;
  const [adminKey, setAdminKey] = useState<string>(() => {
    try {
      return sessionStorage.getItem(SESSION_ADMIN_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [keyInput, setKeyInput] = useState('');
  const [unlocked, setUnlocked] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'tracks' | 'reports' | 'payouts' | 'users'>('tracks');

  const [trackStatusFilter, setTrackStatusFilter] = useState<
    'pending' | 'approved' | 'rejected' | 'all'
  >('pending');
  const [reportStatusFilter, setReportStatusFilter] = useState<
    'open' | 'reviewed' | 'dismissed' | 'all'
  >('open');
  const [userSearch, setUserSearch] = useState('');

  const [tracks, setTracks] = useState<ApiAdminTrack[]>([]);
  const [reports, setReports] = useState<ApiAdminReport[]>([]);
  const [payouts, setPayouts] = useState<ApiAdminPayout[]>([]);
  const [users, setUsers] = useState<ApiAdminUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [noteById, setNoteById] = useState<Record<string, string>>({});
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);

  const stopPreview = useCallback(() => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.removeAttribute('src');
      previewAudioRef.current.load();
      previewAudioRef.current = null;
    }
    setPreviewTrackId(null);
  }, []);

  useEffect(() => {
    return () => stopPreview();
  }, [stopPreview]);

  const handleTogglePreview = async (track: ApiAdminTrack) => {
    if (previewTrackId === track.id) {
      stopPreview();
      return;
    }
    stopPreview();
    let mediaUrl = track.audio_url ?? null;
    if (!mediaUrl && (track.audio_key || track.video_key)) {
      const urls = await apiGetPlaybackUrls(track.id, adminKey || undefined);
      mediaUrl = urls?.audioUrl ?? urls?.videoUrl ?? null;
    }
    if (!mediaUrl) {
      onNotify('이 트랙에는 재생 가능한 오디오/비디오 파일이 없습니다.');
      return;
    }
    const audio = new Audio(mediaUrl);
    audio.onended = () => setPreviewTrackId(null);
    audio.onerror = () => {
      setPreviewTrackId(null);
      onNotify('미리듣기 재생에 실패했습니다.');
    };
    previewAudioRef.current = audio;
    setPreviewTrackId(track.id);
    void audio.play().catch(() => {
      setPreviewTrackId(null);
      onNotify('브라우저에서 미리듣기 재생을 차단했습니다.');
    });
  };

  const loadTab = useCallback(
    async (keyToUse: string, tab: 'tracks' | 'reports' | 'payouts' | 'users') => {
      if (!keyToUse && !hasRoleAccess) return;
      setLoading(true);
      setAuthError(null);
      try {
        if (tab === 'tracks') {
          const res = await apiAdminFetchTracks(keyToUse, trackStatusFilter);
          if (!res.ok) {
            if (res.status === 403 || res.status === 503) {
              setUnlocked(false);
              setAuthError('관리자/검수자 권한이 없거나 서버에 ADMIN_KEY가 설정되지 않았습니다.');
            } else {
              onNotify(`트랙 목록 조회 실패: ${res.error}`);
            }
            return;
          }
          setUnlocked(true);
          setTracks(res.data);
        } else if (tab === 'reports') {
          const res = await apiAdminFetchReports(keyToUse, reportStatusFilter);
          if (!res.ok) {
            onNotify(`신고 목록 조회 실패: ${res.error}`);
            return;
          }
          setUnlocked(true);
          setReports(res.data);
        } else if (tab === 'payouts') {
          const res = await apiAdminFetchPayouts(keyToUse);
          if (!res.ok) {
            onNotify(`정산 요청 조회 실패: ${res.error}`);
            return;
          }
          setUnlocked(true);
          setPayouts(res.data);
        } else {
          const res = await apiAdminFetchUsers(keyToUse, userSearch);
          if (!res.ok) {
            onNotify(`사용자 목록 조회 실패: ${res.error}`);
            return;
          }
          setUnlocked(true);
          setUsers(res.data);
        }
      } finally {
        setLoading(false);
      }
    },
    [trackStatusFilter, reportStatusFilter, userSearch, hasRoleAccess, onNotify]
  );

  useEffect(() => {
    if (adminKey || hasRoleAccess) {
      void loadTab(adminKey, subTab);
    }
  }, [adminKey, hasRoleAccess, subTab, loadTab]);

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyInput.trim();
    if (!trimmed) return;
    try {
      sessionStorage.setItem(SESSION_ADMIN_KEY, trimmed);
    } catch {
      // ignore storage error
    }
    setAdminKey(trimmed);
    setKeyInput('');
  };

  const handleLock = () => {
    try {
      sessionStorage.removeItem(SESSION_ADMIN_KEY);
    } catch {
      // ignore
    }
    setAdminKey('');
    setUnlocked(false);
    setTracks([]);
    setReports([]);
    setPayouts([]);
    setUsers([]);
  };

  const handleSetUserRole = async (
    userId: string,
    role: 'user' | 'moderator' | 'admin'
  ) => {
    const res = await apiAdminSetUserRole(adminKey, userId, role);
    if (!res.ok) {
      onNotify(`권한 변경 실패: ${res.error}`);
      return;
    }
    onNotify(`사용자 권한을 "${role}"로 변경했습니다.`);
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, role } : u)));
  };

  const handleModerateTrack = async (
    trackId: string,
    status: 'approved' | 'rejected' | 'pending',
    copyrightBlocked = false
  ) => {
    const note = noteById[trackId]?.trim() || undefined;
    const res = await apiAdminModerateTrack(adminKey, trackId, status, note, copyrightBlocked);
    if (!res.ok) {
      onNotify(`검수 처리 실패: ${res.error}`);
      return;
    }
    onNotify(
      status === 'approved'
        ? '트랙이 공개 승인되었습니다.'
        : copyrightBlocked
          ? '트랙이 저작권 차단(지문 블랙리스트 포함) 처리되었습니다.'
          : status === 'rejected'
            ? '트랙이 반려(비공개) 처리되었습니다.'
            : '트랙이 대기 상태로 변경되었습니다.'
    );
    void loadTab(adminKey, 'tracks');
  };

  const handleResolveReport = async (
    reportId: string,
    status: 'reviewed' | 'dismissed',
    rejectTrack = false
  ) => {
    const resolution_note = noteById[reportId]?.trim() || undefined;
    const res = await apiAdminResolveReport(adminKey, reportId, {
      status,
      resolution_note,
      reject_track: rejectTrack,
    });
    if (!res.ok) {
      onNotify(`신고 처리 실패: ${res.error}`);
      return;
    }
    onNotify(
      rejectTrack
        ? '신고된 트랙을 비공개 전환하고 신고를 처리했습니다.'
        : status === 'reviewed'
          ? '신고를 처리 완료했습니다.'
          : '신고를 기각했습니다.'
    );
    void loadTab(adminKey, 'reports');
  };

  const handleUpdatePayout = async (
    payoutId: string,
    status: 'processing' | 'paid' | 'failed'
  ) => {
    const reason = noteById[payoutId]?.trim() || undefined;
    const res = await apiAdminUpdatePayout(adminKey, payoutId, status, reason);
    if (!res.ok) {
      onNotify(`정산 상태 변경 실패: ${res.error}`);
      return;
    }
    onNotify(`정산 상태가 "${status}"로 변경되었습니다.`);
    void loadTab(adminKey, 'payouts');
  };

  return (
    <div className="px-6 md:px-10 py-6 space-y-6 pb-16 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white cursor-pointer"
            aria-label="뒤로 가기"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fbbf24]">
              <ShieldCheck className="w-4 h-4" />
              <span>MUSICFOX MODERATION CONSOLE</span>
            </div>
            <h1 className="text-2xl font-black text-white">관리자 검수 · 신고 · 정산</h1>
          </div>
        </div>

        {unlocked && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadTab(adminKey, subTab)}
              className="px-3.5 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>새로고침</span>
            </button>
            <button
              type="button"
              onClick={handleLock}
              className="px-3.5 py-2 rounded-full bg-red-500/20 hover:bg-red-500/30 text-xs font-semibold text-red-300 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>잠금</span>
            </button>
          </div>
        )}
      </div>

      {!unlocked ? (
        <form
          onSubmit={handleUnlock}
          className="max-w-md rounded-2xl bg-[#141414] border border-white/10 p-6 space-y-4"
        >
          <div className="flex items-center gap-2 text-white font-bold">
            <Lock className="w-4 h-4 text-[#ff4e45]" />
            <span>관리자 키 인증</span>
          </div>
          <p className="text-xs text-[#aaaaaa] leading-relaxed">
            서버의 <code className="text-white/80">ADMIN_KEY</code>를 입력해 검수 콘솔을 엽니다.
            키는 현재 브라우저 탭 세션에만 임시 보관됩니다.
          </p>
          {authError && (
            <div className="rounded-lg bg-red-500/15 border border-red-500/30 px-3 py-2 text-xs text-red-300">
              {authError}
            </div>
          )}
          <input
            type="password"
            value={keyInput}
            onChange={(e) => setKeyInput(e.target.value)}
            placeholder="x-admin-key 입력"
            className="w-full px-3.5 py-2.5 rounded-lg bg-black/50 border border-white/15 text-sm text-white placeholder-[#777777]"
            required
          />
          <button
            type="submit"
            disabled={!keyInput.trim() || loading}
            className="w-full py-2.5 rounded-full bg-white text-black text-sm font-bold hover:bg-white/90 disabled:opacity-40 cursor-pointer"
          >
            {loading ? '확인 중...' : '검수 콘솔 열기'}
          </button>
        </form>
      ) : (
        <>
          <div className="flex flex-wrap gap-2 border-b border-white/10 pb-3">
            {(
              [
                { id: 'tracks', label: '트랙 검수', icon: Music, visible: true },
                { id: 'reports', label: '신고 관리', icon: Flag, visible: true },
                {
                  id: 'payouts',
                  label: '정산 요청',
                  icon: Coins,
                  visible: canViewPayouts || Boolean(adminKey),
                },
                {
                  id: 'users',
                  label: '사용자 · 권한',
                  icon: Users,
                  visible: canViewPayouts || Boolean(adminKey),
                },
              ] as const
            )
              .filter((item) => item.visible)
              .map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSubTab(id)}
                className={`px-4 py-2 rounded-full text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  subTab === id
                    ? 'bg-white text-black'
                    : 'bg-white/10 text-[#cccccc] hover:bg-white/15'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {subTab === 'tracks' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'pending', label: '검수 대기' },
                    { id: 'approved', label: '승인됨' },
                    { id: 'rejected', label: '반려됨' },
                    { id: 'all', label: '전체' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setTrackStatusFilter(f.id)}
                    className={`px-3 py-1.5 rounded-full text-xs cursor-pointer ${
                      trackStatusFilter === f.id
                        ? 'bg-[#ff4e45] text-white font-semibold'
                        : 'bg-white/5 text-[#aaaaaa] hover:bg-white/10'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {tracks.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#141414] p-6 text-sm text-[#aaaaaa]">
                  해당 상태의 트랙이 없습니다.
                </div>
              ) : (
                <div className="space-y-3">
                  {tracks.map((t) => (
                    <div
                      key={t.id}
                      className="rounded-xl border border-white/10 bg-[#141414] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <Artwork
                          accentColor={t.accent_color || '#ff4e45'}
                          secondaryColor={t.secondary_color || '#2b1055'}
                          imageUrl={t.thumbnail_url}
                          title={t.title}
                          size="sm"
                        />
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-white text-sm">{t.title}</span>
                            <span className="text-xs text-[#aaaaaa]">{t.artist}</span>
                            <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-white/80">
                              {t.genre}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-[#fbbf24]">
                              {t.moderation_status ?? 'approved'}
                            </span>
                            {t.copyright_status === 'review_required' && (
                              <span
                                title={t.copyright_note || '동일 음원 해시 중복 감지'}
                                className="px-2 py-0.5 rounded-full bg-red-500/20 text-[10px] font-semibold text-red-300"
                              >
                                저작권 확인 필요
                              </span>
                            )}
                          </div>
                          {t.copyright_status === 'review_required' && t.copyright_note && (
                            <div className="text-[11px] text-red-300">{t.copyright_note}</div>
                          )}
                          <div className="text-xs text-[#aaaaaa]">
                            업로더: {t.creator_display_name || '알 수 없음'} (
                            {t.creator_email || '이메일 없음'})
                          </div>
                          {t.ai_prompt && (
                            <div className="text-xs text-[#888888] line-clamp-2">
                              프롬프트/설명: {t.ai_prompt}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                        <input
                          type="text"
                          value={noteById[t.id] ?? ''}
                          onChange={(e) =>
                            setNoteById((prev) => ({ ...prev, [t.id]: e.target.value }))
                          }
                          placeholder="검수 메모/반려 사유 (선택)"
                          className="px-3 py-1.5 rounded-lg bg-black/50 border border-white/15 text-xs text-white placeholder-[#666666]"
                        />
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => void handleTogglePreview(t)}
                            className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {previewTrackId === t.id ? (
                              <>
                                <Pause className="w-3.5 h-3.5" />
                                <span>정지</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5" />
                                <span>미리듣기</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleModerateTrack(t.id, 'approved')}
                            className="px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>승인</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleModerateTrack(t.id, 'rejected')}
                            className="px-3 py-1.5 rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>반려</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleModerateTrack(t.id, 'rejected', true)}
                            className="px-3 py-1.5 rounded-full bg-red-900/40 hover:bg-red-900/60 border border-red-500/40 text-red-200 text-xs font-semibold cursor-pointer"
                            title="반려 및 동일 음원 해시 재업로드 차단"
                          >
                            저작권 차단
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {subTab === 'reports' && (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    { id: 'open', label: '미처리' },
                    { id: 'reviewed', label: '처리 완료' },
                    { id: 'dismissed', label: '기각됨' },
                    { id: 'all', label: '전체' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReportStatusFilter(f.id)}
                    className={`px-3 py-1.5 rounded-full text-xs cursor-pointer ${
                      reportStatusFilter === f.id
                        ? 'bg-[#ff4e45] text-white font-semibold'
                        : 'bg-white/5 text-[#aaaaaa] hover:bg-white/10'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              {reports.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#141414] p-6 text-sm text-[#aaaaaa]">
                  해당 상태의 신고 내역이 없습니다.
                </div>
              ) : (
                <div className="space-y-3">
                  {reports.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-xl border border-white/10 bg-[#141414] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="px-2 py-0.5 rounded-full bg-white/10 text-white font-semibold">
                            {r.target_type}
                          </span>
                          <span className="text-[#aaaaaa]">대상 ID: {r.target_id}</span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300">
                            {r.status}
                          </span>
                        </div>
                        <div className="text-sm text-white font-medium">{r.reason}</div>
                        <div className="text-[#888888]">
                          신고자: {r.reporter_email || '게스트/알 수 없음'} • {r.created_at}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <input
                          type="text"
                          value={noteById[r.id] ?? ''}
                          onChange={(e) =>
                            setNoteById((prev) => ({ ...prev, [r.id]: e.target.value }))
                          }
                          placeholder="처리 메모 (선택)"
                          className="px-3 py-1.5 rounded-lg bg-black/50 border border-white/15 text-xs text-white placeholder-[#666666]"
                        />
                        {r.target_type === 'track' && (
                          <button
                            type="button"
                            onClick={() => void handleResolveReport(r.id, 'reviewed', true)}
                            className="px-3 py-1.5 rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-semibold cursor-pointer"
                          >
                            트랙 비공개 + 처리
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleResolveReport(r.id, 'reviewed', false)}
                          className="px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
                        >
                          처리 완료
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleResolveReport(r.id, 'dismissed', false)}
                          className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[#cccccc] text-xs cursor-pointer"
                        >
                          기각
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {subTab === 'payouts' && (
            <div className="space-y-3">
              {payouts.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#141414] p-6 text-sm text-[#aaaaaa]">
                  접수된 출금 정산 요청이 없습니다.
                </div>
              ) : (
                payouts.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border border-white/10 bg-[#141414] p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 text-xs">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-white">
                          ₩{p.amount_won.toLocaleString()}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-white/10 text-[#fbbf24]">
                          {p.status}
                        </span>
                      </div>
                      <div className="text-[#cccccc]">
                        {p.display_name || '크리에이터'} ({p.email || '이메일 없음'}) •{' '}
                        {p.bank_name} {p.account_number} ({p.account_holder})
                      </div>
                    </div>

                    {p.status !== 'paid' && p.status !== 'failed' && (
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <input
                          type="text"
                          value={noteById[p.id] ?? ''}
                          onChange={(e) =>
                            setNoteById((prev) => ({ ...prev, [p.id]: e.target.value }))
                          }
                          placeholder="실패 사유 (실패 시)"
                          className="px-3 py-1.5 rounded-lg bg-black/50 border border-white/15 text-xs text-white placeholder-[#666666]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleUpdatePayout(p.id, 'processing')}
                          className="px-3 py-1.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-semibold cursor-pointer"
                        >
                          처리 중
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdatePayout(p.id, 'paid')}
                          className="px-3 py-1.5 rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-semibold cursor-pointer"
                        >
                          지급 완료
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleUpdatePayout(p.id, 'failed')}
                          className="px-3 py-1.5 rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-300 text-xs font-semibold cursor-pointer"
                        >
                          실패/환불
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
          {subTab === 'users' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void loadTab(adminKey, 'users');
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <div className="relative flex-1 min-w-[220px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-[#888888] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="이메일 또는 닉네임 검색"
                    className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-black/50 border border-white/15 text-xs text-white placeholder-[#666666]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-semibold hover:bg-white/90 cursor-pointer"
                >
                  검색
                </button>
              </form>

              {users.length === 0 ? (
                <div className="rounded-xl border border-white/10 bg-[#141414] p-6 text-sm text-[#aaaaaa]">
                  조건에 맞는 사용자가 없습니다.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {users.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-xl border border-white/10 bg-[#141414] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1 text-xs min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white truncate">
                            {u.display_name}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-white/10 text-[#cccccc]">
                            {u.role}
                          </span>
                          {u.email_verified && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-300">
                              이메일 인증됨
                            </span>
                          )}
                        </div>
                        <div className="text-[#aaaaaa] truncate">{u.email}</div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {(['user', 'moderator', 'admin'] as const).map((roleOption) => (
                          <button
                            key={roleOption}
                            type="button"
                            disabled={u.role === roleOption}
                            onClick={() => void handleSetUserRole(u.id, roleOption)}
                            className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                              u.role === roleOption
                                ? 'bg-white text-black cursor-default'
                                : 'bg-white/10 hover:bg-white/20 text-[#cccccc] cursor-pointer'
                            }`}
                          >
                            {roleOption}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
