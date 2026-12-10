import React, { useEffect, useState } from 'react';
import { Coins, Sparkles, Upload, Crown, TrendingUp, Play, Tv, Receipt, Trash2, Pencil } from 'lucide-react';
import type { MoodFilter, Track, UserAccount } from '../types/music';
import { Artwork } from './Artwork';
import { apiFetchPayouts, apiGetLedger, type ApiLedgerItem, type ApiPayoutRequest } from '../services/api';

interface CreatorStudioViewProps {
  user: UserAccount;
  tracks: Track[];
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onOpenUpload: () => void;
  onOpenMembership: () => void;
  onTriggerAdTest: () => void;
  onRedeemPoints: () => void;
  onWithdrawCreator: (bankInfo?: {
    bank_name: string;
    account_number: string;
    account_holder: string;
  }) => void;
  onAppealTrack?: (track: Track, note: string) => void;
  onDeleteTrack?: (track: Track) => void;
  onEditTrack?: (
    track: Track,
    updates: { title: string; genre: string; moods: MoodFilter[]; lyrics: string[]; aiPrompt?: string }
  ) => void;
}

export const CreatorStudioView: React.FC<CreatorStudioViewProps> = ({
  user,
  tracks,
  onPlayTrack,
  onOpenUpload,
  onOpenMembership,
  onTriggerAdTest,
  onRedeemPoints,
  onWithdrawCreator,
  onAppealTrack,
  onDeleteTrack,
  onEditTrack,
}) => {
  const [ledger, setLedger] = useState<ApiLedgerItem[]>([]);
  const [payouts, setPayouts] = useState<ApiPayoutRequest[]>([]);
  const [withdrawModalOpen, setWithdrawModalOpen] = useState(false);
  const [appealTarget, setAppealTarget] = useState<Track | null>(null);
  const [appealNote, setAppealNote] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Track | null>(null);
  const [editTarget, setEditTarget] = useState<Track | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editGenre, setEditGenre] = useState('');
  const [editMood, setEditMood] = useState<MoodFilter>('휴식');
  const [editPrompt, setEditPrompt] = useState('');
  const [editLyrics, setEditLyrics] = useState('');
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountHolder, setAccountHolder] = useState('');

  useEffect(() => {
    if (!withdrawModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setWithdrawModalOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [withdrawModalOpen]);

  useEffect(() => {
    if (!user.loggedIn) {
      setPayouts([]);
      return;
    }
    void apiFetchPayouts().then(setPayouts);
  }, [user.loggedIn, user.creatorEarningsWon]);

  useEffect(() => {
    if (!user.loggedIn) {
      setLedger([]);
      return;
    }
    void apiGetLedger().then((rows) => {
      if (rows && rows.length > 0) {
        setLedger(rows);
      } else {
        setLedger([]);
      }
    });
  }, [user.loggedIn, user.foxPoints, user.creatorEarningsWon]);

  const userUploadedTracks = tracks.filter((t) => t.uploadedByUser);
  const aiTracks = tracks.filter((t) => t.isAiGenerated);
  const displayTracks = userUploadedTracks.length > 0 ? userUploadedTracks : aiTracks.slice(0, 4);

  const totalCreatorWon =
    user.creatorEarningsWon +
    userUploadedTracks.reduce((acc, t) => acc + (t.earningsWon ?? 0), 0);

  return (
    <div className="px-6 md:px-10 py-6 space-y-8 pb-14 max-w-6xl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#fbbf24]">
            <Coins className="w-4 h-4" />
            <span>MUSICFOX CREATOR & REWARD STUDIO</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white mt-1">
            내 수익 & 청취 리워드
          </h1>
          <p className="text-xs sm:text-sm text-[#aaaaaa] mt-1">
            로그인한 청취자는 광고 수익의 20%를, AI 음악 업로더는 광고 60% + Premium 풀 70%를 배분받습니다.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenMembership}
            className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Crown className="w-4 h-4 text-[#ff4e45]" />
            <span>{user.tier === 'premium' ? 'Premium 이용 중' : 'Premium 업그레이드'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenUpload}
            className="px-4 py-2 rounded-full bg-[#ff4e45] hover:bg-[#ff3b30] text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>AI 음악 올리기</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Listener Reward Wallet */}
        <div className="p-5 rounded-2xl bg-gradient-to-br from-[#2a1f0d] to-[#161616] border border-[#f7971e]/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#fbbf24]">청취 리워드 지갑 (20% 공유)</span>
            <Coins className="w-4 h-4 text-[#fbbf24]" />
          </div>
          <div className="text-3xl font-black text-white mt-2 tabular-nums">
            {user.loggedIn ? `${user.foxPoints.toLocaleString()} FP` : '로그인 필요'}
          </div>
          <div className="text-xs text-[#aaaaaa] mt-1">
            광고 시청 기여 {user.adViewsCount}회 • 1회당 +15 FP (광고 수익 20% 쉐어)
          </div>
          <div className="mt-4 flex items-center gap-2">
            <button
              type="button"
              onClick={onRedeemPoints}
              disabled={!user.loggedIn || user.foxPoints < 100}
              className="px-3.5 py-1.5 rounded-full bg-[#fbbf24] text-black text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              포인트 정산 / 할인 적용
            </button>
            {user.tier !== 'premium' && (
              <button
                type="button"
                onClick={onTriggerAdTest}
                className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white flex items-center gap-1 cursor-pointer"
              >
                <Tv className="w-3.5 h-3.5 text-[#fbbf24]" />
                <span>보상형 광고 보고 +15 FP 받기</span>
              </button>
            )}
          </div>
        </div>

        {/* Card 2: Creator Revenue (Day-1 Instant Monetization) */}
        <div className="p-5 rounded-2xl bg-gradient-to-br from-[#2b121b] to-[#161616] border border-[#ff4e45]/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#ff6b63]">
              Day-1 즉시 수익화 (구독자 0명 가능)
            </span>
            <TrendingUp className="w-4 h-4 text-[#ff6b63]" />
          </div>
          <div className="text-3xl font-black text-white mt-2 tabular-nums">
            ₩{totalCreatorWon.toLocaleString()}
          </div>
          <div className="text-xs text-[#aaaaaa] mt-1">
            업로드 {userUploadedTracks.length}곡 • 첫 30초 완청부터 +₩12 & 광고 60% 즉시 적립
          </div>
          <div className="mt-3">
            <div className="flex justify-between text-[11px] text-[#aaaaaa] mb-1">
              <span>출금 최소 기준 (₩10,000)</span>
              <span>{Math.min(100, Math.round((user.creatorEarningsWon / 10000) * 100))}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#ff4e45] rounded-full transition-all"
                style={{ width: `${Math.min(100, (user.creatorEarningsWon / 10000) * 100)}%` }}
              />
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              disabled={!user.loggedIn || user.creatorEarningsWon < 10000}
              onClick={() => setWithdrawModalOpen(true)}
              className="px-3.5 py-1.5 rounded-full bg-[#ff4e45] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
            >
              {user.creatorEarningsWon >= 10000 ? '출금 신청하기' : '₩10,000부터 출금'}
            </button>
            <button
              type="button"
              onClick={onOpenUpload}
              className="px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs cursor-pointer"
            >
              곡 올리기
            </button>
          </div>
        </div>

        {/* Card 3: Revenue Share Formula */}
        <div className="p-5 rounded-2xl bg-[#161616] border border-white/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#3ea6ff]">수익 배분 구조</span>
              <Sparkles className="w-4 h-4 text-[#3ea6ff]" />
            </div>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between text-[#cccccc]">
                <span>일반 회원 광고 → 크리에이터</span>
                <span className="font-bold text-white">60%</span>
              </div>
              <div className="flex justify-between text-[#cccccc]">
                <span>일반 회원 광고 → 로그인 청취자</span>
                <span className="font-bold text-[#fbbf24]">20%</span>
              </div>
              <div className="flex justify-between text-[#cccccc]">
                <span>Premium 구독 풀 → 크리에이터</span>
                <span className="font-bold text-[#ff6b63]">70%</span>
              </div>
            </div>
          </div>
          <div className="text-[11px] text-[#aaaaaa] mt-3 pt-2 border-t border-white/10">
            올린 음악 수익은 청취 리워드보다 평균 3~5배 높은 비중으로 정산됩니다.
          </div>
        </div>
      </div>

      {/* Creator Track Earnings Table */}
      <section>
        <h2 className="text-lg font-bold text-white mb-3">
          {user.loggedIn && userUploadedTracks.length > 0
            ? '내가 업로드한 음악 수익 현황'
            : '데모 트랙 예시 안내 (실제 내 원장 아님)'}
        </h2>

        <div className="rounded-xl border border-white/10 bg-[#141414] overflow-hidden">
          <div className="divide-y divide-white/[0.06]">
            {displayTracks.map((track) => (
              <div
                key={track.id}
                className="flex items-center justify-between gap-4 p-3.5 hover:bg-white/[0.05] transition-colors"
              >
                <div className="flex items-center gap-3.5 min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, displayTracks)}
                    className="relative group shrink-0 cursor-pointer"
                  >
                    <Artwork
                      accentColor={track.accentColor}
                      secondaryColor={track.secondaryColor}
                      pattern={track.artPattern}
                      size="sm"
                    />
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded transition-opacity">
                      <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                    </div>
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white truncate">
                        {track.title}
                      </span>
                      {track.aiTool && (
                        <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] text-[#fbbf24]">
                          {track.aiTool}
                        </span>
                      )}
                      {track.uploadedByUser && track.moderationStatus === 'pending' && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-[10px] font-semibold text-amber-300">
                          검수 대기
                        </span>
                      )}
                      {track.uploadedByUser && track.moderationStatus === 'rejected' && (
                        <span
                          title={track.moderationNote || '관리자 검수에서 반려되었습니다.'}
                          className="px-2 py-0.5 rounded-full bg-red-500/20 text-[10px] font-semibold text-red-300"
                        >
                          반려됨
                        </span>
                      )}
                      {track.uploadedByUser && track.moderationStatus === 'approved' && (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-[10px] font-semibold text-emerald-300">
                          공개 승인
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#aaaaaa] truncate mt-0.5">
                      {track.artist} • {track.plays}
                      {track.uploadedByUser &&
                        track.moderationStatus === 'rejected' &&
                        track.moderationNote && (
                          <span className="text-red-300"> • 사유: {track.moderationNote}</span>
                        )}
                      {track.uploadedByUser &&
                        track.moderationStatus === 'rejected' &&
                        onAppealTrack && (
                          <button
                            type="button"
                            onClick={() => {
                              setAppealTarget(track);
                              setAppealNote('');
                            }}
                            className="ml-2 text-[#3ea6ff] hover:underline font-semibold cursor-pointer"
                          >
                            이의 제기
                          </button>
                        )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="text-right">
                    <div className="text-sm font-bold text-[#ff6b63] tabular-nums">
                      ₩{(track.earningsWon ?? 0).toLocaleString()}
                    </div>
                    <div className="text-[11px] text-[#aaaaaa] tabular-nums">
                      광고 {(track.adImpressions ?? 0).toLocaleString()}회 노출
                    </div>
                  </div>
                  {track.uploadedByUser && onEditTrack && (
                    <button
                      type="button"
                      title="곡 정보 수정"
                      aria-label={`${track.title} 수정`}
                      onClick={() => {
                        setEditTarget(track);
                        setEditTitle(track.title);
                        setEditGenre(track.genre);
                        setEditMood(track.moods[0] ?? '휴식');
                        setEditPrompt(track.aiPrompt ?? '');
                        setEditLyrics(track.lyrics.join('\n'));
                      }}
                      className="p-2 rounded-full text-[#aaaaaa] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}
                  {track.uploadedByUser && onDeleteTrack && (
                    <button
                      type="button"
                      title="곡 삭제"
                      aria-label={`${track.title} 삭제`}
                      onClick={() => setDeleteTarget(track)}
                      className="p-2 rounded-full text-[#aaaaaa] hover:text-red-400 hover:bg-red-500/15 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {payouts.length > 0 && (
        <section>
          <h2 className="text-lg font-bold text-white mb-3 flex items-center gap-2">
            <Coins className="w-4 h-4 text-[#ff6b63]" />
            <span>출금 신청 현황</span>
          </h2>
          <div className="rounded-xl border border-white/10 bg-[#141414] divide-y divide-white/[0.06]">
            {payouts.map((p) => {
              const statusLabel =
                p.status === 'paid'
                  ? '지급 완료'
                  : p.status === 'processing'
                    ? '송금 처리 중'
                    : p.status === 'failed'
                      ? '처리 실패'
                      : '검토 대기';
              const statusClass =
                p.status === 'paid'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : p.status === 'failed'
                    ? 'bg-red-500/15 text-red-300 border-red-500/30'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/30';
              return (
                <div key={p.id} className="flex items-center justify-between px-4 py-3 text-xs sm:text-sm">
                  <div>
                    <div className="text-white font-medium">
                      크리에이터 정산 출금 · ₩{p.amount_won.toLocaleString()}
                      {p.bank_name ? ` (${p.bank_name} ${p.account_number})` : ''}
                    </div>
                    <div className="text-[11px] text-[#aaaaaa] mt-0.5">{p.created_at}</div>
                  </div>
                  <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusClass}`}>
                    {statusLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Reward & Revenue Ledger */}
      <section>
        <h2 className="text-lg font-bold text-white mb-3 flex items-center gap-2">
          <Receipt className="w-4 h-4 text-[#fbbf24]" />
          <span>수익 · 리워드 원장 내역</span>
        </h2>
        {!user.loggedIn ? (
          <div className="rounded-xl border border-white/10 bg-[#141414] p-5 text-sm text-[#aaaaaa] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span>게스트 모드에서는 개인 원장이 비어 있습니다. 로그인 후 본인 계정의 적립·정산 내역만 표시됩니다.</span>
            <button
              type="button"
              onClick={onOpenMembership}
              className="px-4 py-2 rounded-full bg-white text-black text-xs font-bold shrink-0 cursor-pointer"
            >
              로그인 / 가입하기
            </button>
          </div>
        ) : ledger.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-[#141414] p-5 text-sm text-[#aaaaaa]">
            아직 기록된 수익·리워드 원장 내역이 없습니다.
          </div>
        ) : (
        <div className="rounded-xl border border-white/10 bg-[#141414] divide-y divide-white/[0.06]">
          {ledger.map((item) => {
            const isFp = item.kind === 'listener_ad_reward' || item.kind === 'redeem';
            const positive = item.amount_fp_or_won >= 0;
            return (
              <div key={item.id} className="flex items-center justify-between px-4 py-3 text-xs sm:text-sm">
                <div>
                  <div className="text-white font-medium">{item.description}</div>
                  <div className="text-[11px] text-[#aaaaaa] mt-0.5">{item.created_at}</div>
                </div>
                <span
                  className={`font-bold tabular-nums ${
                    positive ? 'text-[#fbbf24]' : 'text-[#aaaaaa]'
                  }`}
                >
                  {positive ? '+' : ''}
                  {isFp
                    ? `${item.amount_fp_or_won.toLocaleString()} FP`
                    : `₩${item.amount_fp_or_won.toLocaleString()}`}
                </span>
              </div>
            );
          })}
        </div>
        )}
      </section>
      {withdrawModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="크리에이터 수익 출금 신청"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#1a1a1a] border border-white/15 p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">크리에이터 수익 출금 신청</h3>
            <p className="text-xs text-[#aaaaaa]">
              정산 가능 금액: <span className="text-white font-bold">₩{user.creatorEarningsWon.toLocaleString()}</span>
            </p>
            <div className="space-y-2.5">
              <input
                type="text"
                placeholder="은행명 (예: 카카오뱅크, 국민은행)"
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-black/50 border border-white/15 text-sm text-white placeholder-[#777777]"
              />
              <input
                type="text"
                inputMode="numeric"
                placeholder="계좌번호 (- 없이 또는 포함 입력)"
                value={accountNumber}
                onChange={(e) => setAccountNumber(e.target.value.replace(/[^0-9-]/g, ''))}
                className="w-full px-3.5 py-2.5 rounded-lg bg-black/50 border border-white/15 text-sm text-white placeholder-[#777777]"
              />
              <input
                type="text"
                placeholder="예금주 성명"
                value={accountHolder}
                onChange={(e) => setAccountHolder(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-black/50 border border-white/15 text-sm text-white placeholder-[#777777]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setWithdrawModalOpen(false)}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={
                  !bankName.trim() ||
                  accountNumber.replace(/-/g, '').length < 6 ||
                  !accountHolder.trim()
                }
                onClick={() => {
                  onWithdrawCreator({
                    bank_name: bankName.trim(),
                    account_number: accountNumber.trim(),
                    account_holder: accountHolder.trim(),
                  });
                  setWithdrawModalOpen(false);
                }}
                className="px-4 py-2 rounded-full bg-[#ff4e45] hover:opacity-90 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
              >
                출금 신청 접수
              </button>
            </div>
          </div>
        </div>
      )}
      {appealTarget && onAppealTrack && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="저작권 · 검수 이의 제기"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#1a1a1a] border border-white/15 p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">반론 통지 / 재검수 요청</h3>
            <p className="text-xs text-[#aaaaaa]">
              대상 트랙: <span className="text-white font-semibold">{appealTarget.title}</span>
            </p>
            <textarea
              rows={3}
              maxLength={450}
              value={appealNote}
              onChange={(e) => setAppealNote(e.target.value)}
              placeholder="정당한 라이선스 보유 또는 오탐지 사유를 구체적으로 입력해 주세요."
              className="w-full px-3.5 py-2.5 rounded-lg bg-black/50 border border-white/15 text-xs text-white placeholder-[#777777]"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAppealTarget(null)}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={!appealNote.trim()}
                onClick={() => {
                  onAppealTrack(appealTarget, appealNote.trim());
                  setAppealTarget(null);
                  setAppealNote('');
                }}
                className="px-4 py-2 rounded-full bg-[#ff4e45] hover:opacity-90 text-xs font-bold text-white disabled:opacity-40 cursor-pointer"
              >
                재검수 요청 접수
              </button>
            </div>
          </div>
        </div>
      )}
      {deleteTarget && onDeleteTrack && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="트랙 삭제 확인"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#1a1a1a] border border-white/15 p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">업로드한 곡 삭제</h3>
            <p className="text-xs text-[#cccccc] leading-relaxed">
              <span className="text-white font-semibold">&ldquo;{deleteTarget.title}&rdquo;</span>을(를) 영구적으로 삭제하시겠습니까? 삭제 후에는 복구할 수 없습니다.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteTrack(deleteTarget);
                  setDeleteTarget(null);
                }}
                className="px-4 py-2 rounded-full bg-red-500 hover:bg-red-600 text-xs font-bold text-white cursor-pointer"
              >
                삭제하기
              </button>
            </div>
          </div>
        </div>
      )}
      {editTarget && onEditTrack && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="트랙 정보 수정"
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#1a1a1a] border border-white/15 p-6 space-y-3.5">
            <h3 className="text-lg font-bold text-white">곡 정보 수정</h3>
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1">곡 제목</label>
              <input
                type="text"
                maxLength={120}
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs text-[#aaaaaa] mb-1">장르</label>
                <input
                  type="text"
                  maxLength={60}
                  value={editGenre}
                  onChange={(e) => setEditGenre(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-[#aaaaaa] mb-1">분위기</label>
                <select
                  value={editMood}
                  onChange={(e) => setEditMood(e.target.value as MoodFilter)}
                  className="w-full px-3 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
                >
                  {(['휴식', '집중', '에너지', '운동', '출퇴근길', '새벽', '파티'] as const).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1">프롬프트 / 설명</label>
              <input
                type="text"
                maxLength={450}
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-[#aaaaaa] mb-1">가사 (줄바꿈 구분)</label>
              <textarea
                rows={3}
                value={editLyrics}
                onChange={(e) => setEditLyrics(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg bg-black/50 border border-white/15 text-xs text-white"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs text-white cursor-pointer"
              >
                취소
              </button>
              <button
                type="button"
                disabled={!editTitle.trim()}
                onClick={() => {
                  onEditTrack(editTarget, {
                    title: editTitle.trim(),
                    genre: editGenre.trim() || editTarget.genre,
                    moods: [editMood],
                    lyrics: editLyrics
                      .split('\n')
                      .map((l) => l.trimEnd())
                      .filter((l, i, arr) => l.length > 0 || i < arr.length - 1),
                    aiPrompt: editPrompt.trim() || undefined,
                  });
                  setEditTarget(null);
                }}
                className="px-4 py-2 rounded-full bg-white text-black text-xs font-bold hover:bg-white/90 disabled:opacity-40 cursor-pointer"
              >
                저장하기
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
