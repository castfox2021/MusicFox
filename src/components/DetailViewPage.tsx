import React from 'react';
import { ArrowLeft, Play, Shuffle, ThumbsUp, ListPlus, Trash2 } from 'lucide-react';
import type { Album, Artist, DetailView, Playlist, Track } from '../types/music';
import { Artwork } from './Artwork';
import { formatTime } from '../utils/format';
import { TrackActionMenu } from './TrackActionMenu';

interface DetailViewPageProps {
  detail: DetailView;
  tracks: Track[];
  albums: Album[];
  artists: Artist[];
  playlists: Playlist[];
  likedIds: Set<string>;
  subscribedArtistIds: Set<string>;
  currentTrackId: string | null;
  isPlaying: boolean;
  onBack: () => void;
  onPlayTrack: (track: Track, queue?: Track[]) => void;
  onShufflePlay: (queue: Track[]) => void;
  onToggleLike: (trackId: string) => void;
  onToggleSubscribeArtist: (artistId: string) => void;
  onAddToPlaylist: (track: Track) => void;
  onRemoveFromPlaylist: (playlistId: string, trackId: string) => void;
  onDeletePlaylist?: (playlistId: string) => void;
  onOpenDetail: (detail: DetailView) => void;
  onPlayNextInQueue: (track: Track) => void;
  onAddToQueue: (track: Track) => void;
  onShareTrack: (track: Track) => void;
  onReportTrack?: (track: Track) => void;
}

