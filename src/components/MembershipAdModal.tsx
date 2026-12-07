import React from 'react';
import { X, Crown, Check, Sparkles, Coins, SkipForward, Tv, CreditCard } from 'lucide-react';
import type { MembershipTier, UserAccount } from '../types/music';
import { apiCreateCheckout } from '../services/api';

interface MembershipModalProps {
  isOpen: boolean;
  user: UserAccount;
  onClose: () => void;
  onSelectTier: (tier: MembershipTier) => void;
  onDeleteAccount?: () => void;
}

export const MembershipModal: React.FC<MembershipModalProps> = ({
  isOpen,
  user,
  onClose,
  onSelectTier,
  onDeleteAccount,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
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
              <button
                type="button"
                onClick={() => {
                  onSelectTier('premium');
                  onClose();
                }}
                className="w-full py-2.5 rounded-full bg-gradient-to-r from-[#ff4e45] to-[#b91d73] hover:opacity-95 text-white text-sm font-bold transition-opacity cursor-pointer shadow-lg"
              >
                {user.tier === 'premium' ? 'Premium 이용 중' : 'MusicFox Premium 시작하기'}
              </button>
              {user.tier !== 'premium' && (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void apiCreateCheckout('toss');
                      onSelectTier('premium');
                      onClose();
                    }}
                    className="py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CreditCard className="w-3 h-3" />
                    <span>토스페이먼츠</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void apiCreateCheckout('stripe');
                      onSelectTier('premium');
                      onClose();
                    }}
                    className="py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-[11px] font-medium text-white flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <CreditCard className="w-3 h-3" />
                    <span>Stripe 카드</span>
                  </button>
                </div>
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
                  onClick={() => {
                    onDeleteAccount();
                    onClose();
                  }}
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
    </div>
  );
};

interface AdBannerBarProps {
  visible: boolean;
  secondsLeft: number;
  loggedIn: boolean;
  onSkip: () => void;
  onUpgrade: () => void;
  onOpenLogin: () => void;
}

export const AdBannerBar: React.FC<AdBannerBarProps> = ({
  visible,
  secondsLeft,
  loggedIn,
  onSkip,
  onUpgrade,
  onOpenLogin,
}) => {
  if (!visible) return null;

  return (
    <div className="bg-gradient-to-r from-[#2c1b0e] via-[#1f1f1f] to-[#2c1118] border-t border-[#f7971e]/35 px-4 py-2.5 flex items-center justify-between gap-4 z-50 shrink-0">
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
                ? '광고 수익 ₩75 중 20%(+15 FP)는 나에게, 60%(₩45)는 AI 크리에이터에게 배분됩니다!'
                : '비로그인 상태입니다. 지금 로그인하면 광고 수익의 20%(+15 FP)를 바로 나눠받을 수 있어요!'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {!loggedIn && (
          <button
            type="button"
            onClick={onOpenLogin}
            className="px-3 py-1.5 rounded-full bg-[#fbbf24] text-black text-xs font-bold cursor-pointer"
          >
            로그인하고 +15 FP 받기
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
