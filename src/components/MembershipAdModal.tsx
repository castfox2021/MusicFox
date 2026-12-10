import React, { useEffect, useRef, useState } from 'react';
import { X, Crown, Check, Sparkles, Coins, SkipForward, Tv, CreditCard, Camera, Trash2, AlertTriangle, MailCheck } from 'lucide-react';
import type { MembershipTier, UserAccount } from '../types/music';
import {
  apiDeleteAvatar,
  apiRequestEmailVerification,
  apiUploadAvatar,
  apiVerifyEmail,
  getAuthToken,
} from '../services/api';

interface MembershipModalProps {
  isOpen: boolean;
  user: UserAccount;
  onClose: () => void;
  onSelectTier: (tier: MembershipTier) => void;
  onAvatarUpdated?: (avatarUrl: string | null) => void;
  onEmailVerified?: () => void;
  onDeleteAccount?: () => void;
}

export const MembershipModal: React.FC<MembershipModalProps> = ({
  isOpen,
  user,
  onClose,
  onSelectTier,
  onAvatarUpdated,
  onEmailVerified,
  onDeleteAccount,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [verifyOpen, setVerifyOpen] = useState(false);
  const [verifyCode, setVerifyCode] = useState('');
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('PNG, JPG, WebP, GIF 이미지 파일만 업로드할 수 있습니다.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setAvatarError('이미지는 최대 5MB까지 업로드할 수 있습니다.');
      return;
    }

    setAvatarError(null);
    setUploadingAvatar(true);
    try {
      if (getAuthToken()) {
        const updated = await apiUploadAvatar(file);
        if (!updated) {
          setAvatarError('프로필 이미지 업로드에 실패했습니다.');
          return;
        }
        onAvatarUpdated?.(updated.avatar_url ?? null);
      } else {
        const localPreview = URL.createObjectURL(file);
        onAvatarUpdated?.(localPreview);
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setAvatarError(null);
    setUploadingAvatar(true);
    try {
      if (getAuthToken()) {
        const updated = await apiDeleteAvatar();
        if (!updated) {
          setAvatarError('프로필 이미지 초기화에 실패했습니다.');
          return;
        }
        onAvatarUpdated?.(updated.avatar_url ?? null);
      } else {
        onAvatarUpdated?.(null);
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="MusicFox 멤버십 및 광고 설정"
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-2xl bg-[#181818] rounded-2xl border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Crown className="w-5 h-5 text-[#ff4e45]" />
            <h3 className="text-lg font-bold text-white">MusicFox 멤버십 & 광고 설정</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/10 text-[#aaaaaa] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {user.loggedIn && (
          <div className="px-6 pt-5 pb-1">
            <div className="p-4 rounded-xl bg-white/[0.04] border border-white/10 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="relative w-14 h-14 rounded-full bg-gradient-to-br from-[#ff4e45] to-[#b91d73] text-base font-bold text-white flex items-center justify-center overflow-hidden ring-2 ring-white/20 hover:ring-white/50 transition-all cursor-pointer shrink-0 group"
                  title="프로필 이미지 변경"
                >
                  {user.avatarUrl ? (
                    <img
                      src={user.avatarUrl}
                      alt={user.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    user.name.slice(0, 2).toUpperCase()
                  )}
                  <span className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                    <Camera className="w-5 h-5 text-white" />
                  </span>
                </button>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="text-sm font-bold text-white">{user.name}</div>
                    {user.emailVerified ? (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1">
                        <MailCheck className="w-3 h-3" />
                        이메일 인증됨
                      </span>
                    ) : getAuthToken() ? (
                      <button
                        type="button"
                        disabled={verifyLoading}
                        onClick={async () => {
                          setVerifyLoading(true);
                          setVerifyMsg(null);
                          try {
                            const res = await apiRequestEmailVerification();
                            if (res?.already_verified) {
                              onEmailVerified?.();
                              return;
                            }
                            if (res?.ok) {
                              setVerifyOpen(true);
                              setVerifyMsg(
                                res.dev_code
                                  ? `인증 코드가 생성되었습니다 (개발 코드: ${res.dev_code})`
                                  : '이메일로 6자리 인증 코드를 발송했습니다.'
                              );
                            } else {
                              setVerifyMsg('인증 코드 발송에 실패했습니다.');
                            }
                          } finally {
                            setVerifyLoading(false);
                          }
                        }}
                        className="px-2 py-0.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-[10px] font-bold cursor-pointer"
                      >
                        이메일 미인증 · 인증하기
                      </button>
                    ) : null}
                    {user.trialEndsAt && new Date(user.trialEndsAt).getTime() > Date.now() && (
                      <span className="px-2 py-0.5 rounded-full bg-[#ff4e45]/20 text-[#ff6b63] text-[10px] font-bold">
                        Premium 무료 체험 중
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-[#aaaaaa] mt-0.5">
                    {uploadingAvatar
                      ? '이미지 업로드 중...'
                      : '프로필 이미지를 클릭해 변경할 수 있습니다 (최대 5MB)'}
                  </div>
                  {avatarError && (
                    <div className="text-xs text-[#ff6b63] mt-1">{avatarError}</div>
                  )}
                  {verifyMsg && (
                    <div className="text-xs text-emerald-300 mt-1">{verifyMsg}</div>
                  )}
                  {verifyOpen && !user.emailVerified && (
                    <div className="flex items-center gap-2 mt-2">
                      <input
                        type="text"
                        value={verifyCode}
                        onChange={(e) => setVerifyCode(e.target.value)}
                        placeholder="6자리 인증 코드"
                        className="w-32 px-2.5 py-1 rounded bg-black/50 border border-white/20 text-xs text-white"
                      />
                      <button
                        type="button"
                        disabled={!verifyCode.trim() || verifyLoading}
                        onClick={async () => {
                          setVerifyLoading(true);
                          try {
                            const res = await apiVerifyEmail(verifyCode.trim());
                            if (res?.ok) {
                              setVerifyOpen(false);
                              setVerifyCode('');
                              setVerifyMsg('이메일 인증이 완료되었습니다.');
                              onEmailVerified?.();
                            } else {
                              setVerifyMsg('인증 코드가 올바르지 않거나 만료되었습니다.');
                            }
                          } finally {
                            setVerifyLoading(false);
                          }
                        }}
                        className="px-3 py-1 rounded bg-emerald-500 text-black text-xs font-bold hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                      >
                        확인
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleAvatarFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-xs font-semibold text-white transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>이미지 변경</span>
                </button>
                {user.avatarUrl && (
                  <button
                    type="button"
                    disabled={uploadingAvatar}
                    onClick={handleRemoveAvatar}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-white/5 hover:bg-white/15 text-xs text-[#aaaaaa] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
                    title="기본 이미지로 초기화"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>초기화</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Free Logged-in Tier */}
          <div
            className={`p-5 rounded-xl border flex flex-col justify-between ${
              user.tier === 'free'
                ? 'border-white/50 bg-white/[0.08]'
                : 'border-white/10 bg-white/[0.03]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#fbbf24]">
                  광고 포함 무료 요금제
                </span>
                {user.tier === 'free' && (
                  <span className="px-2 py-0.5 rounded-full bg-white text-black text-[11px] font-bold">
                    현재 이용 중
                  </span>
                )}
              </div>
              <h4 className="text-xl font-bold text-white mt-2">일반 로그인 회원</h4>
              <p className="text-2xl font-black text-white mt-1">
                ₩0 <span className="text-xs font-normal text-[#aaaaaa]">/ 월</span>
              </p>

              <ul className="mt-4 space-y-2.5 text-xs text-[#cccccc]">
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#fbbf24] shrink-0" />
                  <span>
                    광고 시청/청취 시 <strong className="text-white">광고 수익 20%를 Fox Point(FP)</strong>로 공유
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#fbbf24] shrink-0" />
                  <span>
                    AI 음악 업로드 시 <strong className="text-white">광고 수익 60%</strong> 크리에이터 정산
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Tv className="w-4 h-4 text-[#aaaaaa] shrink-0" />
                  <span className="text-[#aaaaaa]">3곡마다 스킵 가능한 오디오/배너 광고 노출</span>
                </li>
              </ul>
            </div>

            <button
              type="button"
              onClick={() => {
                onSelectTier('free');
                onClose();
              }}
              className="mt-6 w-full py-2.5 rounded-full bg-white/15 hover:bg-white/25 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {user.tier === 'free' ? '현재 무료 회원 유지' : '무료 회원(광고+리워드)으로 전환'}
            </button>
          </div>

          {/* Premium Tier */}
          <div
            className={`p-5 rounded-xl border flex flex-col justify-between relative overflow-hidden ${
              user.tier === 'premium'
                ? 'border-[#ff4e45] bg-gradient-to-b from-[#ff4e45]/20 to-[#181818]'
                : 'border-white/15 bg-gradient-to-b from-[#ff4e45]/10 to-[#181818]'
            }`}
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[#ff6b63]">
                  AD-FREE EXPERIENCE
                </span>
                {user.tier === 'premium' && (
                  <span className="px-2 py-0.5 rounded-full bg-[#ff4e45] text-white text-[11px] font-bold">
                    구독 중
                  </span>
                )}
              </div>
              <h4 className="text-xl font-bold text-white mt-2">MusicFox Premium</h4>
              <p className="text-2xl font-black text-white mt-1">
                ₩9,900 <span className="text-xs font-normal text-[#aaaaaa]">/ 월</span>
              </p>

              <ul className="mt-4 space-y-2.5 text-xs text-[#e5e5e5]">
                <li className="flex items-start gap-2">
                  <Sparkles className="w-4 h-4 text-[#ff4e45] shrink-0" />
                  <span>
                    <strong className="text-white">모든 광고 완전 제거</strong> (끊김 없는 무제한 감상)
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#ff4e45] shrink-0" />
                  <span>
                    구독료의 <strong className="text-white">70%가 AI 음악 크리에이터 풀</strong>로 배분
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-4 h-4 text-[#ff4e45] shrink-0" />
                  <span>고음질 스트리밍 & AI 크리에이터 노출 부스트</span>
                </li>
              </ul>
            </div>

            <div className="mt-6 space-y-2">
              {user.tier === 'premium' ? (
                <div className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#ff4e45] to-[#b91d73] text-white text-sm font-bold text-center shadow-lg">
                  Premium 구독 이용 중
                </div>
              ) : (
                <>
                  <div className="rounded-xl bg-white/5 border border-white/10 p-3 space-y-2 text-xs text-[#dddddd]">
                    <div className="flex items-center gap-1.5 font-semibold text-white">
                      <CreditCard className="w-3.5 h-3.5 text-[#ff4e45]" />
                      <span>Google Play · Apple App Store 정기결제</span>
                    </div>
                    <p className="text-[11px] text-[#aaaaaa] leading-relaxed">
                      Premium 구독 결제는 공식 MusicFox Android(Google Play) 또는 iOS(Apple App Store) 앱에서 안전하게 진행됩니다.
                    </p>
                    <p className="text-[11px] text-emerald-300/90">
                      앱에서 구독 완료 시 동일 계정으로 웹에서도 즉시 Premium 혜택이 자동 적용됩니다.
                    </p>
                  </div>
                  <p className="text-[11px] text-[#aaaaaa] text-center">
                    스토어 영수증 검증이 완료된 회원에게만 Premium이 활성화됩니다.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="px-6 py-3.5 bg-black/40 border-t border-white/10 flex items-center justify-between text-xs text-[#aaaaaa]">
          <span>
            비로그인 상태에서는 청취 리워드(FP)가 적립되지 않습니다.
          </span>
          {user.loggedIn ? (
            <div className="flex items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  onSelectTier('guest');
                  onClose();
                }}
                className="text-[#aaaaaa] hover:text-white underline cursor-pointer"
              >
                로그아웃
              </button>
              {onDeleteAccount && (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(true)}
                  className="text-[#ff6b63] hover:underline cursor-pointer"
                >
                  계정 삭제(탈퇴)
                </button>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onSelectTier('free');
                onClose();
              }}
              className="text-[#3ea6ff] hover:underline font-medium cursor-pointer"
            >
              지금 로그인하고 리워드 받기
            </button>
          )}
        </div>
      </div>

      {confirmDeleteOpen && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#212121] rounded-2xl border border-white/15 shadow-2xl p-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-[#ff4e45]/15 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-[#ff4e45]" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white">정말 계정을 삭제하시겠습니까?</h4>
                <p className="text-xs text-[#cccccc] leading-relaxed mt-1.5">
                  계정을 삭제하면 보유 중인{' '}
                  <strong className="text-white">{user.foxPoints.toLocaleString()} FP</strong>와{' '}
                  크리에이터 수익{' '}
                  <strong className="text-white">₩{user.creatorEarningsWon.toLocaleString()}</strong>,
                  프로필 정보가 모두 영구 삭제되며 복구할 수 없습니다.
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmDeleteOpen(false);
                  onDeleteAccount?.();
                  onClose();
                }}
                className="px-4 py-2 rounded-full bg-[#ff4e45] hover:bg-[#ff3b30] text-xs font-bold text-white transition-colors cursor-pointer"
              >
                영구 삭제
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface GoogleAdSenseSlotProps {
  clientId: string;
  slotId: string;
}

const GoogleAdSenseSlot: React.FC<GoogleAdSenseSlotProps> = ({ clientId, slotId }) => {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!clientId || !slotId) return;
    const scriptId = 'musicfox-adsense-script';
    if (!document.getElementById(scriptId)) {
      const script = document.createElement('script');
      script.id = scriptId;
      script.async = true;
      script.crossOrigin = 'anonymous';
      script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(clientId)}`;
      document.head.appendChild(script);
    }
    if (!pushedRef.current) {
      pushedRef.current = true;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
      } catch {
        // AdSense script still loading or blocked by client extension
      }
    }
  }, [clientId, slotId]);

  return (
    <div className="min-w-[240px] max-w-[728px] w-full overflow-hidden rounded-lg bg-black/30">
      <ins
        className="adsbygoogle"
        style={{ display: 'block', minHeight: '60px' }}
        data-ad-client={clientId}
        data-ad-slot={slotId}
        data-ad-format="horizontal"
        data-full-width-responsive="true"
      />
    </div>
  );
};

interface AdBannerBarProps {
  visible: boolean;
  secondsLeft: number;
  loggedIn: boolean;
  adProvider?: 'adsense' | 'house';
  adsenseClientId?: string;
  adsenseSlotId?: string;
  rewardedFp?: number;
  onSkip: () => void;
  onUpgrade: () => void;
  onOpenLogin: () => void;
}

export const AdBannerBar: React.FC<AdBannerBarProps> = ({
  visible,
  secondsLeft,
  loggedIn,
  adProvider = 'house',
  adsenseClientId,
  adsenseSlotId,
  rewardedFp = 15,
  onSkip,
  onUpgrade,
  onOpenLogin,
}) => {
  if (!visible) return null;

  const resolvedClientId = (
    adsenseClientId ||
    import.meta.env.VITE_ADSENSE_CLIENT_ID ||
    ''
  ).trim();
  const resolvedSlotId = (
    adsenseSlotId ||
    import.meta.env.VITE_ADSENSE_SLOT_ID ||
    ''
  ).trim();
  const useAdSense =
    adProvider === 'adsense' && Boolean(resolvedClientId) && Boolean(resolvedSlotId);

  return (
    <div className="bg-gradient-to-r from-[#2c1b0e] via-[#1f1f1f] to-[#2c1118] border-t border-[#f7971e]/35 px-4 py-2.5 flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 z-50 shrink-0">
      {useAdSense ? (
        <div className="flex items-center gap-3 min-w-0 flex-1">
          <span className="px-2 py-0.5 rounded bg-[#fbbf24] text-black text-[11px] font-black shrink-0">
            AD
          </span>
          <GoogleAdSenseSlot clientId={resolvedClientId} slotId={resolvedSlotId} />
        </div>
      ) : (
        <div className="flex items-center gap-3 min-w-0">
          <span className="px-2 py-0.5 rounded bg-[#fbbf24] text-black text-[11px] font-black shrink-0">
            AD
          </span>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-semibold text-white truncate">
              AI 뮤직 페스티벌 2026 — 나만의 AI 트랙을 올리고 수익을 만들어보세요!
            </div>
            <div className="text-[11px] text-[#fbbf24] flex items-center gap-1 mt-0.5">
              <Coins className="w-3 h-3 shrink-0" />
              <span>
                {loggedIn
                  ? `광고 수익 중 20%(+${rewardedFp} FP)는 나에게, 60%는 AI 크리에이터에게 배분됩니다!`
                  : `비로그인 상태입니다. 지금 로그인하면 광고 리워드(+${rewardedFp} FP)를 바로 나눠받을 수 있어요!`}
              </span>
            </div>
          </div>
        </div>
      )}

      <div className="flex items-center gap-2 shrink-0">
        {!loggedIn && (
          <button
            type="button"
            onClick={onOpenLogin}
            className="px-3 py-1.5 rounded-full bg-[#fbbf24] text-black text-xs font-bold cursor-pointer"
          >
            로그인하고 +{rewardedFp} FP 받기
          </button>
        )}
        <button
          type="button"
          onClick={onUpgrade}
          className="hidden sm:inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs font-medium text-white cursor-pointer"
        >
          <Crown className="w-3.5 h-3.5 text-[#ff4e45]" />
          <span>광고 제거</span>
        </button>
        <button
          type="button"
          disabled={secondsLeft > 0}
          onClick={onSkip}
          className="px-3.5 py-1.5 rounded-full bg-white text-black text-xs font-bold flex items-center gap-1 disabled:opacity-50 cursor-pointer"
        >
          {secondsLeft > 0 ? (
            <span>{secondsLeft}초 후 건너뛰기</span>
          ) : (
            <>
              <span>광고 건너뛰기</span>
              <SkipForward className="w-3.5 h-3.5 fill-black" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
