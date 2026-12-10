import React from 'react';
import { Disc3, TrendingUp, Smile, Play } from 'lucide-react';
import type { Album, DetailView, MoodFilter, Track } from '../types/music';
import { GENRE_MOODS } from '../data/catalog';
import { parsePlayCount } from '../utils/format';
import { Artwork } from './Artwork';

interface ExploreViewProps {
  albums: Album[];
  tracks: Track[];
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onPlayAlbum: (album: Album) => void;
  onOpenDetail: (detail: DetailView) => void;
  onSelectMoodAndGoHome: (mood: MoodFilter) => void;
}

export const ExploreView: React.FC<ExploreViewProps> = ({
  albums,
  tracks,
  onPlayTrack,
  onPlayAlbum,
  onOpenDetail,
  onSelectMoodAndGoHome,
}) => {
  const chartTracks = [...tracks].sort(
    (a, b) => parsePlayCount(b.plays) - parsePlayCount(a.plays)
  );

  return (
    <div className="px-6 md:px-10 py-6 space-y-10 pb-14">
      {/* Top 3 Explore Category Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => albums[0] && onOpenDetail({ kind: 'album', id: albums[0].id })}
          className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] transition-colors text-left cursor-pointer border border-white/[0.06]"
        >
          <Disc3 className="w-6 h-6 text-[#aaaaaa]" />
          <span className="text-lg font-bold text-white">새 앨범 및 싱글</span>
        </button>

        <button
          type="button"
          onClick={() => chartTracks[0] && onPlayTrack(chartTracks[0], chartTracks)}
          className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] transition-colors text-left cursor-pointer border border-white/[0.06]"
        >
          <TrendingUp className="w-6 h-6 text-[#aaaaaa]" />
          <span className="text-lg font-bold text-white">차트 TOP 10</span>
        </button>

        <button
          type="button"
          onClick={() => onSelectMoodAndGoHome('휴식')}
          className="flex items-center gap-4 p-4 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] transition-colors text-left cursor-pointer border border-white/[0.06]"
        >
          <Smile className="w-6 h-6 text-[#aaaaaa]" />
          <span className="text-lg font-bold text-white">분위기 및 장르</span>
        </button>
      </div>

      {/* New Releases */}
      <section>
        <h2 className="text-2xl font-bold text-white mb-4">새 앨범 및 싱글</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
          {albums.map((alb) => (
            <div key={alb.id} className="group">
              <div
                onClick={() => onOpenDetail({ kind: 'album', id: alb.id })}
                className="relative aspect-square rounded-lg overflow-hidden cursor-pointer"
              >
                <Artwork
                  accentColor={alb.accentColor}
                  secondaryColor={alb.secondaryColor}
                  pattern={alb.artPattern}
                  size="full"
                  rounded="lg"
                />
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayAlbum(alb);
                  }}
                  className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-black/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:scale-105 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white ml-0.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => onOpenDetail({ kind: 'album', id: alb.id })}
                className="mt-2 text-sm font-medium text-white truncate block hover:underline text-left w-full cursor-pointer"
              >
                {alb.title}
              </button>
              <div className="text-xs text-[#aaaaaa] truncate">
                {alb.type} • {alb.artist}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Top Songs Chart */}
      <section>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-2xl font-bold text-white">인기곡 차트</h2>
          <button
            type="button"
            onClick={() => chartTracks[0] && onPlayTrack(chartTracks[0], chartTracks)}
            className="px-4 py-1.5 rounded-full border border-white/20 text-xs font-medium text-white hover:bg-white/10 cursor-pointer"
          >
            전체 재생
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-8 gap-y-2">
          {chartTracks.slice(0, 10).map((track, idx) => (
            <button
              key={track.id}
              type="button"
              onClick={() => onPlayTrack(track, chartTracks)}
              className="group flex items-center gap-3.5 p-2 rounded-lg hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
            >
              <span className="w-6 text-center text-sm font-bold text-[#aaaaaa] tabular-nums">
                {idx + 1}
              </span>
              <div className="relative">
                <Artwork
                  accentColor={track.accentColor}
                  secondaryColor={track.secondaryColor}
                  pattern={track.artPattern}
                  size="sm"
                />
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded transition-opacity">
                  <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-white truncate">{track.title}</div>
                <div className="text-xs text-[#aaaaaa] truncate">
                  {track.artist} • {track.plays}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Moods & Genres */}
      <section>
        <h2 className="text-2xl font-bold text-white mb-4">분위기 및 장르</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
          {GENRE_MOODS.map((gm) => (
            <button
              key={gm.label}
              type="button"
              onClick={() => onSelectMoodAndGoHome(gm.mood)}
              className="h-12 px-4 rounded-lg bg-[#212121] hover:bg-[#2c2c2c] text-left text-sm font-medium text-white flex items-center transition-colors cursor-pointer relative overflow-hidden"
            >
              <span
                className="absolute left-0 top-0 bottom-0 w-1.5"
                style={{ backgroundColor: gm.color }}
              />
              <span className="pl-2 truncate">{gm.label}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
