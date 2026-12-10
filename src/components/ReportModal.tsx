import React, { useEffect, useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { Track } from '../types/music';

interface ReportModalProps {
  track: Track | null;
  onClose: () => void;
  onSubmit: (track: Track, reason: string) => void;
}

const REPORT_REASONS = [
  '저작권 침해 / 무단 도용 의심',
  '욕설 · 혐오 · 부적절한 콘텐츠',
  '스팸 · 허위 AI 표기 · 사기',
  '기타 사유 (직접 입력)',
] as const;

export const ReportModal: React.FC<ReportModalProps> = ({
  track,
  onClose,
  onSubmit,
}) => {
  const [selectedReason, setSelectedReason] = useState<string>(REPORT_REASONS[0]);
  const [customReason, setCustomReason] = useState('');

  useEffect(() => {
    if (!track) return;
    setSelectedReason(REPORT_REASONS[0]);
    setCustomReason('');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [track, onClose]);

  if (!track) return null;

  const isCustom = selectedReason === REPORT_REASONS[3];
  const finalReason = isCustom
    ? customReason.trim()
    : customReason.trim()
      ? `${selectedReason} — ${customReason.trim()}`
      : selectedReason;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!finalReason) return;
    onSubmit(track, finalReason);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="콘텐츠 신고하기"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#1a1a1a] rounded-2xl border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <div className="flex items-center gap-2">
            <Flag className="w-4 h-4 text-[#ff4e45]" />
            <h3 className="text-base font-bold text-white">트랙 신고하기</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/10 text-[#aaaaaa] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="text-xs text-[#aaaaaa]">
            신고 대상: <span className="text-white font-semibold">{track.title}</span> ({track.artist})
          </div>

          <div className="space-y-2">
            {REPORT_REASONS.map((reason) => (
              <label
                key={reason}
                className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                  selectedReason === reason
                    ? 'bg-[#ff4e45]/15 border-[#ff4e45]/40 text-white'
                    : 'bg-white/[0.03] border-white/10 text-[#cccccc] hover:bg-white/[0.06]'
                }`}
              >
                <input
                  type="radio"
                  name="report-reason"
                  checked={selectedReason === reason}
                  onChange={() => setSelectedReason(reason)}
                  className="accent-[#ff4e45]"
                />
                <span>{reason}</span>
              </label>
            ))}
          </div>

          <div>
            <label className="block text-xs text-[#aaaaaa] mb-1.5">
              상세 내용 {isCustom ? '(필수)' : '(선택)'}
            </label>
            <textarea
              rows={3}
              required={isCustom}
              maxLength={400}
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              placeholder="검수자가 참고할 수 있도록 구체적인 사유를 적어주세요."
              className="w-full rounded-lg bg-black/50 border border-white/15 p-2.5 text-xs text-white placeholder-[#666666] focus:outline-none focus:border-white/40"
            />
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-xs font-medium text-[#aaaaaa] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={!finalReason}
              className="px-5 py-2 rounded-full bg-[#ff4e45] text-white text-xs font-bold hover:opacity-90 disabled:opacity-40 cursor-pointer"
            >
              신고 접수
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
