import React, { useEffect, useState } from 'react';
import { Play, ArrowLeft, Sparkles, History, Trash2 } from 'lucide-react';
import type { Album, Artist, DetailView, Playlist, Track } from '../types/music';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/format';
import { mapApiTrackRow } from '../utils/trackMapper';
import {
  apiClearSearchHistory,
  apiFetchSearchHistory,
  apiSaveSearchHistory,
  apiSearchTracks,
} from '../services/api';

interface SearchViewProps {
  query: string;
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onOpenDetail: (detail: DetailView) => void;
  onSelectQuery?: (q: string) => void;
  onClearSearch: () => void;
}

type SearchFilter = '전체' | '노래' | '뮤직비디오' | 'AI 프롬프트' | '아티스트';

export const SearchView: React.FC<SearchViewProps> = ({
  query,
  tracks,
  albums,
  artists,
  playlists,
  onPlayTrack,
  onOpenDetail,
  onSelectQuery,
  onClearSearch,
}) => {
  const [filter, setFilter] = useState<SearchFilter>('전체');
  const [serverResult, setServerResult] = useState<{ query: string; tracks: Track[] }>({
    query: '',
    tracks: [],
  });
  const [recentQueries, setRecentQueries] = useState<string[]>([]);

  useEffect(() => {
    void apiFetchSearchHistory().then(setRecentQueries);
  }, []);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return;
    }
    let cancelled = false;
    void apiSaveSearchHistory(trimmed).then(() =>
      apiFetchSearchHistory().then((list) => {
        if (!cancelled) setRecentQueries(list);
      })
    );
    void apiSearchTracks(trimmed, { limit: 30 }).then((res) => {
      if (cancelled || !res) return;
      setServerResult({
        query: trimmed,
        tracks: res.tracks.map((r) => mapApiTrackRow(r)),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [query]);

  const trimmedQuery = query.trim();
  const q = trimmedQuery.toLowerCase();
  const serverTracks = serverResult.query === trimmedQuery ? serverResult.tracks : [];
  const serverIds = new Set(serverTracks.map((t) => t.id));
  const mergedTrackPool = React.useMemo(() => {
    const byId = new Map<string, Track>();
    for (const t of tracks) byId.set(t.id, t);
    for (const st of serverTracks) {
      if (!byId.has(st.id)) byId.set(st.id, st);
    }
    return Array.from(byId.values());
  }, [tracks, serverTracks]);

  const matchedTracks = mergedTrackPool.filter(
    (t) =>
      serverIds.has(t.id) ||
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q) ||
      t.genre.toLowerCase().includes(q) ||
      (t.aiPrompt && t.aiPrompt.toLowerCase().includes(q)) ||
      (t.aiTool && t.aiTool.toLowerCase().includes(q))
  );
  const matchedVideoTracks = matchedTracks.filter(
    (t) => t.mediaType === 'video' || t.mediaType === 'both' || Boolean(t.videoUrl)
  );
  const matchedPromptTracks = matchedTracks.filter((t) => Boolean(t.aiPrompt));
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

      {/* Recent Search History */}
      {recentQueries.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap">
          <span className="inline-flex items-center gap-1 text-xs text-[#aaaaaa]">
            <History className="w-3.5 h-3.5" />
            최근 검색:
          </span>
          {recentQueries.map((rq) => (
            <button
              key={rq}
              type="button"
              onClick={() => onSelectQuery?.(rq)}
              className="px-2.5 py-1 rounded-full bg-white/[0.08] hover:bg-white/[0.16] text-xs text-white/90 cursor-pointer"
            >
              {rq}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              void apiClearSearchHistory();
              setRecentQueries([]);
            }}
            className="inline-flex items-center gap-1 text-[11px] text-[#aaaaaa] hover:text-white ml-1 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" />
            지우기
          </button>
        </div>
      )}

      {/* Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {(['전체', '노래', '뮤직비디오', 'AI 프롬프트', '아티스트'] as SearchFilter[]).map(
          (tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setFilter(tab)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                filter === tab
                  ? 'bg-white text-black border-white'
                  : 'bg-white/[0.10] text-white border-white/[0.08] hover:bg-white/[0.18]'
              }`}
            >
              {tab}
            </button>
          )
        )}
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

          {(filter === '전체' || filter === '노래' || filter === '뮤직비디오' || filter === 'AI 프롬프트') &&
            (filter === '뮤직비디오'
              ? matchedVideoTracks
              : filter === 'AI 프롬프트'
                ? matchedPromptTracks
                : matchedTracks
            ).length > 0 && (
            <section>
              <h2 className="text-lg font-bold text-white mb-3 flex items-center gap-2">
                {filter === 'AI 프롬프트' && <Sparkles className="w-4 h-4 text-[#fbbf24]" />}
                <span>
                  {filter === '뮤직비디오'
                    ? '뮤직비디오'
                    : filter === 'AI 프롬프트'
                      ? 'AI 프롬프트 일치 트랙'
                      : '노래'}
                </span>
              </h2>
              <div className="space-y-1">
                {(filter === '뮤직비디오'
                  ? matchedVideoTracks
                  : filter === 'AI 프롬프트'
                    ? matchedPromptTracks
                    : matchedTracks
                ).map((track) => (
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
                        {track.aiPrompt ? ` • "${track.aiPrompt}"` : ''}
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

          {(filter === '전체' || filter === '아티스트') && matchedArtists.length > 0 && (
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
