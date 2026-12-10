import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Radio,
  ChevronDown,
  Send,
  MessageSquare,
  ArrowUp,
  ArrowDown,
  X,
  Coins,
} from 'lucide-react';
import type { MediaMode, PlayerTab, Track, TrackComment } from '../types/music';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/format';
import { parseLyricsWithTimestamps } from '../utils/lrc';
import { audioEngine } from '../audio/audioEngine';
import { apiGetComments, apiPostComment } from '../services/api';

interface ExpandedPlayerProps {
  isOpen: boolean;
  onClose: () => void;
  currentTrack: Track;
  isPlaying: boolean;
  currentTime: number;
  queue: Track[];
  allTracks: Track[];
  autoplay: boolean;
  onToggleAutoplay: () => void;
  onSelectTrack: (track: Track) => void;
  onSeek: (sec: number) => void;
  onMoveQueueItem: (index: number, direction: 'up' | 'down') => void;
  onRemoveFromQueue: (trackId: string) => void;
  onOpenArtist: (artistId: string) => void;
  onTipTrack: (track: Track) => void;
  onVideoPlay?: () => void;
  onVideoPause?: () => void;
  onVideoTimeUpdate?: (sec: number) => void;
  onVideoEnded?: () => void;
}

export const ExpandedPlayer: React.FC<ExpandedPlayerProps> = ({
  isOpen,
  onClose,
  currentTrack,
  isPlaying,
  currentTime,
  queue,
  allTracks,
  autoplay,
  onToggleAutoplay,
  onSelectTrack,
  onSeek,
  onMoveQueueItem,
  onRemoveFromQueue,
  onOpenArtist,
  onTipTrack,
  onVideoPlay,
  onVideoPause,
  onVideoTimeUpdate,
  onVideoEnded,
}) => {
  const [activeTab, setActiveTab] = useState<PlayerTab>('upnext');
  const [mediaMode, setMediaMode] = useState<MediaMode>('song');
  const [comments, setComments] = useState<TrackComment[]>([]);
  const [commentInput, setCommentInput] = useState('');
  const [postingComment, setPostingComment] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (isOpen && mediaMode === 'video' && currentTrack.videoUrl) {
      audioEngine.pause();
      if (videoRef.current) {
        videoRef.current.currentTime = currentTime;
        if (isPlaying) {
          void videoRef.current.play().catch(() => {});
        } else {
          videoRef.current.pause();
        }
      }
    } else {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
      if (isPlaying) {
        audioEngine.resume(currentTrack);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaMode, isOpen, currentTrack.id]);

  useEffect(() => {
    if (!isOpen || mediaMode !== 'video' || !currentTrack.videoUrl || !videoRef.current) return;
    if (isPlaying && videoRef.current.paused) {
      void videoRef.current.play().catch(() => {});
    } else if (!isPlaying && !videoRef.current.paused) {
      videoRef.current.pause();
    }
  }, [isOpen, mediaMode, currentTrack.videoUrl, isPlaying]);

  useEffect(() => {
    if (!isOpen || mediaMode !== 'video' || !currentTrack.videoUrl || !videoRef.current) return;
    if (Math.abs(videoRef.current.currentTime - currentTime) > 1.5) {
      videoRef.current.currentTime = currentTime;
    }
  }, [isOpen, mediaMode, currentTrack.videoUrl, currentTime]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    void apiGetComments(currentTrack.id).then((rows) => {
      if (cancelled) return;
      if (rows && rows.length > 0) {
        setComments(
          rows.map((r) => ({
            id: r.id,
            trackId: r.track_id,
            authorName: r.author_name,
            body: r.body,
            createdAt: r.created_at,
          }))
        );
      } else if (currentTrack.id.startsWith('trk-')) {
        setComments([
          {
            id: 'seed-c1',
            trackId: currentTrack.id,
            authorName: 'AI비트장인',
            body: '이 곡 분위기 진짜 미쳤네요! 프롬프트 참고해서 저도 만들어보고 싶어요 🔥',
            createdAt: '방금 전',
          },
          {
            id: 'seed-c2',
            trackId: currentTrack.id,
            authorName: 'NeonListener',
            body: '새벽 작업할 때 계속 틀어놓고 있습니다. 크리에이터님 응원합니다!',
            createdAt: '1시간 전',
          },
        ]);
      } else {
        setComments([]);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [isOpen, currentTrack.id]);

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = commentInput.trim();
    if (!text || postingComment) return;
    setPostingComment(true);
    setCommentInput('');

    try {
      const created = await apiPostComment(currentTrack.id, text);
      const nextComment: TrackComment = created
        ? {
            id: created.id,
            trackId: created.track_id,
            authorName: created.author_name,
            body: created.body,
            createdAt: '방금 전',
          }
        : {
            id: `local-${Date.now()}`,
            trackId: currentTrack.id,
            authorName: '나 (FoxCreator)',
            body: text,
            createdAt: '방금 전',
          };
      setComments((prev) => [nextComment, ...prev]);
    } finally {
      setPostingComment(false);
    }
  };

  useEffect(() => {
    if (!isOpen || mediaMode !== 'video') return;
    let rafId = 0;
    const freqData = new Uint8Array(64);

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { width, height } = canvas;
          ctx.clearRect(0, 0, width, height);

          // Ambient radial glow
          const bgGrad = ctx.createRadialGradient(
            width * 0.5,
            height * 0.5,
            20,
            width * 0.5,
            height * 0.5,
            width * 0.65
          );
          bgGrad.addColorStop(0, `${currentTrack.accentColor}44`);
          bgGrad.addColorStop(1, 'rgba(10,10,10,0.95)');
          ctx.fillStyle = bgGrad;
          ctx.fillRect(0, 0, width, height);

          const active = audioEngine.getFrequencyData(freqData);
          const barCount = 36;
          const gap = 4;
          const barWidth = (width - gap * (barCount - 1) - 48) / barCount;

          for (let i = 0; i < barCount; i++) {
            const raw = active ? freqData[i] : 18 + Math.sin(Date.now() * 0.002 + i * 0.4) * 8;
            const norm = Math.max(0.08, raw / 255);
            const barHeight = norm * (height * 0.62);
            const x = 24 + i * (barWidth + gap);
            const y = height * 0.82 - barHeight;

            const grad = ctx.createLinearGradient(x, y, x, height * 0.82);
            grad.addColorStop(0, '#ffffff');
            grad.addColorStop(0.5, currentTrack.accentColor);
            grad.addColorStop(1, currentTrack.secondaryColor);

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.roundRect(x, y, barWidth, barHeight, 4);
            ctx.fill();
          }

          ctx.fillStyle = 'rgba(255,255,255,0.7)';
          ctx.font = '500 13px Roboto, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(
            isPlaying ? `LIVE AUDIO VISUALIZER • ${currentTrack.audio.bpm} BPM` : 'PAUSED',
            width / 2,
            height - 16
          );
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isOpen, mediaMode, isPlaying, currentTrack]);

  if (!isOpen) return null;

  const relatedTracks = allTracks.filter(
    (t) =>
      t.id !== currentTrack.id &&
      (t.genre === currentTrack.genre ||
        t.moods.some((m) => currentTrack.moods.includes(m)))
  );

  return (
    <div
      className="fixed inset-x-0 top-16 bottom-[72px] z-40 flex flex-col overflow-hidden transition-all duration-300"
      style={{
        background: `radial-gradient(circle at 25% 35%, ${currentTrack.accentColor}38, #030303 65%)`,
        backgroundColor: '#030303',
      }}
    >
      {/* Top close bar on mobile */}
      <div className="flex items-center justify-between px-6 pt-3 pb-1 lg:hidden">
        <span className="text-xs font-medium text-[#aaaaaa]">지금 재생 중</span>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 rounded-full hover:bg-white/10 text-white cursor-pointer"
        >
          <ChevronDown className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-8 px-6 md:px-14 py-6 overflow-hidden max-w-[1440px] w-full mx-auto">
        {/* Left Pane: Song/Video Toggle + Artwork / Visualizer */}
        <div className="lg:col-span-6 flex flex-col items-center justify-center min-h-0">
          {/* Song / Video Pill Switch */}
          <div className="inline-flex items-center bg-[#212121] p-1 rounded-full mb-6 border border-white/10">
            <button
              type="button"
              onClick={() => setMediaMode('song')}
              className={`px-5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                mediaMode === 'song'
                  ? 'bg-white text-black'
                  : 'text-[#aaaaaa] hover:text-white'
              }`}
            >
              노래
            </button>
            <button
              type="button"
              onClick={() => setMediaMode('video')}
              className={`px-5 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                mediaMode === 'video'
                  ? 'bg-white text-black'
                  : 'text-[#aaaaaa] hover:text-white'
              }`}
            >
              동영상
            </button>
          </div>

          {mediaMode === 'song' ? (
            <div className="w-full max-w-[380px] aspect-square shadow-2xl rounded-xl overflow-hidden ring-1 ring-white/15">
              <Artwork
                accentColor={currentTrack.accentColor}
                secondaryColor={currentTrack.secondaryColor}
                pattern={currentTrack.artPattern}
                imageUrl={currentTrack.thumbnailUrl}
                size="full"
                rounded="lg"
              />
            </div>
          ) : currentTrack.videoUrl ? (
            <div className="w-full max-w-[520px] aspect-video rounded-xl overflow-hidden bg-black ring-1 ring-white/15 shadow-2xl">
              <video
                ref={videoRef}
                src={currentTrack.videoUrl}
                controls
                autoPlay
                playsInline
                onPlay={() => onVideoPlay?.()}
                onPause={() => onVideoPause?.()}
                onTimeUpdate={(e) => onVideoTimeUpdate?.(e.currentTarget.currentTime)}
                onEnded={() => onVideoEnded?.()}
                className="w-full h-full object-contain bg-black"
              />
            </div>
          ) : (
            <div className="w-full max-w-[520px] aspect-video rounded-xl overflow-hidden bg-black/80 ring-1 ring-white/15 shadow-2xl">
              <canvas ref={canvasRef} width={520} height={292} className="w-full h-full block" />
            </div>
          )}

          <div className="mt-5 text-center max-w-[420px]">
            <h2 className="text-xl font-bold text-white truncate">{currentTrack.title}</h2>
            <button
              type="button"
              onClick={() => {
                onOpenArtist(currentTrack.artistId);
                onClose();
              }}
              className="text-sm text-[#aaaaaa] hover:text-white hover:underline mt-1 cursor-pointer block mx-auto"
            >
              {currentTrack.artist} • {currentTrack.album}
            </button>
            <button
              type="button"
              onClick={() => onTipTrack(currentTrack)}
              className="mt-3 inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[#f7971e]/20 hover:bg-[#f7971e]/30 border border-[#f7971e]/40 text-xs font-semibold text-[#fbbf24] transition-colors cursor-pointer"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>내 리워드로 +10 FP 응원 후원</span>
            </button>
          </div>
        </div>

        {/* Right Pane: Tabs (Up Next / Lyrics / Related / Comments) */}
        <div className="lg:col-span-6 flex flex-col min-h-0 bg-black/30 rounded-xl border border-white/[0.08] overflow-hidden">
          <div className="grid grid-cols-4 border-b border-white/10 shrink-0">
            {(
              [
                { id: 'upnext', label: '다음 트랙' },
                { id: 'lyrics', label: '가사' },
                { id: 'related', label: '관련 항목' },
                { id: 'comments', label: `댓글 (${comments.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-3.5 text-sm font-medium transition-colors relative cursor-pointer ${
                  activeTab === tab.id ? 'text-white' : 'text-[#aaaaaa] hover:text-white'
                }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <span className="absolute bottom-0 left-4 right-4 h-0.5 bg-white rounded-full" />
                )}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-4">
            {activeTab === 'upnext' && (
              <div>
                <div className="flex items-center justify-between px-2 pb-3 mb-2 border-b border-white/[0.06]">
                  <div>
                    <div className="text-xs text-[#aaaaaa]">재생 중인 대기열</div>
                    <div className="text-sm font-medium text-white">
                      MusicFox 라디오 • {queue.length}곡
                    </div>
                  </div>
                  <label className="flex items-center gap-2 text-xs text-[#aaaaaa] cursor-pointer select-none">
                    <span>자동 재생</span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={autoplay}
                      onClick={onToggleAutoplay}
                      className={`w-9 h-5 rounded-full transition-colors relative cursor-pointer ${
                        autoplay ? 'bg-[#3ea6ff]' : 'bg-white/20'
                      }`}
                    >
                      <span
                        className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform absolute top-0.5 ${
                          autoplay ? 'translate-x-4.5' : 'translate-x-0.5'
                        }`}
                      />
                    </button>
                  </label>
                </div>

                <div className="space-y-1">
                  {queue.map((track, idx) => {
                    const active = track.id === currentTrack.id;
                    return (
                      <div
                        key={track.id}
                        className={`group flex items-center gap-2 p-2 rounded-lg transition-colors ${
                          active ? 'bg-white/[0.14]' : 'hover:bg-white/[0.07]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onSelectTrack(track)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <Artwork
                            accentColor={track.accentColor}
                            secondaryColor={track.secondaryColor}
                            pattern={track.artPattern}
                            imageUrl={track.thumbnailUrl}
                            size="xs"
                            isPlaying={active && isPlaying}
                          />
                          <div className="min-w-0 flex-1">
                            <div
                              className={`text-sm font-medium truncate ${
                                active ? 'text-white' : 'text-white/90'
                              }`}
                            >
                              {track.title}
                            </div>
                            <div className="text-xs text-[#aaaaaa] truncate">
                              {track.artist}
                            </div>
                          </div>
                        </button>

                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => onMoveQueueItem(idx, 'up')}
                            className="p-1 rounded hover:bg-white/15 text-[#aaaaaa] hover:text-white disabled:opacity-30 cursor-pointer"
                            title="위로 이동"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === queue.length - 1}
                            onClick={() => onMoveQueueItem(idx, 'down')}
                            className="p-1 rounded hover:bg-white/15 text-[#aaaaaa] hover:text-white disabled:opacity-30 cursor-pointer"
                            title="아래로 이동"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          {!active && queue.length > 1 && (
                            <button
                              type="button"
                              onClick={() => onRemoveFromQueue(track.id)}
                              className="p-1 rounded hover:bg-white/15 text-[#aaaaaa] hover:text-[#ff4e45] cursor-pointer"
                              title="대기열에서 제거"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>

                        <span className="text-xs text-[#aaaaaa] tabular-nums ml-1">
                          {formatTime(track.durationSec)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'lyrics' && (
              <div className="px-3 py-4 space-y-2">
                <div className="flex items-center justify-between text-xs text-[#aaaaaa] mb-4">
                  <span>가사 제공: MusicFox Lyric Sync (소절 클릭 시 이동)</span>
                  <span className="tabular-nums">{formatTime(currentTime)}</span>
                </div>
                {(() => {
                  const parsed = parseLyricsWithTimestamps(
                    currentTrack.lyrics,
                    currentTrack.durationSec
                  );
                  let activeIdx = -1;
                  for (let idx = 0; idx < parsed.length; idx++) {
                    if (parsed[idx].text && currentTime >= parsed[idx].timeSec) {
                      activeIdx = idx;
                    }
                  }
                  return parsed.map((item, i) => {
                    if (item.text === '') return <div key={i} className="h-3" />;
                    const isCurrentLine = i === activeIdx;

                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => onSeek(item.timeSec)}
                        className={`w-full text-left px-2.5 py-1.5 rounded-lg transition-all cursor-pointer flex items-baseline justify-between gap-3 ${
                          isCurrentLine
                            ? 'text-white text-lg md:text-xl font-bold bg-white/10'
                            : 'text-white/55 hover:text-white/85 text-base md:text-lg font-medium hover:bg-white/5'
                        }`}
                      >
                        <span>{item.text}</span>
                        {item.hasTimestamp && (
                          <span className="text-[11px] text-[#aaaaaa] tabular-nums shrink-0">
                            {formatTime(item.timeSec)}
                          </span>
                        )}
                      </button>
                    );
                  });
                })()}
              </div>
            )}

            {activeTab === 'related' && (
              <div className="space-y-5">
                <div>
                  <h3 className="text-sm font-bold text-white mb-2.5 flex items-center gap-2">
                    <Radio className="w-4 h-4 text-[#ff4e45]" />이 노래를 좋아한다면
                  </h3>
                  <div className="space-y-1">
                    {relatedTracks.slice(0, 6).map((track) => (
                      <button
                        key={track.id}
                        type="button"
                        onClick={() => onSelectTrack(track)}
                        className="w-full flex items-center gap-3 p-2 rounded-lg hover:bg-white/[0.07] text-left transition-colors cursor-pointer group"
                      >
                        <div className="relative">
                          <Artwork
                            accentColor={track.accentColor}
                            secondaryColor={track.secondaryColor}
                            pattern={track.artPattern}
                            imageUrl={track.thumbnailUrl}
                            size="xs"
                          />
                          <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded transition-opacity">
                            <Play className="w-4 h-4 fill-white text-white" />
                          </div>
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-medium text-white truncate">
                            {track.title}
                          </div>
                          <div className="text-xs text-[#aaaaaa] truncate">
                            {track.artist} • {track.genre}
                          </div>
                        </div>
                        <span className="text-xs text-[#aaaaaa]">{track.plays}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'comments' && (
              <div className="flex flex-col h-full">
                <form onSubmit={handleAddComment} className="flex items-center gap-2 mb-4">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="크리에이터에게 응원이나 프롬프트 질문을 남겨보세요..."
                    className="flex-1 bg-white/[0.08] border border-white/15 rounded-full px-4 py-2 text-xs text-white placeholder-[#aaaaaa] focus:outline-none focus:border-white/40"
                  />
                  <button
                    type="submit"
                    className="p-2 rounded-full bg-[#ff4e45] hover:bg-[#ff3b30] text-white cursor-pointer shrink-0"
                    title="댓글 등록"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>

                <div className="space-y-3">
                  {comments.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-xl bg-white/[0.05] border border-white/[0.06]"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-semibold text-white flex items-center gap-1.5">
                          <MessageSquare className="w-3 h-3 text-[#ff4e45]" />
                          {c.authorName}
                        </span>
                        <span className="text-[11px] text-[#aaaaaa]">{c.createdAt}</span>
                      </div>
                      <p className="text-xs sm:text-sm text-[#e5e5e5] leading-relaxed">
                        {c.body}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
