import React, { useEffect, useState } from 'react';
import { X, Plus, Check } from 'lucide-react';
import type { Playlist, Track } from '../types/music';
import { Artwork } from './Artwork';

interface CreatePlaylistModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreate: (title: string, description: string) => void;
}

export const CreatePlaylistModal: React.FC<CreatePlaylistModalProps> = ({
  isOpen,
  onClose,
  onCreate,
}) => {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    onCreate(title.trim(), description.trim());
    setTitle('');
    setDescription('');
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="새 재생목록"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md bg-[#212121] rounded-xl border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h3 className="text-lg font-bold text-white">새 재생목록</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/10 text-[#aaaaaa] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-xs text-[#aaaaaa] mb-1.5">제목</label>
            <input
              type="text"
              autoFocus
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="나만의 플레이리스트"
              className="w-full bg-transparent border-b border-white/25 focus:border-white py-2 text-sm text-white focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs text-[#aaaaaa] mb-1.5">설명 (선택)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="재생목록에 대한 설명을 입력하세요"
              className="w-full bg-transparent border-b border-white/25 focus:border-white py-2 text-sm text-white focus:outline-none"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full text-sm font-medium text-[#aaaaaa] hover:text-white hover:bg-white/10 cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-full bg-white text-black text-sm font-semibold hover:bg-white/90 cursor-pointer"
            >
              만들기
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AddToPlaylistModalProps {
  track: Track | null;
  playlists: Playlist[];
  onClose: () => void;
  onAddTrack: (playlistId: string, trackId: string) => void;
  onOpenCreatePlaylist: () => void;
}

export const AddToPlaylistModal: React.FC<AddToPlaylistModalProps> = ({
  track,
  playlists,
  onClose,
  onAddTrack,
  onOpenCreatePlaylist,
}) => {
  useEffect(() => {
    if (!track) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [track, onClose]);

  if (!track) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="재생목록에 저장"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-sm bg-[#212121] rounded-xl border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
          <h3 className="text-base font-bold text-white">재생목록에 저장</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-full hover:bg-white/10 text-[#aaaaaa] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto p-2">
          {playlists.map((pl) => {
            const exists = pl.trackIds.includes(track.id);
            return (
              <button
                key={pl.id}
                type="button"
                onClick={() => {
                  onAddTrack(pl.id, track.id);
                  onClose();
                }}
                className="w-full flex items-center gap-3 p-2.5 rounded-lg hover:bg-white/10 text-left transition-colors cursor-pointer"
              >
                <Artwork
                  accentColor={pl.accentColor}
                  secondaryColor={pl.secondaryColor}
                  pattern="waves"
                  size="xs"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-white truncate">{pl.title}</div>
                  <div className="text-xs text-[#aaaaaa]">{pl.trackIds.length}곡</div>
                </div>
                {exists && <Check className="w-4 h-4 text-[#3ea6ff] shrink-0" />}
              </button>
            );
          })}
        </div>

        <div className="p-3 border-t border-white/10">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenCreatePlaylist();
            }}
            className="w-full py-2 rounded-full bg-white/10 hover:bg-white/15 text-sm font-medium text-white flex items-center justify-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>새 재생목록</span>
          </button>
        </div>
      </div>
    </div>
  );
};
