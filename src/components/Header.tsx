import React, { useState, useRef, useEffect } from 'react';
import { Menu, Search, X, Cast, Upload, Crown, Coins, ShieldCheck } from 'lucide-react';
import type { Track, UserAccount } from '../types/music';
import { Artwork } from './Artwork';
import { audioEngine } from '../audio/audioEngine';

interface HeaderProps {
  onToggleSidebar: () => void;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSearchSubmit: (q: string) => void;
  onLogoClick: () => void;
  tracks: Track[];
  onPlayTrack: (track: Track) => void;
  onNotify: (msg: string) => void;
  user: UserAccount;
  onOpenUpload: () => void;
  onOpenMembership: () => void;
  onOpenStudio: () => void;
  onOpenModeration?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onToggleSidebar,
  searchQuery,
  onSearchChange,
  onSearchSubmit,
  onLogoClick,
  tracks,
  onPlayTrack,
  onNotify,
  user,
  onOpenUpload,
  onOpenMembership,
  onOpenStudio,
  onOpenModeration,
}) => {
  const [focused, setFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const quickResults = searchQuery.trim()
    ? tracks
        .filter(
          (t) =>
            t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
            t.artist.toLowerCase().includes(searchQuery.toLowerCase()) ||
            t.album.toLowerCase().includes(searchQuery.toLowerCase()) ||
            t.genre.toLowerCase().includes(searchQuery.toLowerCase())
        )
        .slice(0, 5)
    : [];

  return (
    <header className="h-14 sm:h-16 px-3 sm:px-4 flex items-center justify-between gap-2 bg-[#030303]/95 backdrop-blur-md border-b border-white/[0.08] z-40 shrink-0">
      {/* Left: Hamburger + MusicFox Logo */}
      <div className="flex items-center gap-2 sm:gap-4 min-w-0 shrink-0">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="hidden md:inline-flex p-2 rounded-full hover:bg-white/10 text-white transition-colors cursor-pointer"
          aria-label="메뉴 토글"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onLogoClick}
          className="flex items-center gap-2 cursor-pointer group"
        >
          <div className="w-7 h-7 rounded-full bg-[#ff0000] flex items-center justify-center shadow-sm group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-white">
              <circle cx="12" cy="12" r="9.5" fill="none" stroke="white" strokeWidth="1.4" opacity="0.85" />
              <polygon points="10,8.2 16.2,12 10,15.8" />
            </svg>
          </div>
          <span className="text-[20px] font-bold tracking-tight text-white flex items-baseline">
            Music<span className="text-[#ff4e45] ml-0.5">Fox</span>
          </span>
        </button>
      </div>

      {/* Center: Search Bar */}
      <div ref={containerRef} className="relative flex-1 max-w-[480px] mx-4">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchSubmit(searchQuery);
            setFocused(false);
          }}
          className={`flex items-center h-10 rounded-lg px-3.5 transition-all border ${
            focused
              ? 'bg-[#212121] border-white/25 shadow-lg'
              : 'bg-white/[0.10] border-white/[0.08] hover:bg-white/[0.14]'
          }`}
        >
          <Search className="w-4 h-4 text-[#aaaaaa] shrink-0 mr-3" />
          <input
            type="text"
            value={searchQuery}
            onFocus={() => setFocused(true)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setFocused(false);
                e.currentTarget.blur();
              }
            }}
            onChange={(e) => {
              onSearchChange(e.target.value);
              setFocused(true);
            }}
            placeholder="노래, AI 프롬프트, 아티스트 검색"
            aria-label="노래, AI 프롬프트, 아티스트 검색"
            className="w-full bg-transparent text-sm text-white placeholder-[#aaaaaa] focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="p-1 rounded-full hover:bg-white/10 text-[#aaaaaa] hover:text-white cursor-pointer"
              aria-label="검색어 지우기"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </form>

        {/* Instant Search Dropdown */}
        {focused && searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-12 bg-[#212121] border border-white/10 rounded-lg shadow-2xl overflow-hidden z-50">
            {quickResults.length > 0 ? (
              <div className="py-1.5">
                {quickResults.map((track) => (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => {
                      onPlayTrack(track);
                      setFocused(false);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-3 hover:bg-white/10 text-left transition-colors cursor-pointer"
                  >
                    <Artwork
                      accentColor={track.accentColor}
                      secondaryColor={track.secondaryColor}
                      pattern={track.artPattern}
                      imageUrl={track.thumbnailUrl}
                      size="xs"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium text-white truncate">{track.title}</div>
                      <div className="text-xs text-[#aaaaaa] truncate">
                        {track.isAiGenerated ? `AI (${track.aiTool}) • ` : ''}
                        {track.artist}
                      </div>
                    </div>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    onSearchSubmit(searchQuery);
                    setFocused(false);
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-medium text-[#3ea6ff] hover:bg-white/5 text-left border-t border-white/10 cursor-pointer"
                >
                  "{searchQuery}" 전체 검색 결과 보기
                </button>
              </div>
            ) : (
              <div className="px-4 py-3 text-sm text-[#aaaaaa]">
                "{searchQuery}"에 대한 검색 결과가 없습니다.
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right: Upload AI Music, Wallet/Points, Membership, Cast, Profile */}
      <div className="flex items-center gap-2 justify-end">
        <button
          type="button"
          onClick={onOpenUpload}
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/[0.10] hover:bg-white/[0.18] text-xs font-medium text-white border border-white/10 transition-colors cursor-pointer"
          title="AI 음악 올리기"
        >
          <Upload className="w-3.5 h-3.5 text-[#ff4e45]" />
          <span>음악 올리기</span>
        </button>

        {user.loggedIn && (
          <button
            type="button"
            onClick={onOpenStudio}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#f7971e]/15 hover:bg-[#f7971e]/25 text-xs font-semibold text-[#fbbf24] border border-[#f7971e]/30 transition-colors cursor-pointer"
            title="내 수익 및 청취 리워드 지갑"
          >
            <Coins className="w-3.5 h-3.5" />
            <span>{user.foxPoints.toLocaleString()} FP</span>
          </button>
        )}

        {(user.role === 'moderator' || user.role === 'admin') && onOpenModeration && (
          <button
            type="button"
            onClick={onOpenModeration}
            className="md:hidden p-2 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30 transition-colors cursor-pointer"
            title="검수 콘솔"
            aria-label="검수 콘솔"
          >
            <ShieldCheck className="w-4 h-4" />
          </button>
        )}

        <button
          type="button"
          onClick={onOpenMembership}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            user.tier === 'premium'
              ? 'bg-gradient-to-r from-[#ff4e45] to-[#b91d73] text-white shadow'
              : 'bg-white text-black hover:bg-white/90'
          }`}
          title="회원 등급 및 광고 설정"
        >
          <Crown className="w-3.5 h-3.5" />
          <span>
            {user.tier === 'premium'
              ? 'Premium'
              : user.loggedIn
                ? '무료 회원'
                : '로그인'}
          </span>
        </button>

        <button
          type="button"
          onClick={async () => {
            const status = await audioEngine.promptCast();
            if (status === 'opened') {
              onNotify('외부 Cast 기기 연결이 선택되었습니다.');
            } else if (status === 'no-media') {
              onNotify('먼저 음원/뮤직비디오 트랙을 재생한 뒤 Cast를 눌러 주세요.');
            } else {
              onNotify('현재 브라우저에서는 Chrome Cast / AirPlay 메뉴를 통해 전송할 수 있습니다.');
            }
          }}
          className="p-2 rounded-full hover:bg-white/10 text-white/90 transition-colors cursor-pointer hidden lg:flex"
          title="기기에 전송"
        >
          <Cast className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={onOpenMembership}
          className="w-8 h-8 rounded-full bg-gradient-to-br from-[#ff4e45] to-[#b91d73] text-xs font-bold text-white flex items-center justify-center ring-1 ring-white/20 hover:ring-white/50 transition-all cursor-pointer shrink-0 overflow-hidden"
          title={user.loggedIn ? `${user.name} (${user.tier}) — 프로필/멤버십` : '로그인'}
        >
          {user.loggedIn ? (
            user.avatarUrl ? (
              <img
                src={user.avatarUrl}
                alt={user.name}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              user.name.slice(0, 2).toUpperCase()
            )
          ) : (
            '?'
          )}
        </button>
      </div>
    </header>
  );
};
