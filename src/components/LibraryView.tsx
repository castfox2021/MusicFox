import React, { useState } from 'react';
import { Play, Plus, ThumbsUp } from 'lucide-react';
import type { Album, Artist, DetailView, Playlist, Track } from '../types/music';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/format';

interface LibraryViewProps {
  playlists: Playlist[];
  likedTracks: Track[];
  recentlyPlayedTracks: Track[];
  savedAlbums: Album[];
  followedArtists: Artist[];
  onOpenDetail: (detail: DetailView) => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onCreatePlaylist: () => void;
}

type LibFilter = '재생목록' | '노래' | '앨범' | '아티스트' | '최근 기록';

export const LibraryView: React.FC<LibraryViewProps> = ({
  playlists,
  likedTracks,
  recentlyPlayedTracks,
  savedAlbums,
  followedArtists,
  onOpenDetail,
  onPlayPlaylist,
  onPlayTrack,
  onCreatePlaylist,
}) => {
  const [filter, setFilter] = useState<LibFilter>('재생목록');

  return (
    <div className="px-6 md:px-10 py-6 space-y-6 pb-14">
      {/* Filter Chips */}
      <div className="flex items-center gap-2.5 overflow-x-auto no-scrollbar">
        {(['재생목록', '노래', '앨범', '아티스트', '최근 기록'] as LibFilter[]).map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setFilter(tab)}
            className={`px-4 py-1.5 rounded-lg text-sm font-medium border transition-colors cursor-pointer ${
              filter === tab
                ? 'bg-white text-black border-white'
                : 'bg-white/[0.10] text-white border-white/[0.08] hover:bg-white/[0.18]'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {filter === '재생목록' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
          {/* New Playlist Tile */}
          <button
            type="button"
            onClick={onCreatePlaylist}
            className="group flex flex-col text-left cursor-pointer"
          >
            <div className="aspect-square rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-dashed border-white/20 flex items-center justify-center transition-colors">
              <Plus className="w-12 h-12 text-[#aaaaaa] group-hover:text-white transition-colors" />
            </div>
            <span className="mt-2.5 text-sm font-medium text-white">새 재생목록</span>
          </button>

          {/* Liked Music Card */}
          <div className="group">
            <div
              onClick={() => onOpenDetail({ kind: 'liked' })}
              className="relative aspect-square rounded-lg overflow-hidden cursor-pointer bg-gradient-to-br from-[#3b1d82] to-[#ff4e45] flex items-center justify-center shadow-md"
            >
              <ThumbsUp className="w-16 h-16 text-white fill-white/90" />
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (likedTracks[0]) onPlayTrack(likedTracks[0], likedTracks);
                }}
                className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-black/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
              >
                <Play className="w-4 h-4 fill-white ml-0.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => onOpenDetail({ kind: 'liked' })}
              className="mt-2.5 text-sm font-medium text-white truncate block hover:underline text-left w-full cursor-pointer"
            >
              좋아요 표시한 음악
            </button>
            <p className="text-xs text-[#aaaaaa] mt-0.5">자동 재생목록 • {likedTracks.length}곡</p>
          </div>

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
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayPlaylist(pl);
                  }}
                  className="absolute bottom-3 right-3 w-10 h-10 rounded-full bg-black/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-white ml-0.5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => onOpenDetail({ kind: 'playlist', id: pl.id })}
                className="mt-2.5 text-sm font-medium text-white truncate block hover:underline text-left w-full cursor-pointer"
              >
                {pl.title}
              </button>
              <p className="text-xs text-[#aaaaaa] mt-0.5">
                {pl.creator} • {pl.trackIds.length}곡
              </p>
            </div>
          ))}
        </div>
      )}

      {filter === '노래' && (
        <div className="space-y-1">
          {likedTracks.length === 0 ? (
            <p className="text-sm text-[#aaaaaa] py-8">
              좋아요 표시한 노래가 없습니다. 마음에 드는 곡에 좋아요(👍)를 눌러보세요.
            </p>
          ) : (
            likedTracks.map((track) => (
              <button
                key={track.id}
                type="button"
                onClick={() => onPlayTrack(track, likedTracks)}
                className="w-full flex items-center gap-3.5 p-2.5 rounded-lg hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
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
            ))
          )}
        </div>
      )}

      {filter === '앨범' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-5">
          {savedAlbums.map((alb) => (
            <div key={alb.id} className="group">
              <div
                onClick={() => onOpenDetail({ kind: 'album', id: alb.id })}
                className="aspect-square rounded-lg overflow-hidden cursor-pointer"
              >
                <Artwork
                  accentColor={alb.accentColor}
                  secondaryColor={alb.secondaryColor}
                  pattern={alb.artPattern}
                  size="full"
                  rounded="lg"
                />
              </div>
              <button
                type="button"
                onClick={() => onOpenDetail({ kind: 'album', id: alb.id })}
                className="mt-2.5 text-sm font-medium text-white truncate block hover:underline text-left w-full cursor-pointer"
              >
                {alb.title}
              </button>
              <p className="text-xs text-[#aaaaaa] truncate">{alb.artist}</p>
            </div>
          ))}
        </div>
      )}

      {filter === '아티스트' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-5">
          {followedArtists.length === 0 ? (
            <p className="col-span-full text-sm text-[#aaaaaa] py-8">
              구독 중인 아티스트가 없습니다. 아티스트 페이지에서 구독을 눌러보세요.
            </p>
          ) : (
            followedArtists.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => onOpenDetail({ kind: 'artist', id: art.id })}
                className="flex flex-col items-center text-center cursor-pointer group"
              >
                <div className="w-32 h-32 rounded-full overflow-hidden ring-1 ring-white/15">
                  <Artwork
                    accentColor={art.accentColor}
                    secondaryColor={art.secondaryColor}
                    pattern="minimal"
                    size="full"
                    rounded="full"
                  />
                </div>
                <div className="mt-3 text-sm font-medium text-white group-hover:underline">
                  {art.name}
                </div>
                <div className="text-xs text-[#aaaaaa]">{art.subscribers}</div>
              </button>
            ))
          )}
        </div>
      )}

      {filter === '최근 기록' && (
        <div className="space-y-1">
          {recentlyPlayedTracks.map((track) => (
            <button
              key={track.id}
              type="button"
              onClick={() => onPlayTrack(track, recentlyPlayedTracks)}
              className="w-full flex items-center gap-3.5 p-2.5 rounded-lg hover:bg-white/[0.08] text-left transition-colors cursor-pointer"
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
      )}
    </div>
  );
};