export const DetailViewPage: React.FC<DetailViewPageProps> = ({
  detail,
  tracks,
  albums,
  artists,
  playlists,
  likedIds,
  subscribedArtistIds,
  currentTrackId,
  isPlaying,
  onBack,
  onPlayTrack,
  onShufflePlay,
  onToggleLike,
  onToggleSubscribeArtist,
  onAddToPlaylist,
  onRemoveFromPlaylist,
  onDeletePlaylist,
  onOpenDetail,
  onPlayNextInQueue,
  onAddToQueue,
  onShareTrack,
  onReportTrack,
}) => {
  let title = '';
  let subtitle = '';
  let description = '';
  let accentColor = '#ff4e45';
  let secondaryColor = '#212121';
  let pattern: Track['artPattern'] = 'fox';
  let isArtist = false;
  let itemTracks: Track[] = [];
  let editablePlaylistId: string | null = null;

  let notFoundLabel: string | null = null;

  if (detail.kind === 'liked') {
    title = '좋아요 표시한 음악';
    subtitle = '자동 재생목록';
    description = '내가 좋아요(👍)를 누른 모든 노래가 여기에 모입니다.';
    accentColor = '#ff4e45';
    secondaryColor = '#3b1d82';
    itemTracks = tracks.filter((t) => likedIds.has(t.id));
  } else if (detail.kind === 'album') {
    const album = albums.find((a) => a.id === detail.id);
    if (!album) {
      notFoundLabel = '앨범 정보를 찾을 수 없습니다.';
    } else {
      title = album.title;
      subtitle = `${album.type} • ${album.artist} • ${album.year}`;
      accentColor = album.accentColor;
      secondaryColor = album.secondaryColor;
      pattern = album.artPattern;
      itemTracks = tracks.filter((t) => album.trackIds.includes(t.id));
    }
  } else if (detail.kind === 'playlist') {
    const pl = playlists.find((p) => p.id === detail.id);
    if (!pl) {
      notFoundLabel = '재생목록을 찾을 수 없습니다.';
    } else {
      title = pl.title;
      subtitle = `재생목록 • ${pl.creator}`;
      description = pl.description;
      accentColor = pl.accentColor;
      secondaryColor = pl.secondaryColor;
      pattern = 'waves';
      itemTracks = pl.trackIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t));
      if (pl.isUserCreated) {
        editablePlaylistId = pl.id;
      }
    }
  } else if (detail.kind === 'artist') {
    const artist = artists.find((a) => a.id === detail.id);
    if (!artist) {
      notFoundLabel = '아티스트 정보를 찾을 수 없습니다.';
    } else {
      isArtist = true;
      title = artist.name;
      subtitle = `${artist.genre} • ${artist.subscribers}`;
      description = artist.bio;
      accentColor = artist.accentColor;
      secondaryColor = artist.secondaryColor;
      pattern = 'minimal';
      itemTracks = tracks.filter((t) => t.artistId === artist.id);
    }
  }

  if (notFoundLabel) {
    return (
      <div className="px-6 md:px-10 py-10 max-w-xl">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm text-[#aaaaaa] hover:text-white mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>뒤로 가기</span>
        </button>
        <div className="rounded-2xl border border-white/10 bg-[#141414] p-6 text-sm text-[#aaaaaa]">
          {notFoundLabel}
        </div>
      </div>
    );
  }

  return (
    <div className="pb-14">
      <div
        className="px-6 md:px-10 pt-5 pb-8"
        style={{
          background: `linear-gradient(180deg, ${accentColor}38 0%, #030303 100%)`,
        }}
      >
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm text-[#aaaaaa] hover:text-white mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>뒤로</span>
        </button>

        <div className="flex flex-col sm:flex-row items-center sm:items-end gap-7">
          <div className="w-44 h-44 sm:w-52 sm:h-52 shrink-0 shadow-2xl">
            <Artwork
              accentColor={accentColor}
              secondaryColor={secondaryColor}
              pattern={pattern}
              size="full"
              rounded={isArtist ? 'full' : 'lg'}
            />
          </div>

          <div className="text-center sm:text-left min-w-0 flex-1">
            <p className="text-xs font-medium text-[#aaaaaa] uppercase tracking-wider">
              {subtitle}
            </p>
            <h1 className="text-3xl sm:text-4xl font-black text-white mt-1.5 truncate">
              {title}
            </h1>
            {description && (
              <p className="text-sm text-[#cccccc] mt-2 max-w-2xl">{description}</p>
            )}
            <p className="text-xs text-[#aaaaaa] mt-2">{itemTracks.length}곡</p>

            <div className="flex items-center justify-center sm:justify-start gap-3 mt-5">
              <button
                type="button"
                disabled={itemTracks.length === 0}
                onClick={() => itemTracks[0] && onPlayTrack(itemTracks[0], itemTracks)}
                className="px-6 py-2.5 rounded-full bg-white text-black font-semibold text-sm flex items-center gap-2 hover:scale-105 transition-transform disabled:opacity-40 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-black ml-0.5" />
                <span>재생</span>
              </button>
              <button
                type="button"
                disabled={itemTracks.length === 0}
                onClick={() => onShufflePlay(itemTracks)}
                className="px-5 py-2.5 rounded-full border border-white/25 text-white font-medium text-sm flex items-center gap-2 hover:bg-white/10 transition-colors disabled:opacity-40 cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                <span>셔플</span>
              </button>
              {detail.kind === 'artist' && (
                <button
                  type="button"
                  onClick={() => onToggleSubscribeArtist(detail.id)}
                  className={`px-5 py-2.5 rounded-full text-sm font-semibold transition-colors cursor-pointer ${
                    subscribedArtistIds.has(detail.id)
                      ? 'bg-white/15 text-white border border-white/25'
                      : 'bg-[#ff4e45] text-white hover:bg-[#ff3b30]'
                  }`}
                >
                  {subscribedArtistIds.has(detail.id) ? '구독중' : '구독'}
                </button>
              )}
              {editablePlaylistId && onDeletePlaylist && (
                <button
                  type="button"
                  onClick={() => onDeletePlaylist(editablePlaylistId)}
                  className="px-4 py-2.5 rounded-full border border-red-400/30 text-red-300 hover:bg-red-500/15 text-sm font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>삭제</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Track List */}
      <div className="px-6 md:px-10 mt-2">
        {itemTracks.length === 0 ? (
          <div className="py-12 text-center text-sm text-[#aaaaaa]">
            아직 추가된 곡이 없습니다.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {itemTracks.map((track, idx) => {
              const active = currentTrackId === track.id;
              const liked = likedIds.has(track.id);
              return (
                <div
                  key={`${track.id}-${idx}`}
                  className={`group flex items-center gap-4 py-2.5 px-3 rounded-lg transition-colors ${
                    active ? 'bg-white/[0.10]' : 'hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="w-6 text-center text-xs text-[#aaaaaa] tabular-nums">
                    {idx + 1}
                  </span>

                  <button
                    type="button"
                    onClick={() => onPlayTrack(track, itemTracks)}
                    className="relative shrink-0 cursor-pointer"
                  >
                    <Artwork
                      accentColor={track.accentColor}
                      secondaryColor={track.secondaryColor}
                      pattern={track.artPattern}
                      size="xs"
                      isPlaying={active && isPlaying}
                    />
                    {!(active && isPlaying) && (
                      <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center rounded transition-opacity">
                        <Play className="w-4 h-4 fill-white text-white ml-0.5" />
                      </div>
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => onPlayTrack(track, itemTracks)}
                      className="text-sm font-medium text-white truncate block text-left w-full cursor-pointer"
                    >
                      {track.title}
                    </button>
                    <div className="text-xs text-[#aaaaaa] truncate flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenDetail({ kind: 'artist', id: track.artistId })}
                        className="hover:text-white hover:underline cursor-pointer"
                      >
                        {track.artist}
                      </button>
                      <span>•</span>
                      <button
                        type="button"
                        onClick={() => onOpenDetail({ kind: 'album', id: track.albumId })}
                        className="hover:text-white hover:underline cursor-pointer"
                      >
                        {track.album}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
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
                    />
                    {editablePlaylistId && (
                      <button
                        type="button"
                        onClick={() => onRemoveFromPlaylist(editablePlaylistId, track.id)}
                        className="p-1.5 rounded-full hover:bg-white/15 text-[#aaaaaa] hover:text-[#ff4e45] cursor-pointer"
                        title="재생목록에서 삭제"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <span className="text-xs text-[#aaaaaa] tabular-nums w-10 text-right">
                    {formatTime(track.durationSec)}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
