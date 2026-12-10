import React from 'react';
import { Play, ListPlus, ThumbsUp, Sparkles, Upload, Copy, Wand2 } from 'lucide-react';
import type { Album, Artist, DetailView, MoodFilter, Playlist, Track } from '../types/music';
import { MOOD_FILTERS } from '../data/catalog';
import { Artwork } from './Artwork';
import { TrackActionMenu } from './TrackActionMenu';

interface HomeViewProps {
  selectedMood: MoodFilter;
  onSelectMood: (mood: MoodFilter) => void;
  tracks: Track[];
  recentlyPlayedTracks: Track[];
  recommendedTracks?: Track[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
  currentTrackId: string | null;
  isPlaying: boolean;
  likedIds: Set<string>;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onPlayAlbum: (album: Album) => void;
  onOpenDetail: (detail: DetailView) => void;
  onToggleLike: (trackId: string) => void;
  onAddToPlaylist: (track: Track) => void;
  onOpenUpload: () => void;
  onCopyPrompt: (prompt: string) => void;
  onRemixPrompt: (track: Track) => void;
  onPlayNextInQueue: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onShareTrack: (track: Track) => void;
  onReportTrack?: (track: Track) => void;
  onBlockCreator?: (artist: string) => void;
  hasMoreTracks?: boolean;
  loadingMoreTracks?: boolean;
  onLoadMoreTracks?: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  selectedMood,
  onSelectMood,
  tracks,
  recentlyPlayedTracks,
  recommendedTracks = [],
  albums,
  artists,
  playlists,
  currentTrackId,
  isPlaying,
  likedIds,
  onPlayTrack,
  onPlayPlaylist,
  onPlayAlbum,
  onOpenDetail,
  onToggleLike,
  onAddToPlaylist,
  onOpenUpload,
  onCopyPrompt,
  onRemixPrompt,
  onPlayNextInQueue,
  onAddToQueue,
  onShareTrack,
  onReportTrack,
  onBlockCreator,
  hasMoreTracks = false,
  loadingMoreTracks = false,
  onLoadMoreTracks,
}) => {
  const filteredTracks =
    selectedMood === '전체'
      ? tracks
      : tracks.filter((t) => t.moods.includes(selectedMood));

  const aiShowcaseTracks = filteredTracks.filter((t) => t.isAiGenerated).slice(0, 4);
  const quickPicks = filteredTracks.slice(0, 12);
  const listenAgain = (
    selectedMood === '전체' && recentlyPlayedTracks.length > 0
      ? recentlyPlayedTracks
      : filteredTracks
  ).slice(0, 6);

  return (
    <div className="pb-12">
      {/* Ambient Header Gradient */}
      <div className="px-6 md:px-10 pt-5 pb-4 bg-gradient-to-b from-[#251313]/55 via-[#030303]/40 to-transparent">
        {/* Mood Filter Chips */}
        <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar pb-2">
          {MOOD_FILTERS.map((mood) => {
            const active = selectedMood === mood;
            return (
              <button
                key={mood}
                type="button"
                onClick={() => onSelectMood(mood)}
                className={`px-3.5 py-1.5 rounded-lg text-sm font-medium whitespace-nowrap transition-colors cursor-pointer border ${
                  active
                    ? 'bg-white text-black border-white'
                    : 'bg-white/[0.10] text-white/90 border-white/[0.08] hover:bg-white/[0.18]'
                }`}
              >
                {mood}
              </button>
            );
          })}
        </div>
      </div>

      <div className="px-6 md:px-10 space-y-10">
        {/* AI Creator Showcase Banner */}
        {aiShowcaseTracks.length > 0 && (
          <section className="p-4 md:p-5 rounded-2xl bg-gradient-to-r from-[#281319] via-[#171721] to-[#121c24] border border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3 md:mb-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#ff6b63]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>AI CREATOR SHOWCASE</span>
                </div>
                <h2 className="text-lg md:text-xl font-bold text-white mt-0.5">
                  AI 크리에이터 인기 트랙 & 프롬프트 자랑하기
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenUpload}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 md:px-4 md:py-2 rounded-full bg-[#ff4e45] hover:bg-[#ff3b30] text-xs font-bold text-white transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>내 AI 음악 올리고 수익 받기</span>
              </button>
            </div>

            <div className="flex md:grid md:grid-cols-2 gap-3 overflow-x-auto snap-x snap-mandatory no-scrollbar pb-1 md:pb-0">
              {aiShowcaseTracks.map((track) => {
                const active = currentTrackId === track.id;
                return (
                  <div
                    key={track.id}
                    className="min-w-[82%] sm:min-w-[60%] md:min-w-0 snap-start flex items-start gap-3 p-3 rounded-xl bg-black/35 hover:bg-black/50 border border-white/[0.06] transition-colors group"
                  >
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, aiShowcaseTracks)}
                      className="relative shrink-0 cursor-pointer"
                    >
                      <Artwork
                        accentColor={track.accentColor}
                        secondaryColor={track.secondaryColor}
                        pattern={track.artPattern}
                        imageUrl={track.thumbnailUrl}
                        size="md"
                        isPlaying={active && isPlaying}
                      />
                      {!(active && isPlaying) && (
                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded transition-opacity">
                          <Play className="w-5 h-5 fill-white text-white ml-0.5" />
                        </div>
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track, aiShowcaseTracks)}
                          className="text-sm font-bold text-white truncate hover:underline cursor-pointer"
                        >
                          {track.title}
                        </button>
                        {track.aiTool && (
                          <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-semibold text-[#fbbf24] shrink-0">
                            {track.aiTool}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-[#aaaaaa] mt-0.5">
                        {track.artist} • {track.plays}
                      </div>
                      {track.aiPrompt && (
                        <div className="mt-2 flex items-center justify-between gap-2 bg-white/[0.05] rounded-md px-2.5 py-1.5">
                          <p className="text-[11px] text-[#d4d4d4] truncate">
                            Prompt: {track.aiPrompt}
                          </p>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onRemixPrompt(track)}
                              className="px-2 py-0.5 rounded bg-[#ff4e45]/20 hover:bg-[#ff4e45]/35 text-[10px] font-semibold text-[#ff8a84] inline-flex items-center gap-1 cursor-pointer"
                              title="이 프롬프트로 새 곡 만들기 (원작자 10% 로열티)"
                            >
                              <Wand2 className="w-3 h-3" />
                              <span>리믹스</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onCopyPrompt(track.aiPrompt!)}
                              className="p-1 rounded hover:bg-white/10 text-[#aaaaaa] hover:text-white cursor-pointer"
                              title="프롬프트 복사"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 1: 다시 듣기 / 지금 주목받는 음악 */}
        <section>
          <div className="flex items-end justify-between mb-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#aaaaaa] font-medium">
                {selectedMood === '전체' && recentlyPlayedTracks.length > 0
                  ? '내 재생 기록'
                  : 'MUSICFOX 추천'}
              </p>
              <h2 className="text-2xl font-bold text-white mt-0.5">
                {selectedMood === '전체' && recentlyPlayedTracks.length > 0
                  ? '다시 듣기'
                  : '지금 주목받는 음악'}
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {listenAgain.map((track) => {
              const active = currentTrackId === track.id;
              return (
                <div key={track.id} className="group">
                  <div
                    onClick={() => onPlayTrack(track, filteredTracks)}
                    className="relative aspect-square rounded-lg overflow-hidden cursor-pointer shadow-md"
                  >
                    <Artwork
                      accentColor={track.accentColor}
                      secondaryColor={track.secondaryColor}
                      pattern={track.artPattern}
                      imageUrl={track.thumbnailUrl}
                      size="full"
                      rounded="lg"
                      isPlaying={active && isPlaying}
                    />
                    <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-end justify-end p-3">
                      <span className="w-10 h-10 rounded-full bg-black/75 backdrop-blur-sm text-white flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all hover:scale-105">
                        <Play className="w-5 h-5 fill-white ml-0.5" />
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, filteredTracks)}
                    className="mt-2.5 text-sm font-medium text-white truncate block hover:underline text-left w-full cursor-pointer"
                  >
                    {track.title}
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDetail({ kind: 'artist', id: track.artistId })}
                    className="text-xs text-[#aaaaaa] truncate block hover:text-white hover:underline text-left w-full cursor-pointer mt-0.5"
                  >
                    {track.artist} • {track.plays}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 1.5: 맞춤 추천 (Personalized Recommendations) */}
        {recommendedTracks.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-4">
              <div>
                <p className="text-xs uppercase tracking-wider text-[#ff6b63] font-medium">
                  PERSONALIZED FOR YOU
                </p>
                <h2 className="text-2xl font-bold text-white">회원님을 위한 맞춤 추천</h2>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
              {recommendedTracks.slice(0, 6).map((track) => {
                const active = currentTrackId === track.id;
                return (
                  <div key={`rec-${track.id}`} className="group">
                    <div
                      onClick={() => onPlayTrack(track, recommendedTracks)}
                      className="relative aspect-square rounded-lg overflow-hidden cursor-pointer shadow-md"
                    >
                      <Artwork
                        accentColor={track.accentColor}
                        secondaryColor={track.secondaryColor}
                        pattern={track.artPattern}
                        imageUrl={track.thumbnailUrl}
                        size="full"
                        rounded="lg"
                        isPlaying={active && isPlaying}
                      />
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-end justify-end p-3">
                        <span className="w-10 h-10 rounded-full bg-black/75 backdrop-blur-sm text-white flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all hover:scale-105">
                          <Play className="w-5 h-5 fill-white ml-0.5" />
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, recommendedTracks)}
                      className="mt-2.5 text-sm font-medium text-white truncate block hover:underline text-left w-full cursor-pointer"
                    >
                      {track.title}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDetail({ kind: 'artist', id: track.artistId })}
                      className="text-xs text-[#aaaaaa] truncate block hover:text-white hover:underline text-left w-full cursor-pointer mt-0.5"
                    >
                      {track.artist} • {track.genre}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Section 2: 빠른 선곡 (Quick Picks) */}
        <section>
          <div className="flex items-center justify-between mb-4">
            <div>
              <p className="text-xs uppercase tracking-wider text-[#aaaaaa] font-medium">
                이 노래로 라디오 시작
              </p>
              <h2 className="text-2xl font-bold text-white mt-0.5">빠른 선곡</h2>
            </div>
            <button
              type="button"
              onClick={() => quickPicks.length > 0 && onPlayTrack(quickPicks[0], quickPicks)}
              className="px-4 py-1.5 rounded-full border border-white/20 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              모두 재생
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-1.5">
            {quickPicks.map((track) => {
              const active = currentTrackId === track.id;
              const liked = likedIds.has(track.id);
              return (
                <div
                  key={track.id}
                  className={`group flex items-center gap-3 p-2 rounded-lg transition-colors ${
                    active ? 'bg-white/[0.12]' : 'hover:bg-white/[0.08]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, quickPicks)}
                    className="relative shrink-0 cursor-pointer"
                  >
                    <Artwork
                      accentColor={track.accentColor}
                      secondaryColor={track.secondaryColor}
                      pattern={track.artPattern}
                      imageUrl={track.thumbnailUrl}
                      size="sm"
                      isPlaying={active && isPlaying}
                    />
                    {!(active && isPlaying) && (
                      <div className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded transition-opacity">
                        <Play className="w-5 h-5 fill-white text-white ml-0.5" />
                      </div>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, quickPicks)}
                      className="text-sm font-medium text-white truncate block text-left w-full cursor-pointer"
                    >
                      {track.title}
                    </button>
                    <div className="text-xs text-[#aaaaaa] truncate flex items-center gap-1 mt-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenDetail({ kind: 'artist', id: track.artistId })}
                        className="hover:text-white hover:underline truncate cursor-pointer"
                      >
                        {track.artist}
                      </button>
                      <span>•</span>
                      <button
                        type="button"
                        onClick={() => onOpenDetail({ kind: 'album', id: track.albumId })}
                        className="hover:text-white hover:underline truncate cursor-pointer"
                      >
                        {track.album}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLike(track.id)}
                      className={`p-1.5 rounded-full hover:bg-white/15 cursor-pointer ${
                        liked ? 'text-white' : 'text-[#aaaaaa]'
                      }`}
                      title="좋아요"
                    >
                      <ThumbsUp className={`w-4 h-4 ${liked ? 'fill-white' : ''}`} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onAddToPlaylist(track)}
                      className="p-1.5 rounded-full hover:bg-white/15 text-[#aaaaaa] hover:text-white cursor-pointer"
                      title="재생목록에 저장"
                    >
                      <ListPlus className="w-4 h-4" />
                    </button>
                    <TrackActionMenu
                      track={track}
                      onPlayNext={onPlayNextInQueue}
                      onAddToQueue={onAddToQueue}
                      onAddToPlaylist={onAddToPlaylist}
                      onShare={onShareTrack}
                      onReport={onReportTrack}
                      onBlockCreator={onBlockCreator}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Section 3: 추천 재생목록 */}
        <section>
          <h2 className="text-2xl font-bold text-white mb-4">추천 재생목록</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
            {playlists.map((pl) => (
              <div key={pl.id} className="group">
                <div
                  onClick={() => onOpenDetail({ kind: 'playlist', id: pl.id })}
                  className="relative aspect-square rounded-lg overflow-hidden cursor-pointer shadow-md"
                >
                  <Artwork
                    accentColor={pl.accentColor}
                    secondaryColor={pl.secondaryColor}
                    pattern="waves"
                    size="full"
                    rounded="lg"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-end justify-end p-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayPlaylist(pl);
                      }}
                      className="w-11 h-11 rounded-full bg-black/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all hover:scale-105 cursor-pointer"
                      title="재생"
                    >
                      <Play className="w-5 h-5 fill-white ml-0.5" />
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDetail({ kind: 'playlist', id: pl.id })}
                  className="mt-2.5 text-sm font-medium text-white truncate block hover:underline text-left w-full cursor-pointer"
                >
                  {pl.title}
                </button>
                <p className="text-xs text-[#aaaaaa] line-clamp-2 mt-0.5">
                  {pl.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 4: 추천 앨범 & 싱글 */}
        <section>
          <h2 className="text-2xl font-bold text-white mb-4">새 앨범 및 싱글</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {albums.map((alb) => (
              <div key={alb.id} className="group">
                <div
                  onClick={() => onOpenDetail({ kind: 'album', id: alb.id })}
                  className="relative aspect-square rounded-lg overflow-hidden cursor-pointer shadow-md"
                >
                  <Artwork
                    accentColor={alb.accentColor}
                    secondaryColor={alb.secondaryColor}
                    pattern={alb.artPattern}
                    size="full"
                    rounded="lg"
                  />
                  <div className="absolute inset-0 bg-black/0 group-hover:bg-black/40 transition-colors flex items-end justify-end p-3">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onPlayAlbum(alb);
                      }}
                      className="w-10 h-10 rounded-full bg-black/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 translate-y-1 group-hover:translate-y-0 transition-all hover:scale-105 cursor-pointer"
                      title="앨범 재생"
                    >
                      <Play className="w-4 h-4 fill-white ml-0.5" />
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenDetail({ kind: 'album', id: alb.id })}
                  className="mt-2.5 text-sm font-medium text-white truncate block hover:underline text-left w-full cursor-pointer"
                >
                  {alb.title}
                </button>
                <p className="text-xs text-[#aaaaaa] truncate mt-0.5">
                  {alb.type} • {alb.artist}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 5: 인기 아티스트 */}
        <section>
          <h2 className="text-2xl font-bold text-white mb-4">주목할 만한 아티스트</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-5">
            {artists.map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => onOpenDetail({ kind: 'artist', id: artist.id })}
                className="group flex flex-col items-center text-center cursor-pointer"
              >
                <div className="w-32 h-32 rounded-full overflow-hidden ring-1 ring-white/10 group-hover:ring-white/30 transition-all shadow-lg">
                  <Artwork
                    accentColor={artist.accentColor}
                    secondaryColor={artist.secondaryColor}
                    pattern="minimal"
                    size="full"
                    rounded="full"
                  />
                </div>
                <div className="mt-3 text-sm font-medium text-white group-hover:underline truncate w-full">
                  {artist.name}
                </div>
                <div className="text-xs text-[#aaaaaa] mt-0.5">{artist.subscribers}</div>
              </button>
            ))}
          </div>
        </section>

        {hasMoreTracks && onLoadMoreTracks && (
          <div className="flex justify-center pt-2">
            <button
              type="button"
              disabled={loadingMoreTracks}
              onClick={onLoadMoreTracks}
              className="px-6 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-sm font-semibold text-white border border-white/15 transition-colors disabled:opacity-50 cursor-pointer"
            >
              {loadingMoreTracks ? '불러오는 중...' : '공개 트랙 더 보기'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
