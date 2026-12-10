import React, { useEffect, useRef, useState } from 'react';
import { MoreVertical, ListEnd, ListStart, ListPlus, Share2, Flag, Ban } from 'lucide-react';
import type { Track } from '../types/music';

interface TrackActionMenuProps {
  track: Track;
  onPlayNext: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onAddToPlaylist: (track: Track) => void;
  onShare: (track: Track) => void;
  onReport?: (track: Track) => void;
  onBlockCreator?: (artist: string) => void;
}

export const TrackActionMenu: React.FC<TrackActionMenuProps> = ({
  track,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onShare,
  onReport,
  onBlockCreator,
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="추가 옵션"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((v) => !v);
        }}
        className="p-1.5 rounded-full hover:bg-white/15 text-[#aaaaaa] hover:text-white cursor-pointer"
        title="추가 옵션"
      >
        <MoreVertical className="w-4 h-4" />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 top-8 w-44 bg-[#282828] border border-white/15 rounded-xl shadow-2xl py-1.5 z-50 text-xs"
        >
          <button
            type="button"
            onClick={() => {
              onPlayNext(track);
              setOpen(false);
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-white text-left cursor-pointer"
          >
            <ListStart className="w-4 h-4 text-[#aaaaaa]" />
            <span>다음에 재생</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onAddToQueue(track);
              setOpen(false);
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-white text-left cursor-pointer"
          >
            <ListEnd className="w-4 h-4 text-[#aaaaaa]" />
            <span>대기열에 추가</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onAddToPlaylist(track);
              setOpen(false);
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-white text-left cursor-pointer"
          >
            <ListPlus className="w-4 h-4 text-[#aaaaaa]" />
            <span>재생목록에 저장</span>
          </button>
          <button
            type="button"
            onClick={() => {
              onShare(track);
              setOpen(false);
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-white text-left cursor-pointer"
          >
            <Share2 className="w-4 h-4 text-[#aaaaaa]" />
            <span>공유 링크 복사</span>
          </button>
          {onReport && (
            <button
              type="button"
              onClick={() => {
                onReport(track);
                setOpen(false);
              }}
              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-[#ff6b63] text-left cursor-pointer border-t border-white/10"
            >
              <Flag className="w-4 h-4" />
              <span>콘텐츠 신고하기</span>
            </button>
          )}
          {onBlockCreator && (
            <button
              type="button"
              onClick={() => {
                onBlockCreator(track.artist);
                setOpen(false);
              }}
              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-white/10 text-[#aaaaaa] hover:text-white text-left cursor-pointer"
            >
              <Ban className="w-4 h-4" />
              <span>아티스트 차단</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
