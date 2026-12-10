import React, { useRef, useState } from 'react';
import { ChevronUp, ChevronDown, ThumbsUp, ListPlus, Play, Pause, Sparkles } from 'lucide-react';
import type { Track } from '../types/music';
import { Artwork } from './Artwork';

interface SamplesViewProps {
  tracks: Track[];
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onTogglePlay: () => void;
  onToggleLike: (trackId: string) => void;
  onAddToPlaylist: (track: Track) => void;
}

export const SamplesView: React.FC<SamplesViewProps> = ({
  tracks,
  currentTrackId,
  isPlaying,
  likedIds,
  onPlayTrack,
  onTogglePlay,
  onToggleLike,
  onAddToPlaylist,
}) => {
  const [index, setIndex] = useState(0);
  const lastWheelRef = useRef(0);
  const touchStartYRef = useRef<number | null>(null);

  if (tracks.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-6 text-sm text-[#aaaaaa]">
        표시할 공개 샘플 트랙이 없습니다.
      </div>
    );
  }

  const track = tracks[index % tracks.length];
  if (!track) return null;

  const isThisPlaying = currentTrackId === track.id && isPlaying;
  const liked = likedIds.has(track.id);

  const goPrev = () => {
    const nextIdx = (index - 1 + tracks.length) % tracks.length;
    setIndex(nextIdx);
    onPlayTrack(tracks[nextIdx], tracks);
  };

  const goNext = () => {
    const nextIdx = (index + 1) % tracks.length;
    setIndex(nextIdx);
    onPlayTrack(tracks[nextIdx], tracks);
  };

  const handleWheel = (e: React.WheelEvent) => {
    const now = Date.now();
    if (now - lastWheelRef.current < 450) return;
    if (Math.abs(e.deltaY) > 25) {
      lastWheelRef.current = now;
      if (e.deltaY > 0) goNext();
      else goPrev();
    }
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartYRef.current === null) return;
    const endY = e.changedTouches[0]?.clientY ?? touchStartYRef.current;
    const diff = touchStartYRef.current - endY;
    touchStartYRef.current = null;
    if (diff > 50) goNext();
    else if (diff < -50) goPrev();
  };

  return (
    <div
      onWheel={handleWheel}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="h-full flex items-center justify-center px-6 py-6 relative select-none"
    >
      <div className="flex items-center gap-6">
        {/* Vertical Sample Card */}
        <div
          className="relative w-[340px] sm:w-[390px] h-[550px] rounded-2xl overflow-hidden shadow-2xl border border-white/15 flex flex-col justify-between p-6"
          style={{
            background: `linear-gradient(160deg, ${track.accentColor}88, ${track.secondaryColor} 70%, #050505 100%)`,
          }}
        >
          <div className="flex items-center justify-between">
            <span className="px-3 py-1 rounded-full bg-black/40 backdrop-blur-md text-xs font-medium text-white inline-flex items-center gap-1.5">
              {track.isAiGenerated && <Sparkles className="w-3 h-3 text-[#fbbf24]" />}
              <span>
                샘플 • {track.aiTool ? `${track.aiTool} • ` : ''}
                {track.genre}
              </span>
            </span>
            <span className="text-xs text-white/80 tabular-nums">
              {index + 1} / {tracks.length}
            </span>
          </div>

          <div className="flex flex-col items-center my-auto">
            <div className="w-52 h-52 rounded-xl overflow-hidden shadow-2xl ring-1 ring-white/20">
              <Artwork
                accentColor={track.accentColor}
                secondaryColor={track.secondaryColor}
                pattern={track.artPattern}
                size="full"
                rounded="lg"
                isPlaying={isThisPlaying}
              />
            </div>

            {track.aiPrompt && (
              <p className="mt-4 px-3 py-1.5 rounded-lg bg-black/40 text-[11px] text-white/85 text-center line-clamp-2 max-w-[300px]">
                "{track.aiPrompt}"
              </p>
            )}

            <button
              type="button"
              onClick={() => {
                if (currentTrackId === track.id) {
                  onTogglePlay();
                } else {
                  onPlayTrack(track, tracks);
                }
              }}
              className="mt-4 px-6 py-2.5 rounded-full bg-white text-black font-semibold text-sm flex items-center gap-2 hover:scale-105 transition-transform cursor-pointer shadow-lg"
            >
              {isThisPlaying ? (
                <>
                  <Pause className="w-4 h-4 fill-black" />
                  <span>일시중지</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-black ml-0.5" />
                  <span>전체 곡 듣기</span>
                </>
              )}
            </button>
          </div>

          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-xl font-bold text-white truncate">{track.title}</h3>
              <p className="text-sm text-white/80 truncate mt-0.5">{track.artist}</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onToggleLike(track.id)}
                className={`p-2.5 rounded-full bg-black/40 hover:bg-black/60 cursor-pointer ${
                  liked ? 'text-[#ff4e45]' : 'text-white'
                }`}
                title="좋아요"
              >
                <ThumbsUp className={`w-5 h-5 ${liked ? 'fill-[#ff4e45]' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => onAddToPlaylist(track)}
                className="p-2.5 rounded-full bg-black/40 hover:bg-black/60 text-white cursor-pointer"
                title="저장"
              >
                <ListPlus className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Up / Down Controls */}
        <div className="hidden sm:flex flex-col gap-3">
          <button
            type="button"
            onClick={goPrev}
            className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            title="이전 샘플"
          >
            <ChevronUp className="w-6 h-6" />
          </button>
          <button
            type="button"
            onClick={goNext}
            className="w-12 h-12 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
            title="다음 샘플"
          >
            <ChevronDown className="w-6 h-6" />
          </button>
        </div>
      </div>
    </div>
  );
};
