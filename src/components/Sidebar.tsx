import React from 'react';
import {
  Home,
  PlaySquare,
  Compass,
  Library,
  Plus,
  Play,
  ThumbsUp,
  Pin,
  Coins,
  Upload,
  ShieldCheck,
} from 'lucide-react';
import type { DetailView, NavTab, Playlist } from '../types/music';

interface SidebarProps {
  collapsed: boolean;
  activeTab: NavTab;
  activeDetail: DetailView | null;
  onSelectTab: (tab: NavTab) => void;
  onOpenDetail: (detail: DetailView) => void;
  playlists: Playlist[];
  likedCount: number;
  onCreatePlaylist: () => void;
  onPlayPlaylist: (playlist: Playlist) => void;
  onOpenUpload: () => void;
  onOpenLegal: (kind: 'privacy' | 'terms' | 'copyright') => void;
  canModerate?: boolean;
  onOpenModeration?: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'home', label: '홈', icon: Home },
  { id: 'samples', label: '샘플', icon: PlaySquare },
  { id: 'explore', label: '둘러보기', icon: Compass },
  { id: 'library', label: '보관함', icon: Library },
  { id: 'studio', label: '내 수익', icon: Coins },
];

export const Sidebar: React.FC<SidebarProps> = ({
  collapsed,
  activeTab,
  activeDetail,
  onSelectTab,
  onOpenDetail,
  playlists,
  likedCount,
  onCreatePlaylist,
  onPlayPlaylist,
  onOpenUpload,
  onOpenLegal,
  canModerate = false,
  onOpenModeration,
}) => {
  return (
    <aside
      className={`hidden md:flex bg-[#030303] border-r border-white/[0.08] flex-col shrink-0 transition-all duration-200 select-none ${
        collapsed ? 'w-[72px]' : 'w-[240px]'
      }`}
    >
      {/* Main Navigation */}
      <nav className="px-2 pt-3 space-y-1">
        {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id && !activeDetail;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectTab(id)}
              className={`w-full flex items-center rounded-lg transition-colors cursor-pointer ${
                collapsed
                  ? 'flex-col justify-center py-3 px-1 gap-1'
                  : 'flex-row px-4 py-2.5 gap-5'
              } ${
                isActive
                  ? 'bg-white/[0.12] text-white font-semibold'
                  : 'text-[#aaaaaa] hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              <Icon
                className={`w-5 h-5 shrink-0 ${
                  id === 'studio' ? 'text-[#fbbf24]' : isActive ? 'text-white' : ''
                }`}
              />
              <span className={collapsed ? 'text-[10px]' : 'text-[14px]'}>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Divider */}
      <div className="my-3.5 mx-4 border-t border-white/[0.10]" />

      {/* Action Buttons */}
      <div className="px-3 mb-3 space-y-2">
        <button
          type="button"
          onClick={onOpenUpload}
          className={`w-full flex items-center justify-center gap-2 rounded-full bg-[#ff4e45]/15 hover:bg-[#ff4e45]/25 border border-[#ff4e45]/30 text-[#ff6b63] font-medium transition-colors cursor-pointer ${
            collapsed ? 'h-10 w-10 mx-auto p-0' : 'py-2 px-4 text-sm'
          }`}
          title="AI 음악 올리기"
        >
          <Upload className="w-4 h-4 shrink-0" />
          {!collapsed && <span>AI 음악 올리기</span>}
        </button>

        <button
          type="button"
          onClick={onCreatePlaylist}
          className={`w-full flex items-center justify-center gap-2 rounded-full bg-white/[0.10] hover:bg-white/[0.18] text-white font-medium transition-colors cursor-pointer ${
            collapsed ? 'h-10 w-10 mx-auto p-0' : 'py-2 px-4 text-sm'
          }`}
          title="새 재생목록"
        >
          <Plus className="w-4 h-4 shrink-0" />
          {!collapsed && <span>새 재생목록</span>}
        </button>

        {canModerate && onOpenModeration && (
          <button
            type="button"
            onClick={onOpenModeration}
            className={`w-full flex items-center justify-center gap-2 rounded-full bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 font-medium transition-colors cursor-pointer ${
              collapsed ? 'h-10 w-10 mx-auto p-0' : 'py-2 px-4 text-sm'
            }`}
            title="검수 콘솔"
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            {!collapsed && <span>검수 콘솔</span>}
          </button>
        )}
      </div>

      {/* Playlists List */}
      {!collapsed && (
        <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-0.5">
          <button
            type="button"
            onClick={() => onOpenDetail({ kind: 'liked' })}
            className={`w-full group flex items-center justify-between px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
              activeDetail?.kind === 'liked'
                ? 'bg-white/[0.12] text-white'
                : 'text-[#e5e5e5] hover:bg-white/[0.07]'
            }`}
          >
            <div className="min-w-0 pr-2">
              <div className="text-[13px] font-medium truncate">좋아요 표시한 음악</div>
              <div className="text-[11px] text-[#aaaaaa] flex items-center gap-1 mt-0.5">
                <Pin className="w-3 h-3 text-[#aaaaaa] shrink-0" />
                <span>자동 재생목록 • {likedCount}곡</span>
              </div>
            </div>
            <ThumbsUp className="w-4 h-4 text-[#aaaaaa] shrink-0" />
          </button>

          {playlists.map((pl) => {
            const isSelected = activeDetail?.kind === 'playlist' && activeDetail.id === pl.id;
            return (
              <div
                key={pl.id}
                className={`group flex items-center justify-between px-3 py-2 rounded-lg transition-colors ${
                  isSelected ? 'bg-white/[0.12] text-white' : 'text-[#e5e5e5] hover:bg-white/[0.07]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onOpenDetail({ kind: 'playlist', id: pl.id })}
                  className="min-w-0 flex-1 text-left cursor-pointer pr-2"
                >
                  <div className="text-[13px] font-medium truncate">{pl.title}</div>
                  <div className="text-[11px] text-[#aaaaaa] truncate mt-0.5">
                    {pl.creator} • {pl.trackIds.length}곡
                  </div>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onPlayPlaylist(pl);
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full bg-white text-black hover:scale-105 transition-all cursor-pointer shrink-0"
                  title="재생"
                >
                  <Play className="w-3.5 h-3.5 fill-black ml-0.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {!collapsed && (
        <div className="px-4 py-3 border-t border-white/[0.08] flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#777777]">
          <button
            type="button"
            onClick={() => onOpenLegal('privacy')}
            className="hover:text-white cursor-pointer"
          >
            개인정보처리방침
          </button>
          <span>•</span>
          <button
            type="button"
            onClick={() => onOpenLegal('terms')}
            className="hover:text-white cursor-pointer"
          >
            이용약관
          </button>
          <span>•</span>
          <button
            type="button"
            onClick={() => onOpenLegal('copyright')}
            className="hover:text-white cursor-pointer"
          >
            저작권 정책
          </button>
        </div>
      )}
    </aside>
  );
};
