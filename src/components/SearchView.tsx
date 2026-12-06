import React from 'react';
import { Play, ArrowLeft } from 'lucide-react';
import type { Album, Artist, DetailView, Playlist, Track } from '../types/music';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/format';

interface SearchViewProps {
  query: string;
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onOpenDetail: (detail: DetailView) => void;
  onClearSearch: () => void;
}

export const SearchView: React.FC<SearchViewProps> = ({
  query,
  tracks,
  albums,
  artists,
  playlists,
  onPlayTrack,
  onOpenDetail,
  onClearSearch,
}) => {
  const q = query.trim().toLowerCase();
  const matchedTracks = tracks.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q)
  );
  const matchedAlbums = albums.filter(
    (a) => a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q)
  );
  const matchedArtists = artists.filter(
    (a) => a.name.toLowerCase().includes(q) || a.genre.toLowerCase().includes(q)
  );
  const matchedPlaylists = playlists.filter(
    (p) => p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q)
  );

  const topTrack = matchedTracks[0];

  return (
    <div className="px-6 md:px-10 py-6 space-y-8 pb-14">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold text-white">
          "{query}" 검색 결과
        </h1>
        <button
          type="button"
          onClick={onClearSearch}
          className="inline-flex items-center gap-1.5 text-xs text-[#aaaaaa] hover:text-white cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>홈으로 돌아가기</span>
        </button>
      </div>

      {matchedTracks.length === 0 &&
      matchedAlbums.length === 0 &&
      matchedArtists.length === 0 &&
      matchedPlaylists.length === 0 ? (
        <div className="py-16 text-center text-[#aaaaaa] text-sm">
          일치하는 노래, 앨범 또는 아티스트를 찾지 못했습니다.
        </div>
      ) : (
        <>
          {topTrack && (
            <section>
              <h2 className="text-lg font-bold text-white mb-3">상위 검색결과</h2>
              <div className="p-4 rounded-xl bg-white/[0.08] border border-white/[0.08] flex items-center gap-4 max-w-xl">
                <Artwork
                  accentColor={topTrack.accentColor}
                  secondaryColor={topTrack.secondaryColor}
                  pattern={topTrack.artPattern}
                  size="lg"
                  className="w-24 h-24"
                  rounded="md"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-lg font-bold text-white truncate">{topTrack.title}</div>
                  <div className="text-xs text-[#aaaaaa] mt-1">
                    노래 • {topTrack.artist} • {topTrack.album}
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayTrack(topTrack, matchedTracks)}
                    className="mt-3 px-4 py-1.5 rounded-full bg-white text-black text-xs font-semibold inline-flex items-center gap-1.5 hover:scale-105 transition-transform cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-black ml-0.5" />
                    <span>재생</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {matchedTracks.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-white mb-3">노래</h2>
              <div className="space-y-1">
                {matchedTracks.map((track) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => onPlayTrack(track, matchedTracks)}
                    className="w-full flex items-center gap-3.5 p-2 rounded-lg hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
                  >
                    <Artwork
                      accentColor={track.accentColor}
                      secondaryColor={track.secondaryColor}
                      pattern={track.artPattern}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-white truncate">{track.title}</div>
                      <div className="text-xs text-[#aaaaaa] truncate">
                        {track.artist} • {track.album}
                      </div>
                    </div>
                    <span className="text-xs text-[#aaaaaa] tabular-nums">
                      {formatTime(track.durationSec)}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {matchedArtists.length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-white mb-3">아티스트</h2>
              <div className="flex flex-wrap gap-5">
                {matchedArtists.map((art) => (
                  <button
                    key={art.id}
                    type="button"
                    onClick={() => onOpenDetail({ kind: 'artist', id: art.id })}
                    className="flex items-center gap-3 p-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] cursor-pointer"
                  >
                    <Artwork
                      accentColor={art.accentColor}
                      secondaryColor={art.secondaryColor}
                      pattern="minimal"
                      size="md"
                      rounded="full"
                    />
                    <div className="text-left">
                      <div className="text-sm font-bold text-white">{art.name}</div>
                      <div className="text-xs text-[#aaaaaa]">{art.subscribers}</div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {(matchedAlbums.length > 0 || matchedPlaylists.length > 0) && (
            <section>
              <h2 className="text-lg font-bold text-white mb-3">앨범 및 재생목록</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-4">
                {matchedAlbums.map((alb) => (
                  <button
                    key={alb.id}
                    type="button"
                    onClick={() => onOpenDetail({ kind: 'album', id: alb.id })}
                    className="text-left group cursor-pointer"
                  >
                    <div className="aspect-square rounded-lg overflow-hidden">
                      <Artwork
                        accentColor={alb.accentColor}
                        secondaryColor={alb.secondaryColor}
                        pattern={alb.artPattern}
                        size="full"
                        rounded="lg"
                      />
                    </div>
                    <div className="mt-2 text-sm font-medium text-white truncate group-hover:underline">
                      {alb.title}
                    </div>
                    <div className="text-xs text-[#aaaaaa] truncate">
                      {alb.type} • {alb.artist}
                    </div>
                  </button>
                ))}
                {matchedPlaylists.map((pl) => (
                  <button
                    key={pl.id}
                    type="button"
                    onClick={() => onOpenDetail({ kind: 'playlist', id: pl.id })}
                    className="text-left group cursor-pointer"
                  >
                    <div className="aspect-square rounded-lg overflow-hidden">
                      <Artwork
                        accentColor={pl.accentColor}
                        secondaryColor={pl.secondaryColor}
                        pattern="waves"
                        size="full"
                        rounded="lg"
                      />
                    </div>
                    <div className="mt-2 text-sm font-medium text-white truncate group-hover:underline">
                      {pl.title}
                    </div>
                    <div className="text-xs text-[#aaaaaa] truncate">{pl.creator}</div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
};
