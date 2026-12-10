import React, { useRef } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  ThumbsUp,
  ThumbsDown,
  Volume2,
  VolumeX,
  Repeat,
  Repeat1,
  Shuffle,
  ChevronUp,
  ChevronDown,
  ListPlus,
} from 'lucide-react';
import type { RepeatMode, Track } from '../types/music';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/format';

interface PlayerBarProps {
  track: Track | null;
  isPlaying: boolean;
  currentTime: number;
  volume: number;
  muted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  isLiked: boolean;
  isDisliked: boolean;
  isExpanded: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (sec: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleRepeat: () => void;
  onToggleShuffle: () => void;
  onToggleLike: (trackId: string) => void;
  onToggleDislike: (trackId: string) => void;
  onToggleExpand: () => void;
  onOpenArtist: (artistId: string) => void;
  onOpenAlbum: (albumId: string) => void;
  onAddToPlaylist: (track: Track) => void;
}

export const PlayerBar: React.FC<PlayerBarProps> = ({
  track,
  isPlaying,
  currentTime,
  volume,
  muted,
  repeat,
  shuffle,
  isLiked,
  isDisliked,
  isExpanded,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleRepeat,
  onToggleShuffle,
  onToggleLike,
  onToggleDislike,
  onToggleExpand,
  onOpenArtist,
  onOpenAlbum,
  onAddToPlaylist,
}) => {
  const progressRef = useRef<HTMLDivElement>(null);

  if (!track) return null;

  const duration = track.durationSec;
  const pct = Math.min(100, Math.max(0, (currentTime / duration) * 100));
  const isSampleSynth =
    !track.audioUrl && !track.videoUrl && !track.audioKey && !track.videoKey;

  const handleSeekClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!progressRef.current) return;
    const rect = progressRef.current.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeek(Math.floor(ratio * duration));
  };

  return (
    <footer className="relative h-[64px] md:h-[72px] bg-[#212121] border-t border-white/[0.08] px-3 sm:px-4 flex items-center justify-between gap-2 z-50 shrink-0 select-none">
      {/* Top Edge Progress Bar */}
      <div
        ref={progressRef}
        onClick={handleSeekClick}
        className="group absolute top-0 left-0 right-0 h-1.5 -translate-y-1/2 cursor-pointer flex items-center"
        title="재생 위치 이동"
      >
        <div className="w-full h-[3px] group-hover:h-[5px] bg-white/20 transition-all relative">
          <div
            className="h-full bg-[#ff0000] relative"
            style={{ width: `${pct}%` }}
          >
            <span className="opacity-0 group-hover:opacity-100 absolute right-0 top-1/2 -translate-y-1/2 translate-x-1/2 w-3.5 h-3.5 rounded-full bg-[#ff0000] shadow transition-opacity" />
          </div>
        </div>
      </div>

      {/* Left: Transport Controls & Time (hidden on narrow mobile, shown on sm+) */}
      <div className="hidden sm:flex items-center gap-2 sm:gap-3 min-w-[190px] sm:min-w-[230px]">
        <button
          type="button"
          onClick={onPrev}
          className="p-2 rounded-full hover:bg-white/10 text-white transition-colors cursor-pointer"
          title="이전 트랙"
        >
          <SkipBack className="w-5 h-5 fill-white" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          className="p-2.5 rounded-full hover:bg-white/10 text-white transition-colors cursor-pointer"
          title={isPlaying ? '일시중지' : '재생'}
        >
          {isPlaying ? (
            <Pause className="w-6 h-6 fill-white" />
          ) : (
            <Play className="w-6 h-6 fill-white ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onNext}
          className="p-2 rounded-full hover:bg-white/10 text-white transition-colors cursor-pointer"
          title="다음 트랙"
        >
          <SkipForward className="w-5 h-5 fill-white" />
        </button>

        <span className="hidden md:inline-block text-xs text-[#aaaaaa] tabular-nums ml-2">
          {formatTime(currentTime)} / {formatTime(duration)}
        </span>
      </div>

      {/* Center: Track Info & Like/Dislike */}
      <div className="flex items-center gap-3 min-w-0 max-w-[460px] flex-1 justify-center">
        <button
          type="button"
          onClick={onToggleExpand}
          className="shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
          title="플레이어 펼치기"
        >
          <Artwork
            accentColor={track.accentColor}
            secondaryColor={track.secondaryColor}
            pattern={track.artPattern}
            imageUrl={track.thumbnailUrl}
            size="xs"
          />
        </button>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <button
              type="button"
              onClick={onToggleExpand}
              className="text-sm font-medium text-white truncate hover:underline cursor-pointer text-left"
            >
              {track.title}
            </button>
            {isSampleSynth && (
              <span className="px-1.5 py-0.5 rounded bg-white/10 text-[10px] font-medium text-[#aaaaaa] shrink-0">
                샘플
              </span>
            )}
          </div>
          <div className="text-xs text-[#aaaaaa] truncate flex items-center gap-1">
            <button
              type="button"
              onClick={() => onOpenArtist(track.artistId)}
              className="hover:text-white hover:underline truncate cursor-pointer"
            >
              {track.artist}
            </button>
            <span>•</span>
            <button
              type="button"
              onClick={() => onOpenAlbum(track.albumId)}
              className="hover:text-white hover:underline truncate cursor-pointer"
            >
              {track.album}
            </button>
            <span className="hidden sm:inline">• {track.year}</span>
          </div>
        </div>

        <div className="hidden sm:flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onToggleDislike(track.id)}
            className={`p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer ${
              isDisliked ? 'text-white' : 'text-[#aaaaaa]'
            }`}
            title="싫어요"
          >
            <ThumbsDown className={`w-4 h-4 ${isDisliked ? 'fill-white' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onToggleLike(track.id)}
            className={`p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer ${
              isLiked ? 'text-white' : 'text-[#aaaaaa]'
            }`}
            title="좋아요"
          >
            <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-white' : ''}`} />
          </button>
          <button
            type="button"
            onClick={() => onAddToPlaylist(track)}
            className="p-2 rounded-full hover:bg-white/10 text-[#aaaaaa] hover:text-white transition-colors cursor-pointer"
            title="재생목록에 저장"
          >
            <ListPlus className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right: Mobile Mini Controls + Desktop Volume, Repeat, Shuffle, Expand */}
      <div className="flex items-center gap-0.5 sm:gap-2 shrink-0 sm:min-w-[180px] justify-end">
        <button
          type="button"
          onClick={onTogglePlay}
          className="sm:hidden p-2 rounded-full hover:bg-white/10 text-white transition-colors cursor-pointer"
          aria-label={isPlaying ? '일시정지' : '재생'}
        >
          {isPlaying ? (
            <Pause className="w-5 h-5 fill-white" />
          ) : (
            <Play className="w-5 h-5 fill-white ml-0.5" />
          )}
        </button>
        <button
          type="button"
          onClick={onNext}
          className="sm:hidden p-2 rounded-full hover:bg-white/10 text-white transition-colors cursor-pointer"
          aria-label="다음 트랙"
        >
          <SkipForward className="w-5 h-5 fill-white" />
        </button>
        <div className="hidden lg:flex items-center gap-1.5 mr-1 group">
          <button
            type="button"
            onClick={onToggleMute}
            className="p-2 rounded-full hover:bg-white/10 text-[#aaaaaa] hover:text-white transition-colors cursor-pointer"
            title={muted ? '음소거 해제' : '음소거'}
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={muted ? 0 : Math.round(volume * 100)}
            onChange={(e) => onVolumeChange(Number(e.target.value) / 100)}
            className="w-20 h-1 accent-white cursor-pointer"
            aria-label="볼륨"
          />
        </div>

        <button
          type="button"
          onClick={onToggleRepeat}
          className={`hidden sm:inline-flex p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer ${
            repeat !== 'off' ? 'text-white' : 'text-[#aaaaaa]'
          }`}
          title={
            repeat === 'off'
              ? '반복 안 함'
              : repeat === 'all'
                ? '전체 반복'
                : '한 곡 반복'
          }
        >
          {repeat === 'one' ? (
            <Repeat1 className="w-4 h-4" />
          ) : (
            <Repeat className="w-4 h-4" />
          )}
        </button>

        <button
          type="button"
          onClick={onToggleShuffle}
          className={`hidden sm:inline-flex p-2 rounded-full hover:bg-white/10 transition-colors cursor-pointer ${
            shuffle ? 'text-white' : 'text-[#aaaaaa]'
          }`}
          title="셔플"
        >
          <Shuffle className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onToggleExpand}
          className="p-2 rounded-full hover:bg-white/10 text-white transition-colors cursor-pointer ml-1"
          title={isExpanded ? '플레이어 닫기' : '플레이어 열기'}
        >
          {isExpanded ? (
            <ChevronDown className="w-5 h-5" />
          ) : (
            <ChevronUp className="w-5 h-5" />
          )}
        </button>
      </div>
    </footer>
  );
};
