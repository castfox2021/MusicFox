import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Home, PlaySquare, Compass, Library, WifiOff } from 'lucide-react';
import {
  ALBUMS,
  ARTISTS,
  INITIAL_PLAYLISTS,
  TRACKS,
} from './data/catalog';
import type {
  AdConfig,
  Album,
  DetailView,
  MembershipTier,
  MoodFilter,
  NavTab,
  Playlist,
  RepeatMode,
  Track,
  UserAccount,
} from './types/music';
import { audioEngine } from './audio/audioEngine';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { PlayerBar } from './components/PlayerBar';
import { ExpandedPlayer } from './components/ExpandedPlayer';
import { HomeView } from './components/HomeView';
import { ExploreView } from './components/ExploreView';
import { SamplesView } from './components/SamplesView';
import { LibraryView } from './components/LibraryView';
import { CreatorStudioView } from './components/CreatorStudioView';
import { DetailViewPage } from './components/DetailViewPage';
import { SearchView } from './components/SearchView';
import { AddToPlaylistModal, CreatePlaylistModal } from './components/Modals';
import { AdBannerBar, MembershipModal } from './components/MembershipAdModal';
import { UploadAiTrackModal } from './components/UploadAiTrackModal';
import { AuthModal } from './components/AuthModal';
import { LegalView, type LegalKind } from './components/LegalView';
import { AdminModerationView } from './components/AdminModerationView';
import { ReportModal } from './components/ReportModal';
import {
  apiAddTrackToPlaylist,
  apiAppealTrack,
  apiCompleteAd,
  apiStartAdSession,
  apiCreatePlaylist,
  apiCreateTrackDetailed,
  apiDeleteAccount,
  apiDeletePlaylist,
  apiDeleteTrack,
  apiFetchAdConfig,
  apiFetchLibrary,
  apiFetchMe,
  apiFetchMyTracks,
  apiFetchRecommendations,
  apiFetchTracksPage,
  apiGetPlaybackUrls,
  apiRecordPlay,
  apiStartPlaySession,
  apiRedeemPoints,
  apiRemoveTrackFromPlaylist,
  apiReportContent,
  apiSetLike,
  apiSetSubscription,
  apiTipTrack,
  apiUpdateMembership,
  apiUpdateTrack,
  apiWithdrawCreatorEarnings,
  getAuthToken,
  onUnauthorized,
  setAuthToken,
} from './services/api';
import { buildDynamicCatalog } from './utils/catalog';
import { copyTextToClipboard } from './utils/clipboard';
import { loadPlayerPrefs, savePlayerPrefs } from './utils/playerPrefs';
import {
  mapApiTrackRow,
  mergeMyTracks,
  mergeRefreshedCatalogTracks,
} from './utils/trackMapper';

export function App() {
  const initialPrefsRef = useRef(loadPlayerPrefs());
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => initialPrefsRef.current.sidebarCollapsed
  );
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [legalPage, setLegalPage] = useState<LegalKind | null>(() => {
    const p = window.location.pathname;
    if (p === '/privacy') return 'privacy';
    if (p === '/terms') return 'terms';
    if (p === '/copyright') return 'copyright';
    return null;
  });
  const [adminPage, setAdminPage] = useState<boolean>(
    () => window.location.pathname === '/admin'
  );
  const [activeDetail, setActiveDetail] = useState<DetailView | null>(null);
  const [selectedMood, setSelectedMood] = useState<MoodFilter>('전체');

  const [searchQuery, setSearchQuery] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const catalogLoadedRef = useRef(false);
  const isPoppingHistoryRef = useRef(false);
  const [hasMoreTracks, setHasMoreTracks] = useState(false);
  const [loadingMoreTracks, setLoadingMoreTracks] = useState(false);
  const catalogOffsetRef = useRef(0);

  const [tracks, setTracks] = useState<Track[]>(TRACKS);
  const [blockedArtists, setBlockedArtists] = useState<Set<string>>(() => new Set());
  const [playlists, setPlaylists] = useState<Playlist[]>(INITIAL_PLAYLISTS);
  const [likedIds, setLikedIds] = useState<Set<string>>(() => new Set());
  const [dislikedIds, setDislikedIds] = useState<Set<string>>(() => new Set());
  const [subscribedArtistIds, setSubscribedArtistIds] = useState<Set<string>>(
    () => new Set()
  );
  const [recentlyPlayedIds, setRecentlyPlayedIds] = useState<string[]>([]);

  const [user, setUser] = useState<UserAccount>({
    loggedIn: false,
    name: '게스트',
    tier: 'guest',
    foxPoints: 0,
    adViewsCount: 0,
    creatorEarningsWon: 0,
  });

  const [queue, setQueue] = useState<Track[]>(TRACKS);
  const [currentTrack, setCurrentTrack] = useState<Track>(() => {
    const params = new URLSearchParams(window.location.search);
    const sharedId = params.get('track');
    return TRACKS.find((t) => t.id === sharedId) ?? TRACKS[0];
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);

  const [volume, setVolume] = useState(() => initialPrefsRef.current.volume);
  const [muted, setMuted] = useState(() => initialPrefsRef.current.muted);
  const [repeat, setRepeat] = useState<RepeatMode>(() => initialPrefsRef.current.repeat);
  const [shuffle, setShuffle] = useState(() => initialPrefsRef.current.shuffle);
  const [autoplay, setAutoplay] = useState(() => initialPrefsRef.current.autoplay);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    audioEngine.setVolume(initialPrefsRef.current.volume);
    audioEngine.setMuted(initialPrefsRef.current.muted);
  }, []);

  useEffect(() => {
    savePlayerPrefs({
      volume,
      muted,
      repeat,
      shuffle,
      autoplay,
      sidebarCollapsed,
    });
  }, [volume, muted, repeat, shuffle, autoplay, sidebarCollapsed]);

  useEffect(() => {
    document.title = isPlaying
      ? `▶ ${currentTrack.title} - ${currentTrack.artist} | MusicFox`
      : 'MusicFox — AI 음악 크리에이터 수익 공유 플랫폼 | MusicFox.live';
  }, [isPlaying, currentTrack.title, currentTrack.artist]);

  const [playCountSinceAd, setPlayCountSinceAd] = useState(0);
  const [creditedPlayTrackId, setCreditedPlayTrackId] = useState<string | null>(null);
  const [adVisible, setAdVisible] = useState(false);
  const [adSecondsLeft, setAdSecondsLeft] = useState(0);
  const [adConfig, setAdConfig] = useState<AdConfig>({
    interstitial_interval_tracks: 8,
    new_user_ad_free_days: 7,
    first_social_login_trial_days: 3,
    interstitial_mode: 'auto',
    rewarded_ad_fp: 15,
    interstitial_ad_fp: 5,
  });

  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [remixSourceTrack, setRemixSourceTrack] = useState<Track | null>(null);
  const [membershipModalOpen, setMembershipModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [playlistTargetTrack, setPlaylistTargetTrack] = useState<Track | null>(null);
  const [reportTargetTrack, setReportTargetTrack] = useState<Track | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [recommendedIds, setRecommendedIds] = useState<string[]>([]);
  const playRequestIdRef = useRef(0);
  const playSessionTokenRef = useRef<string | null>(null);
  const adSessionTokenRef = useRef<string | null>(null);
  const adStartedAtRef = useRef<number>(0);
  const isPlayingRef = useRef(isPlaying);
  isPlayingRef.current = isPlaying;
  const initialSharedTrackIdRef = useRef<string | null>(
    new URLSearchParams(window.location.search).get('track')
  );
  const userSelectedTrackRef = useRef(false);
  const currentUserIdRef = useRef<string | undefined>(undefined);
  currentUserIdRef.current = user.id;

  const publicTracks = useMemo(
    () =>
      tracks.filter(
        (t) => t.moderationStatus !== 'pending' && t.moderationStatus !== 'rejected'
      ),
    [tracks]
  );

  const { artists: dynamicArtists, albums: dynamicAlbums } = useMemo(
    () => buildDynamicCatalog(publicTracks, ARTISTS, ALBUMS),
    [publicTracks]
  );

  useEffect(() => {
    void apiFetchRecommendations().then((res) => {
      if (res?.tracks?.length) {
        setRecommendedIds(res.tracks.map((t) => String(t.id)));
      }
    });
  }, [user.loggedIn]);

  const clearUserLibrary = () => {
    setLikedIds(new Set());
    setSubscribedArtistIds(new Set());
    setRecentlyPlayedIds([]);
    setPlaylists(INITIAL_PLAYLISTS);
  };

  const syncLibraryFromServer = (creatorName: string) => {
    void apiFetchLibrary().then((lib) => {
      if (!lib) return;
      setLikedIds(new Set(lib.likedTrackIds));
      setSubscribedArtistIds(new Set(lib.subscribedArtistIds));
      setRecentlyPlayedIds(lib.recentlyPlayedIds);
      const dbPlaylists: Playlist[] = lib.playlists.map((p) => ({
        id: p.id,
        title: p.title,
        description: p.description,
        creator: creatorName,
        trackIds: p.track_ids ?? [],
        accentColor: p.accent_color || '#ff4e45',
        secondaryColor: p.secondary_color || '#2b1055',
        isUserCreated: true,
        isPinned: p.is_pinned,
      }));
      setPlaylists([...dbPlaylists, ...INITIAL_PLAYLISTS]);
    });
  };

  const syncMyTracksFromServer = useCallback(() => {
    void apiFetchMyTracks().then((rows) => {
      if (!rows || rows.length === 0) return;
      const mapped = rows.map((r) => mapApiTrackRow(r, currentUserIdRef.current));
      setTracks((prev) => mergeMyTracks(prev, mapped));
    });
  }, []);

  const loadCatalogTracks = useCallback(() => {
    void apiFetchTracksPage({ limit: 60, offset: 0 }).then((page) => {
      if (!page) return;
      catalogLoadedRef.current = true;
      const rows = page.tracks;
      catalogOffsetRef.current = rows.length;
      setHasMoreTracks(rows.length < page.total);
      if (rows.length === 0) return;
      const mapped = rows.map((r) => mapApiTrackRow(r, currentUserIdRef.current));
      const seedIds = new Set(TRACKS.map((t) => t.id));

      setTracks((prev) => mergeRefreshedCatalogTracks(prev, mapped, seedIds));
      setQueue((prev) =>
        mergeRefreshedCatalogTracks(prev, mapped, seedIds, { pruneUnlisted: true })
      );

      const sharedId = initialSharedTrackIdRef.current;
      if (sharedId && !userSelectedTrackRef.current) {
        const target =
          mapped.find((m) => m.id === sharedId) ??
          TRACKS.find((t) => t.id === sharedId);
        if (target) {
          setCurrentTrack(target);
          setCurrentTime(0);
          if (target.audioKey || target.videoKey) {
            void apiGetPlaybackUrls(target.id).then((urls) => {
              if (userSelectedTrackRef.current || !urls) return;
              setCurrentTrack((prev) =>
                prev.id === target.id
                  ? {
                      ...prev,
                      audioUrl: urls.audioUrl ?? prev.audioUrl,
                      videoUrl: urls.videoUrl ?? prev.videoUrl,
                    }
                  : prev
              );
            });
          }
        } else {
          showToast('공유된 트랙을 찾을 수 없거나 비공개/중단된 상태입니다.');
        }
      }
    });
  }, []);

  const loadMoreTracks = useCallback(async () => {
    if (loadingMoreTracks || !hasMoreTracks) return;
    setLoadingMoreTracks(true);
    try {
      const page = await apiFetchTracksPage({
        limit: 60,
        offset: catalogOffsetRef.current,
      });
      if (!page) return;
      const mapped = page.tracks.map((r) => mapApiTrackRow(r, currentUserIdRef.current));
      catalogOffsetRef.current += page.tracks.length;
      setHasMoreTracks(catalogOffsetRef.current < page.total);
      if (mapped.length === 0) return;
      setTracks((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const nextTracks = mapped.filter((m) => !existingIds.has(m.id));
        return [...prev, ...nextTracks];
      });
      setQueue((prev) => {
        const existingIds = new Set(prev.map((t) => t.id));
        const nextTracks = mapped.filter((m) => !existingIds.has(m.id));
        return [...prev, ...nextTracks];
      });
    } finally {
      setLoadingMoreTracks(false);
    }
  }, [loadingMoreTracks, hasMoreTracks]);

  // Network online/offline & 401 session expiration listeners
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      if (!catalogLoadedRef.current) {
        loadCatalogTracks();
      }
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    const unsubscribeUnauth = onUnauthorized(() => {
      currentUserIdRef.current = undefined;
      setUser({
        loggedIn: false,
        name: '게스트',
        tier: 'free',
        foxPoints: 0,
        adViewsCount: 0,
        creatorEarningsWon: 0,
      });
      clearUserLibrary();
      setToast('세션이 만료되었습니다. 다시 로그인해주세요.');
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      unsubscribeUnauth();
    };
  }, [loadCatalogTracks]);

  // Browser history (back/forward) synchronization
  useEffect(() => {
    const onPopState = (e: PopStateEvent) => {
      const state = e.state as {
        activeTab?: NavTab;
        activeDetail?: DetailView | null;
        submittedSearch?: string;
        legalPage?: LegalKind | null;
      } | null;

      isPoppingHistoryRef.current = true;
      if (state) {
        setActiveTab(state.activeTab ?? 'home');
        setActiveDetail(state.activeDetail ?? null);
        setSubmittedSearch(state.submittedSearch ?? '');
        setLegalPage(state.legalPage ?? null);
        setAdminPage(window.location.pathname === '/admin');
      } else {
        const p = window.location.pathname;
        setLegalPage(
          p === '/privacy'
            ? 'privacy'
            : p === '/terms'
              ? 'terms'
              : p === '/copyright'
                ? 'copyright'
                : null
        );
        setAdminPage(p === '/admin');
        setActiveDetail(null);
        setSubmittedSearch('');
        setActiveTab('home');
      }
      setIsExpanded(false);
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Restore authenticated user session & load live PostgreSQL tracks
  useEffect(() => {
    void apiFetchAdConfig().then((cfg) => {
      if (cfg) setAdConfig(cfg);
    });

    void apiFetchMe().then((me) => {
      if (!me) return;
      currentUserIdRef.current = me.id;
      setUser({
        id: me.id,
        loggedIn: true,
        name: me.display_name,
        avatarUrl: me.avatar_url ?? null,
        tier: me.membership_tier,
        foxPoints: me.fox_points,
        adViewsCount: me.ad_views_count,
        creatorEarningsWon: me.creator_earnings_won,
        emailVerified: Boolean(me.email_verified),
        role: me.role ?? 'user',
        createdAt: me.created_at,
        trialEndsAt: me.trial_ends_at ?? null,
      });
      setTracks((prev) =>
        prev.map((t) =>
          t.creatorUserId ? { ...t, uploadedByUser: t.creatorUserId === me.id } : t
        )
      );
      syncLibraryFromServer(me.display_name);
      syncMyTracksFromServer();
    });

    loadCatalogTracks();
  }, [loadCatalogTracks, syncMyTracksFromServer]);

  const showToast = (msg: string) => {
    setToast(msg);
  };

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(t);
  }, [toast]);

  // Ad countdown timer
  useEffect(() => {
    if (!adVisible || adSecondsLeft <= 0) return;
    const timer = window.setTimeout(() => {
      setAdSecondsLeft((s) => Math.max(0, s - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [adVisible, adSecondsLeft]);

  const maybeCredit30sPlay = (sec: number) => {
    if (sec >= 30 && creditedPlayTrackId !== currentTrack.id && !muted) {
      const targetTrackId = currentTrack.id;
      const targetTitle = currentTrack.title;
      const isUploadedByUser = Boolean(currentTrack.uploadedByUser);
      setCreditedPlayTrackId(targetTrackId);
      void apiRecordPlay({
        trackId: targetTrackId,
        listenedSec: sec,
        isMuted: muted,
        playSessionToken: playSessionTokenRef.current,
      }).then((res) => {
        const credited = res?.creatorCreditedWon ?? 0;
        if (credited > 0 && isUploadedByUser) {
          setUser((u) => ({
            ...u,
            creatorEarningsWon: u.creatorEarningsWon + credited,
          }));
          setTracks((list) =>
            list.map((t) =>
              t.id === targetTrackId
                ? { ...t, earningsWon: (t.earningsWon ?? 0) + credited }
                : t
            )
          );
          showToast(`"${targetTitle}" 30초 완청! Day-1 수익 +₩${credited} 적립`);
        }
      });
    }
  };

  useEffect(() => {
    audioEngine.setCallbacks({
      onTimeUpdate: (sec) => {
        setCurrentTime(sec);
        maybeCredit30sPlay(sec);
      },
      onDurationChange: (dur) => {
        setCurrentTrack((prev) =>
          prev.durationSec === dur ? prev : { ...prev, durationSec: dur }
        );
      },
      onEnded: () => {
        setCurrentTime(0);
        handleTrackEnd();
      },
      onError: () => {
        setIsPlaying(false);
        showToast('음원을 재생할 수 없습니다. 파일 형식을 확인해 주세요.');
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack, queue, repeat, shuffle, autoplay, muted, creditedPlayTrackId]);

  // Playback progress timer (fallback for procedural WebAudio tracks without HTMLAudio)
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      if (audioEngine.hasHtmlAudio()) return;
      setCurrentTime((prev) => {
        const nextSec = prev + 1;
        maybeCredit30sPlay(nextSec);
        if (nextSec >= currentTrack.durationSec) {
          handleTrackEnd();
          return 0;
        }
        return nextSec;
      });
    }, 1000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, currentTrack, queue, repeat, shuffle, autoplay, muted, creditedPlayTrackId]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      } else if (e.code === 'ArrowRight') {
        seekTo(Math.min(currentTrack.durationSec, currentTime + 5));
      } else if (e.code === 'ArrowLeft') {
        seekTo(Math.max(0, currentTime - 5));
      } else if (e.code === 'Escape' && isExpanded) {
        setIsExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, currentTrack, currentTime, muted, isExpanded]);

  const isAdExempt = useMemo(() => {
    if (user.tier === 'premium') return true;
    if (user.trialEndsAt && new Date(user.trialEndsAt).getTime() > Date.now()) {
      return true;
    }
    if (user.createdAt && adConfig.new_user_ad_free_days > 0) {
      const elapsedMs = Date.now() - new Date(user.createdAt).getTime();
      if (elapsedMs < adConfig.new_user_ad_free_days * 86400_000) {
        return true;
      }
    }
    return false;
  }, [user.tier, user.trialEndsAt, user.createdAt, adConfig.new_user_ad_free_days]);

  const triggerAd = (optIn = false) => {
    if (!optIn && (isAdExempt || adConfig.interstitial_mode === 'off')) return;
    setAdVisible(true);
    setAdSecondsLeft(5);
    adSessionTokenRef.current = null;
    adStartedAtRef.current = Date.now();
    if (user.loggedIn) {
      void apiStartAdSession('rewarded').then((s) => {
        if (s?.ad_session_token) {
          adSessionTokenRef.current = s.ad_session_token;
        }
      });
    }
  };

  const handleCompleteOrSkipAd = () => {
    setAdVisible(false);
    setAdSecondsLeft(0);
    const watchedSec = adStartedAtRef.current
      ? Math.max(0, Math.round((Date.now() - adStartedAtRef.current) / 1000))
      : 0;
    const token = adSessionTokenRef.current;
    adSessionTokenRef.current = null;
    if (!user.loggedIn) {
      showToast('비로그인 상태에서는 광고 리워드(FP)가 적립되지 않습니다. 로그인하면 +15 FP를 받을 수 있어요!');
      return;
    }
    void apiCompleteAd(currentTrack.id, 'rewarded', {
      watchedSec,
      adSessionToken: token,
    }).then((res) => {
      if (res?.user) {
        setUser((prev) => ({
          ...prev,
          foxPoints: res.user.fox_points,
          adViewsCount: res.user.ad_views_count,
          creatorEarningsWon: res.user.creator_earnings_won,
        }));
        if (currentTrack.uploadedByUser) {
          setTracks((prev) =>
            prev.map((t) =>
              t.id === currentTrack.id
                ? {
                    ...t,
                    earningsWon: (t.earningsWon ?? 0) + 45,
                    adImpressions: (t.adImpressions ?? 0) + 1,
                  }
                : t
            )
          );
        }
        showToast(
          `광고 시청 완료! +${res.reward_fp ?? adConfig.rewarded_ad_fp} FP가 적립되었습니다.`
        );
      } else {
        showToast('광고 시청 시간이 부족하거나 쿨다운 중입니다.');
      }
    });
  };

  const playTrack = (track: Track, newQueue?: Track[]) => {
    audioEngine.unlockFromGesture();
    userSelectedTrackRef.current = true;
    const reqId = ++playRequestIdRef.current;
    if (newQueue && newQueue.length > 0) {
      setQueue(newQueue);
    }
    setCurrentTrack(track);
    setCurrentTime(0);
    setCreditedPlayTrackId(null);
    setIsPlaying(true);
    setRecentlyPlayedIds((prev) => [track.id, ...prev.filter((id) => id !== track.id)].slice(0, 12));
    playSessionTokenRef.current = null;
    void apiStartPlaySession(track.id).then((session) => {
      if (reqId === playRequestIdRef.current && session?.play_session_token) {
        playSessionTokenRef.current = session.play_session_token;
      }
    });
    if (user.loggedIn && user.id) {
      void apiRecordPlay({ trackId: track.id, listenedSec: 0, isMuted: muted });
    }
    audioEngine.start(track, 0);

    // Fetch 6-hour signed playback URL from backend/R2 when track has stored media keys
    if (track.audioKey || track.videoKey) {
      void apiGetPlaybackUrls(track.id).then((urls) => {
        if (reqId !== playRequestIdRef.current || !urls) return;
        const updatedTrack: Track = {
          ...track,
          audioUrl: urls.audioUrl ?? track.audioUrl,
          videoUrl: urls.videoUrl ?? track.videoUrl,
        };
        setCurrentTrack(updatedTrack);
        const mediaChanged =
          (urls.audioUrl && urls.audioUrl !== track.audioUrl) ||
          (!track.audioUrl && urls.videoUrl && urls.videoUrl !== track.videoUrl);
        if (mediaChanged && isPlayingRef.current) {
          audioEngine.start(updatedTrack, 0);
        }
      });
    }

    if (!isAdExempt && adConfig.interstitial_mode !== 'off') {
      const nextCount = playCountSinceAd + 1;
      if (nextCount >= adConfig.interstitial_interval_tracks) {
        setPlayCountSinceAd(0);
        triggerAd(false);
      } else {
        setPlayCountSinceAd(nextCount);
      }
    }
  };

  const togglePlay = () => {
    audioEngine.unlockFromGesture();
    if (isPlaying) {
      setIsPlaying(false);
      audioEngine.pause();
    } else {
      if (
        !currentTrack.audioUrl &&
        !currentTrack.videoUrl &&
        (currentTrack.audioKey || currentTrack.videoKey)
      ) {
        playTrack(currentTrack);
        return;
      }
      setIsPlaying(true);
      audioEngine.resume(currentTrack);
    }
  };

  const seekTo = (sec: number) => {
    setCurrentTime(sec);
    audioEngine.seekToProgress(sec / currentTrack.durationSec);
  };

  const handleTrackEnd = () => {
    if (repeat === 'one') {
      playTrack(currentTrack);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (shuffle && queue.length > 1) {
      let randIdx = idx;
      while (randIdx === idx) {
        randIdx = Math.floor(Math.random() * queue.length);
      }
      playTrack(queue[randIdx]);
      return;
    }
    if (idx + 1 < queue.length) {
      playTrack(queue[idx + 1]);
    } else if (repeat === 'all' || autoplay) {
      playTrack(queue[0]);
    } else {
      setIsPlaying(false);
      audioEngine.pause();
    }
  };

  const handleNext = () => {
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    if (shuffle && queue.length > 1) {
      let randIdx = idx;
      while (randIdx === idx) {
        randIdx = Math.floor(Math.random() * queue.length);
      }
      playTrack(queue[randIdx]);
      return;
    }
    const nextTrack = queue[(idx + 1) % queue.length] || tracks[0];
    playTrack(nextTrack);
  };

  const handlePrev = () => {
    if (currentTime > 3) {
      seekTo(0);
      return;
    }
    const idx = queue.findIndex((t) => t.id === currentTrack.id);
    const prevTrack = queue[(idx - 1 + queue.length) % queue.length] || tracks[0];
    playTrack(prevTrack);
  };

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.artist,
        album: currentTrack.album,
        artwork: currentTrack.thumbnailUrl
          ? [{ src: currentTrack.thumbnailUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
      navigator.mediaSession.setActionHandler('play', () => {
        setIsPlaying(true);
        audioEngine.resume(currentTrack);
      });
      navigator.mediaSession.setActionHandler('pause', () => {
        setIsPlaying(false);
        audioEngine.pause();
      });
      navigator.mediaSession.setActionHandler('previoustrack', handlePrev);
      navigator.mediaSession.setActionHandler('nexttrack', handleNext);
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          seekTo(details.seekTime);
        }
      });
    } catch {
      // Ignore unsupported MediaSession actions
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentTrack.id, currentTrack.title, currentTrack.artist, currentTrack.album, currentTrack.thumbnailUrl, isPlaying]);

  const handleVolumeChange = (vol: number) => {
    setVolume(vol);
    if (muted && vol > 0) {
      setMuted(false);
      audioEngine.setMuted(false);
    }
    audioEngine.setVolume(vol);
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    audioEngine.setMuted(next);
  };

  const toggleRepeat = () => {
    setRepeat((prev) => (prev === 'off' ? 'all' : prev === 'all' ? 'one' : 'off'));
  };

  const toggleLike = async (trackId: string) => {
    const willLike = !likedIds.has(trackId);
    if (user.loggedIn && user.id) {
      const ok = await apiSetLike(trackId, willLike);
      if (!ok) {
        showToast('좋아요 저장에 실패했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
    }
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) {
        next.delete(trackId);
        showToast('좋아요 표시한 음악에서 삭제되었습니다.');
      } else {
        next.add(trackId);
        setDislikedIds((d) => {
          const nd = new Set(d);
          nd.delete(trackId);
          return nd;
        });
        showToast('좋아요 표시한 음악에 저장되었습니다.');
      }
      return next;
    });
  };

  const toggleDislike = (trackId: string) => {
    setDislikedIds((prev) => {
      const next = new Set(prev);
      if (next.has(trackId)) {
        next.delete(trackId);
      } else {
        next.add(trackId);
        setLikedIds((l) => {
          const nl = new Set(l);
          nl.delete(trackId);
          return nl;
        });
        showToast('이 곡을 싫어요로 표시했습니다.');
      }
      return next;
    });
  };

  const handlePlayPlaylist = (pl: Playlist) => {
    const plTracks = pl.trackIds
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    if (plTracks.length > 0) {
      playTrack(plTracks[0], plTracks);
    } else {
      showToast('재생목록에 곡이 없습니다.');
    }
  };

  const handlePlayAlbum = (alb: Album) => {
    const albTracks = tracks.filter((t) => alb.trackIds.includes(t.id));
    if (albTracks.length > 0) {
      playTrack(albTracks[0], albTracks);
    }
  };

  const handleShufflePlay = (tracksToShuffle: Track[]) => {
    if (tracksToShuffle.length === 0) return;
    const copy = [...tracksToShuffle].sort(() => Math.random() - 0.5);
    setShuffle(true);
    playTrack(copy[0], copy);
  };

  const openCreatePlaylistModal = () => {
    if (!user.loggedIn || !getAuthToken()) {
      showToast('새 재생목록을 만들려면 먼저 로그인해 주세요.');
      setPlaylistTargetTrack(null);
      setAuthModalOpen(true);
      return;
    }
    setCreateModalOpen(true);
  };

  const handleCreatePlaylist = async (title: string, description: string) => {
    if (!user.loggedIn || !user.id || !getAuthToken()) {
      showToast('로그인 후 새 재생목록을 만들 수 있습니다.');
      setAuthModalOpen(true);
      return;
    }
    const colors = [
      ['#ff4e45', '#2b1055'],
      ['#00d2ff', '#1e3c72'],
      ['#f7971e', '#4e2a1e'],
      ['#11998e', '#091e1c'],
    ];
    const pick = colors[playlists.length % colors.length];
    const created = await apiCreatePlaylist({
      title,
      description: description || '내가 만든 재생목록',
      accent_color: pick[0],
      secondary_color: pick[1],
    });
    if (!created?.id) {
      showToast('재생목록 생성에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    const playlistId = created.id;
    const newPl: Playlist = {
      id: playlistId,
      title,
      description: description || '내가 만든 재생목록',
      creator: user.name,
      trackIds: [],
      accentColor: pick[0],
      secondaryColor: pick[1],
      isUserCreated: true,
    };
    setPlaylists((prev) => [newPl, ...prev]);
    setActiveDetail({ kind: 'playlist', id: newPl.id });
    showToast(`"${title}" 재생목록이 만들어졌습니다.`);
  };

  const handleAddTrackToPlaylist = async (playlistId: string, trackId: string) => {
    if (user.loggedIn && user.id) {
      const updated = await apiAddTrackToPlaylist(playlistId, trackId);
      if (!updated) {
        showToast('재생목록에 추가하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
    }
    setPlaylists((prev) =>
      prev.map((pl) => {
        if (pl.id !== playlistId) return pl;
        if (pl.trackIds.includes(trackId)) return pl;
        return { ...pl, trackIds: [...pl.trackIds, trackId] };
      })
    );
    const targetPl = playlists.find((p) => p.id === playlistId);
    showToast(`"${targetPl?.title ?? '재생목록'}"에 추가되었습니다.`);
  };

  const handleRemoveFromPlaylist = async (playlistId: string, trackId: string) => {
    if (user.loggedIn && user.id) {
      const updated = await apiRemoveTrackFromPlaylist(playlistId, trackId);
      if (!updated) {
        showToast('재생목록에서 삭제하지 못했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
    }
    setPlaylists((prev) =>
      prev.map((pl) =>
        pl.id === playlistId
          ? { ...pl, trackIds: pl.trackIds.filter((id) => id !== trackId) }
          : pl
      )
    );
    showToast('재생목록에서 삭제되었습니다.');
  };

  const handleDeletePlaylist = async (playlistId: string) => {
    if (!user.loggedIn || !user.id || !getAuthToken()) {
      showToast('로그인 후 재생목록을 삭제할 수 있습니다.');
      setAuthModalOpen(true);
      return;
    }
    const ok = await apiDeletePlaylist(playlistId);
    if (!ok) {
      showToast('재생목록 삭제에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    setPlaylists((prev) => prev.filter((pl) => pl.id !== playlistId));
    setActiveDetail(null);
    showToast('재생목록이 삭제되었습니다.');
  };

  const handleSelectTier = (tier: MembershipTier) => {
    if (tier === 'guest') {
      setAuthToken(null);
      clearUserLibrary();
      setUser({
        loggedIn: false,
        name: '게스트',
        tier: 'guest',
        foxPoints: 0,
        adViewsCount: 0,
        creatorEarningsWon: 0,
      });
      showToast('로그아웃되었습니다. (비로그인 상태에서는 리워드가 적립되지 않습니다)');
    } else if (tier === 'free') {
      if (!user.loggedIn) {
        setAuthModalOpen(true);
        return;
      }
      void apiUpdateMembership('free');
      setUser((prev) => ({ ...prev, loggedIn: true, tier: 'free' }));
      showToast('일반 로그인 회원(광고 포함 + 청취 리워드 적립)으로 전환되었습니다.');
    } else {
      showToast('Premium은 결제 완료 시에만 활성화됩니다.');
    }
  };

  const openUploadModal = (remixTrack: Track | null = null) => {
    if (!user.loggedIn || !getAuthToken()) {
      showToast('음악 및 뮤직비디오를 올리려면 먼저 로그인해 주세요.');
      setAuthModalOpen(true);
      return;
    }
    setRemixSourceTrack(remixTrack);
    setUploadModalOpen(true);
  };

  const handleUploadAiTrack = async (newTrack: Track): Promise<boolean> => {
    if (!user.loggedIn || !user.id || !getAuthToken()) {
      showToast('로그인 후 음악 및 뮤직비디오를 업로드할 수 있습니다.');
      setAuthModalOpen(true);
      return false;
    }

    const res = await apiCreateTrackDetailed({
      title: newTrack.title,
      artist: newTrack.artist,
      genre: newTrack.genre,
      moods: newTrack.moods,
      is_ai_generated: newTrack.isAiGenerated,
      ai_tool: newTrack.aiTool,
      ai_prompt: newTrack.aiPrompt,
      duration_sec: newTrack.durationSec,
      audio_key: newTrack.audioKey,
      video_key: newTrack.videoKey,
      thumbnail_key: newTrack.thumbnailKey,
      lyrics: newTrack.lyrics,
      inspired_by_track_id: newTrack.inspiredByTrackId ?? null,
      audio_sha256: newTrack.audioSha256 ?? null,
      rights_attested: true,
    });
    if (!res.ok || !res.track.id) {
      showToast(res.ok ? '서버 트랙 등록에 실패했습니다.' : res.error);
      return false;
    }
    const created = res.track;
    const syncedTrack: Track = {
      ...newTrack,
      id: String(created.id),
      creatorUserId: user.id,
      uploadedByUser: true,
      moderationStatus: 'pending',
      thumbnailUrl:
        typeof created.thumbnail_url === 'string'
          ? created.thumbnail_url
          : newTrack.thumbnailUrl,
    };
    setTracks((prev) => [syncedTrack, ...prev]);
    playTrack(syncedTrack, [syncedTrack, ...tracks]);
    showToast(`"${syncedTrack.title}" 비공개 등록 완료! 관리자 검수 승인 후 공개됩니다.`);
    return true;
  };

  const handleTipTrack = async (track: Track) => {
    if (!user.loggedIn) {
      setAuthModalOpen(true);
      return;
    }
    if (user.foxPoints < 10) {
      showToast('후원할 Fox Point가 부족합니다 (최소 10 FP 필요).');
      return;
    }
    if (user.id) {
      const res = await apiTipTrack(track.id, 10);
      if (!res) {
        showToast('후원 처리에 실패했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
      setUser((prev) => ({
        ...prev,
        foxPoints: res.user.fox_points,
        creatorEarningsWon: res.user.creator_earnings_won,
      }));
    } else {
      setUser((prev) => ({
        ...prev,
        foxPoints: prev.foxPoints - 10,
        creatorEarningsWon: track.uploadedByUser
          ? prev.creatorEarningsWon + 10
          : prev.creatorEarningsWon,
      }));
    }
    setTracks((prev) =>
      prev.map((t) =>
        t.id === track.id ? { ...t, earningsWon: (t.earningsWon ?? 0) + 10 } : t
      )
    );
    showToast(`"${track.title}" 크리에이터에게 +10 FP 응원 후원을 보냈습니다!`);
  };

  const handleCopyPrompt = (prompt: string) => {
    void copyTextToClipboard(prompt).then((ok) => {
      showToast(
        ok
          ? 'AI 프롬프트가 클립보드에 복사되었습니다!'
          : '클립보드 복사에 실패했습니다. 직접 선택해 복사해 주세요.'
      );
    });
  };

  const handleRedeemPoints = async () => {
    if (!user.loggedIn || user.foxPoints < 100) return;
    if (user.id) {
      const res = await apiRedeemPoints();
      if (!res) {
        showToast('포인트 정산 요청에 실패했습니다.');
        return;
      }
      setUser((prev) => ({ ...prev, foxPoints: res.user.fox_points }));
      showToast(`${res.redeemed.toLocaleString()} FP 정산/할인 적용이 완료되었습니다!`);
      return;
    }
    const redeemed = user.foxPoints;
    setUser((prev) => ({ ...prev, foxPoints: 0 }));
    showToast(`${redeemed.toLocaleString()} FP 정산/할인 적용이 완료되었습니다!`);
  };

  const handleWithdrawCreator = async (bankInfo?: {
    bank_name: string;
    account_number: string;
    account_holder: string;
  }) => {
    if (!user.loggedIn || user.creatorEarningsWon < 10000) return;
    if (user.id) {
      const res = await apiWithdrawCreatorEarnings(bankInfo);
      if (!res) {
        showToast('수익 출금 신청에 실패했습니다.');
        return;
      }
      setUser((prev) => ({
        ...prev,
        creatorEarningsWon: res.user.creator_earnings_won,
      }));
      showToast(`₩${res.withdrawnWon.toLocaleString()} 크리에이터 수익 출금 신청이 완료되었습니다!`);
      return;
    }
    const amount = user.creatorEarningsWon;
    setUser((prev) => ({ ...prev, creatorEarningsWon: 0 }));
    showToast(`₩${amount.toLocaleString()} 크리에이터 수익 출금 신청이 완료되었습니다!`);
  };

  const handlePlayNextInQueue = (track: Track) => {
    setQueue((prev) => {
      const filtered = prev.filter((t) => t.id !== track.id);
      const curIdx = filtered.findIndex((t) => t.id === currentTrack.id);
      const insertAt = curIdx >= 0 ? curIdx + 1 : 0;
      return [...filtered.slice(0, insertAt), track, ...filtered.slice(insertAt)];
    });
    showToast(`"${track.title}"이(가) 다음에 재생됩니다.`);
  };

  const handleAddToQueue = (track: Track) => {
    setQueue((prev) => [...prev.filter((t) => t.id !== track.id), track]);
    showToast(`"${track.title}"을(를) 대기열에 추가했습니다.`);
  };

  const handleMoveQueueItem = (index: number, direction: 'up' | 'down') => {
    setQueue((prev) => {
      const targetIdx = direction === 'up' ? index - 1 : index + 1;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return copy;
    });
  };

  const handleRemoveFromQueue = (trackId: string) => {
    setQueue((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((t) => t.id !== trackId);
    });
  };

  const toggleSubscribeArtist = async (artistId: string) => {
    const willSubscribe = !subscribedArtistIds.has(artistId);
    if (user.loggedIn && user.id) {
      const ok = await apiSetSubscription(artistId, willSubscribe);
      if (!ok) {
        showToast('구독 상태 변경에 실패했습니다. 잠시 후 다시 시도해 주세요.');
        return;
      }
    }
    setSubscribedArtistIds((prev) => {
      const next = new Set(prev);
      if (next.has(artistId)) {
        next.delete(artistId);
        showToast('아티스트 구독이 취소되었습니다.');
      } else {
        next.add(artistId);
        showToast('아티스트를 구독했습니다!');
      }
      return next;
    });
  };

  const handleShareTrack = (track: Track) => {
    const shareUrl = `https://musicfox.live/?track=${encodeURIComponent(track.id)}`;
    void copyTextToClipboard(shareUrl).then((ok) => {
      showToast(
        ok
          ? `공유 링크가 복사되었습니다: ${shareUrl}`
          : `공유 링크 복사에 실패했습니다: ${shareUrl}`
      );
    });
  };

  const handleReportTrack = (track: Track) => {
    setReportTargetTrack(track);
  };

  const handleSubmitReport = async (track: Track, reason: string) => {
    const res = await apiReportContent({
      targetType: 'track',
      targetId: track.id,
      reason,
    });
    if (!res?.ok) {
      showToast('신고 접수에 실패했습니다. 잠시 후 다시 시도해 주세요.');
      return;
    }
    showToast(`"${track.title}" 신고가 접수되었습니다. 운영팀이 검토 후 조치합니다.`);
  };

  const handleBlockCreator = (artistName: string) => {
    setBlockedArtists((prev) => {
      const next = new Set(prev);
      next.add(artistName);
      return next;
    });
    showToast(`"${artistName}" 크리에이터가 차단되었습니다. 피드에서 숨겨집니다.`);
  };

  const handleDeleteAccount = async () => {
    const res = await apiDeleteAccount();
    if (!res?.ok) {
      showToast('계정 삭제에 실패했습니다. 잠시 후 다시 시도해주세요.');
      return;
    }
    setAuthToken(null);
    clearUserLibrary();
    setUser({
      loggedIn: false,
      name: '게스트',
      tier: 'guest',
      foxPoints: 0,
      adViewsCount: 0,
      creatorEarningsWon: 0,
    });
    showToast('계정이 안전하게 삭제되었습니다.');
  };

  const visibleTracks = useMemo(
    () => publicTracks.filter((t) => !blockedArtists.has(t.artist)),
    [publicTracks, blockedArtists]
  );

  const recommendedTracks = useMemo(() => {
    if (recommendedIds.length === 0) return [];
    const byId = new Map(visibleTracks.map((t) => [t.id, t]));
    return recommendedIds
      .map((id) => byId.get(id))
      .filter((t): t is Track => Boolean(t));
  }, [recommendedIds, visibleTracks]);

  const likedTracks = useMemo(
    () => visibleTracks.filter((t) => likedIds.has(t.id)),
    [visibleTracks, likedIds]
  );

  const recentlyPlayedTracks = useMemo(
    () =>
      recentlyPlayedIds
        .map((id) => tracks.find((t) => t.id === id))
        .filter((t): t is Track => Boolean(t)),
    [tracks, recentlyPlayedIds]
  );

  const pushNavHistory = (next: {
    activeTab: NavTab;
    activeDetail: DetailView | null;
    submittedSearch: string;
    legalPage: LegalKind | null;
  }) => {
    if (isPoppingHistoryRef.current) {
      isPoppingHistoryRef.current = false;
      return;
    }
    const url = next.legalPage ? `/${next.legalPage}` : `/${window.location.search}`;
    window.history.pushState(next, '', url);
  };

  const handleSelectTab = (tab: NavTab) => {
    setLegalPage(null);
    setAdminPage(false);
    setActiveTab(tab);
    setActiveDetail(null);
    setSubmittedSearch('');
    setIsExpanded(false);
    pushNavHistory({
      activeTab: tab,
      activeDetail: null,
      submittedSearch: '',
      legalPage: null,
    });
  };

  const handleOpenDetail = (detail: DetailView) => {
    setLegalPage(null);
    setActiveDetail(detail);
    setSubmittedSearch('');
    setIsExpanded(false);
    pushNavHistory({
      activeTab,
      activeDetail: detail,
      submittedSearch: '',
      legalPage: null,
    });
  };

  return (
    <div className="h-screen w-screen flex flex-col bg-[#030303] text-white overflow-hidden">
      <Header
        onToggleSidebar={() => setSidebarCollapsed((c) => !c)}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        onSearchSubmit={(q) => {
          const trimmed = q.trim();
          setLegalPage(null);
          setSubmittedSearch(trimmed);
          setActiveDetail(null);
          setIsExpanded(false);
          pushNavHistory({
            activeTab,
            activeDetail: null,
            submittedSearch: trimmed,
            legalPage: null,
          });
        }}
        onLogoClick={() => handleSelectTab('home')}
        tracks={publicTracks}
        onPlayTrack={(track) => playTrack(track, publicTracks)}
        onNotify={showToast}
        user={user}
        onOpenUpload={() => openUploadModal()}
        onOpenMembership={() => {
          if (!user.loggedIn) {
            setAuthModalOpen(true);
          } else {
            setMembershipModalOpen(true);
          }
        }}
        onOpenStudio={() => handleSelectTab('studio')}
        onOpenModeration={() => {
          setLegalPage(null);
          setAdminPage(true);
          window.history.pushState({}, '', '/admin');
        }}
      />

      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <Sidebar
          collapsed={sidebarCollapsed}
          activeTab={activeTab}
          activeDetail={activeDetail}
          onSelectTab={handleSelectTab}
          onOpenDetail={handleOpenDetail}
          playlists={playlists}
          likedCount={likedIds.size}
          onCreatePlaylist={openCreatePlaylistModal}
          onPlayPlaylist={handlePlayPlaylist}
          onOpenUpload={() => openUploadModal()}
          onOpenLegal={(kind) => {
            setAdminPage(false);
            setLegalPage(kind);
            window.history.pushState({}, '', `/${kind}`);
          }}
          canModerate={user.role === 'moderator' || user.role === 'admin'}
          onOpenModeration={() => {
            setLegalPage(null);
            setAdminPage(true);
            window.history.pushState({}, '', '/admin');
          }}
        />

        <main className="flex-1 overflow-y-auto bg-[#030303]">
          {!isOnline && (
            <div
              role="status"
              className="bg-[#ff9800]/15 border-b border-[#ff9800]/30 text-[#ffcc80] px-4 py-2 text-xs sm:text-sm flex items-center justify-center gap-2"
            >
              <WifiOff className="w-4 h-4 shrink-0" />
              <span>오프라인 상태입니다. 네트워크 연결을 확인해주세요.</span>
            </div>
          )}
          {adminPage ? (
            <AdminModerationView
              userRole={user.role}
              onBack={() => {
                setAdminPage(false);
                window.history.pushState({}, '', '/');
              }}
              onNotify={showToast}
            />
          ) : legalPage ? (
            <LegalView
              kind={legalPage}
              onBack={() => {
                setLegalPage(null);
                window.history.pushState({}, '', '/');
              }}
              onSwitchKind={(nextKind) => {
                setLegalPage(nextKind);
                window.history.pushState({}, '', `/${nextKind}`);
              }}
            />
          ) : submittedSearch ? (
            <SearchView
              query={submittedSearch}
              tracks={publicTracks}
              albums={dynamicAlbums}
              artists={dynamicArtists}
              playlists={playlists}
              onPlayTrack={playTrack}
              onOpenDetail={handleOpenDetail}
              onSelectQuery={(rq) => {
                setSearchQuery(rq);
                setSubmittedSearch(rq);
              }}
              onClearSearch={() => {
                setSubmittedSearch('');
                setSearchQuery('');
              }}
            />
          ) : activeDetail ? (
            <DetailViewPage
              detail={activeDetail}
              tracks={publicTracks}
              albums={dynamicAlbums}
              artists={dynamicArtists}
              playlists={playlists}
              likedIds={likedIds}
              subscribedArtistIds={subscribedArtistIds}
              currentTrackId={currentTrack.id}
              isPlaying={isPlaying}
              onBack={() => setActiveDetail(null)}
              onPlayTrack={playTrack}
              onShufflePlay={handleShufflePlay}
              onToggleLike={toggleLike}
              onToggleSubscribeArtist={toggleSubscribeArtist}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
              onRemoveFromPlaylist={handleRemoveFromPlaylist}
              onDeletePlaylist={handleDeletePlaylist}
              onOpenDetail={handleOpenDetail}
              onPlayNextInQueue={handlePlayNextInQueue}
              onAddToQueue={handleAddToQueue}
              onShareTrack={handleShareTrack}
              onReportTrack={handleReportTrack}
            />
          ) : activeTab === 'home' ? (
            <HomeView
              selectedMood={selectedMood}
              onSelectMood={setSelectedMood}
              tracks={visibleTracks}
              recentlyPlayedTracks={recentlyPlayedTracks}
              recommendedTracks={recommendedTracks}
              albums={dynamicAlbums}
              artists={dynamicArtists}
              playlists={playlists}
              currentTrackId={currentTrack.id}
              isPlaying={isPlaying}
              likedIds={likedIds}
              onPlayTrack={playTrack}
              onPlayPlaylist={handlePlayPlaylist}
              onPlayAlbum={handlePlayAlbum}
              onOpenDetail={handleOpenDetail}
              onToggleLike={toggleLike}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
              onOpenUpload={() => openUploadModal(null)}
              onCopyPrompt={handleCopyPrompt}
              onRemixPrompt={(track) => openUploadModal(track)}
              onPlayNextInQueue={handlePlayNextInQueue}
              onAddToQueue={handleAddToQueue}
              onShareTrack={handleShareTrack}
              onReportTrack={handleReportTrack}
              onBlockCreator={handleBlockCreator}
              hasMoreTracks={hasMoreTracks}
              loadingMoreTracks={loadingMoreTracks}
              onLoadMoreTracks={loadMoreTracks}
            />
          ) : activeTab === 'explore' ? (
            <ExploreView
              albums={dynamicAlbums}
              tracks={publicTracks}
              onPlayTrack={playTrack}
              onPlayAlbum={handlePlayAlbum}
              onOpenDetail={handleOpenDetail}
              onSelectMoodAndGoHome={(mood) => {
                setSelectedMood(mood);
                setActiveTab('home');
              }}
            />
          ) : activeTab === 'samples' ? (
            <SamplesView
              tracks={publicTracks}
              currentTrackId={currentTrack.id}
              isPlaying={isPlaying}
              likedIds={likedIds}
              onPlayTrack={playTrack}
              onTogglePlay={togglePlay}
              onToggleLike={toggleLike}
              onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
            />
          ) : activeTab === 'studio' ? (
            <CreatorStudioView
              user={user}
              tracks={tracks}
              onPlayTrack={playTrack}
              onOpenUpload={() => openUploadModal()}
              onOpenMembership={() => setMembershipModalOpen(true)}
              onTriggerAdTest={() => triggerAd(true)}
              onRedeemPoints={handleRedeemPoints}
              onWithdrawCreator={handleWithdrawCreator}
              onAppealTrack={async (track, appealNote) => {
                const res = await apiAppealTrack(track.id, appealNote);
                if (!res?.ok) {
                  showToast('이의 제기 접수에 실패했습니다. 잠시 후 다시 시도해 주세요.');
                  return;
                }
                setTracks((prev) =>
                  prev.map((t) =>
                    t.id === track.id
                      ? { ...t, moderationStatus: 'pending', moderationNote: null }
                      : t
                  )
                );
                showToast(`"${track.title}" 재검수 요청(반론 통지)이 접수되었습니다.`);
              }}
              onDeleteTrack={async (track) => {
                const res = await apiDeleteTrack(track.id);
                if (!res.ok) {
                  showToast('트랙 삭제에 실패했습니다. 잠시 후 다시 시도해 주세요.');
                  return;
                }
                setTracks((prev) => prev.filter((t) => t.id !== track.id));
                setQueue((prev) => prev.filter((t) => t.id !== track.id));
                showToast(`"${track.title}"이(가) 삭제되었습니다.`);
              }}
              onEditTrack={async (track, updates) => {
                const res = await apiUpdateTrack(track.id, {
                  title: updates.title,
                  genre: updates.genre,
                  moods: updates.moods,
                  lyrics: updates.lyrics,
                  ai_prompt: updates.aiPrompt,
                });
                if (!res.ok) {
                  showToast('트랙 정보 수정에 실패했습니다. 잠시 후 다시 시도해 주세요.');
                  return;
                }
                const applyUpdates = (t: Track): Track =>
                  t.id === track.id
                    ? {
                        ...t,
                        title: updates.title,
                        genre: updates.genre,
                        moods: updates.moods,
                        lyrics: updates.lyrics,
                        aiPrompt: updates.aiPrompt ?? t.aiPrompt,
                      }
                    : t;
                setTracks((prev) => prev.map(applyUpdates));
                setQueue((prev) => prev.map(applyUpdates));
                setCurrentTrack((prev) => applyUpdates(prev));
                showToast(`"${updates.title}" 정보가 수정되었습니다.`);
              }}
            />
          ) : (
            <LibraryView
              playlists={playlists}
              likedTracks={likedTracks}
              recentlyPlayedTracks={recentlyPlayedTracks}
              savedAlbums={dynamicAlbums}
              followedArtists={dynamicArtists.filter((a) => subscribedArtistIds.has(a.id))}
              onOpenDetail={handleOpenDetail}
              onPlayPlaylist={handlePlayPlaylist}
              onPlayTrack={playTrack}
              onCreatePlaylist={openCreatePlaylistModal}
            />
          )}
        </main>
      </div>

      <ExpandedPlayer
        isOpen={isExpanded}
        onClose={() => setIsExpanded(false)}
        currentTrack={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        queue={queue}
        allTracks={publicTracks}
        autoplay={autoplay}
        onToggleAutoplay={() => setAutoplay((a) => !a)}
        onSelectTrack={(track) => playTrack(track)}
        onSeek={seekTo}
        onMoveQueueItem={handleMoveQueueItem}
        onRemoveFromQueue={handleRemoveFromQueue}
        onOpenArtist={(artistId) => handleOpenDetail({ kind: 'artist', id: artistId })}
        onTipTrack={handleTipTrack}
        onVideoPlay={() => setIsPlaying(true)}
        onVideoPause={() => setIsPlaying(false)}
        onVideoTimeUpdate={(sec) => setCurrentTime(sec)}
        onVideoEnded={handleTrackEnd}
      />

      <AdBannerBar
        visible={adVisible}
        secondsLeft={adSecondsLeft}
        loggedIn={user.loggedIn}
        adProvider={adConfig.ad_provider}
        adsenseClientId={adConfig.adsense_client_id}
        adsenseSlotId={adConfig.adsense_slot_id}
        rewardedFp={adConfig.rewarded_ad_fp}
        onSkip={handleCompleteOrSkipAd}
        onUpgrade={() => setMembershipModalOpen(true)}
        onOpenLogin={() => setAuthModalOpen(true)}
      />

      <PlayerBar
        track={currentTrack}
        isPlaying={isPlaying}
        currentTime={currentTime}
        volume={volume}
        muted={muted}
        repeat={repeat}
        shuffle={shuffle}
        isLiked={likedIds.has(currentTrack.id)}
        isDisliked={dislikedIds.has(currentTrack.id)}
        isExpanded={isExpanded}
        onTogglePlay={togglePlay}
        onPrev={handlePrev}
        onNext={handleNext}
        onSeek={seekTo}
        onVolumeChange={handleVolumeChange}
        onToggleMute={toggleMute}
        onToggleRepeat={toggleRepeat}
        onToggleShuffle={() => setShuffle((s) => !s)}
        onToggleLike={toggleLike}
        onToggleDislike={toggleDislike}
        onToggleExpand={() => setIsExpanded((e) => !e)}
        onOpenArtist={(artistId) => handleOpenDetail({ kind: 'artist', id: artistId })}
        onOpenAlbum={(albumId) => handleOpenDetail({ kind: 'album', id: albumId })}
        onAddToPlaylist={(t) => setPlaylistTargetTrack(t)}
      />

      {/* Mobile Bottom Tab Bar (홈 · 샘플 · 둘러보기 · 보관함) */}
      <nav
        aria-label="모바일 내비게이션"
        className="md:hidden bg-[#0a0a0a] border-t border-white/[0.08] flex items-center justify-around pt-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shrink-0 z-40"
      >
        {(
          [
            { id: 'home', label: '홈', icon: Home },
            { id: 'samples', label: '샘플', icon: PlaySquare },
            { id: 'explore', label: '둘러보기', icon: Compass },
            { id: 'library', label: '보관함', icon: Library },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const isActive = activeTab === id && !activeDetail && !submittedSearch;
          return (
            <button
              key={id}
              type="button"
              onClick={() => handleSelectTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-3 py-1 text-[11px] transition-colors cursor-pointer ${
                isActive ? 'text-white font-semibold' : 'text-[#aaaaaa]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      <CreatePlaylistModal
        isOpen={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        onCreate={handleCreatePlaylist}
      />

      <UploadAiTrackModal
        isOpen={uploadModalOpen}
        defaultArtist={user.name}
        inspiredByTrack={remixSourceTrack}
        onClose={() => {
          setUploadModalOpen(false);
          setRemixSourceTrack(null);
        }}
        onUploadTrack={handleUploadAiTrack}
      />

      <MembershipModal
        isOpen={membershipModalOpen}
        user={user}
        onClose={() => setMembershipModalOpen(false)}
        onSelectTier={handleSelectTier}
        onAvatarUpdated={(avatarUrl) => {
          setUser((prev) => ({ ...prev, avatarUrl }));
          showToast(
            avatarUrl
              ? '프로필 이미지가 변경되었습니다!'
              : '프로필 이미지가 초기화되었습니다.'
          );
        }}
        onEmailVerified={() => {
          setUser((prev) => ({ ...prev, emailVerified: true }));
          showToast('이메일 인증이 완료되었습니다!');
        }}
        onDeleteAccount={handleDeleteAccount}
      />

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(apiUser) => {
          currentUserIdRef.current = apiUser.id;
          setUser({
            id: apiUser.id,
            loggedIn: true,
            name: apiUser.display_name,
            avatarUrl: apiUser.avatar_url ?? null,
            tier: apiUser.membership_tier,
            foxPoints: apiUser.fox_points,
            adViewsCount: apiUser.ad_views_count,
            creatorEarningsWon: apiUser.creator_earnings_won,
            emailVerified: Boolean(apiUser.email_verified),
            role: apiUser.role ?? 'user',
            createdAt: apiUser.created_at,
            trialEndsAt: apiUser.trial_ends_at ?? null,
          });
          setTracks((prev) =>
            prev.map((t) =>
              t.creatorUserId
                ? { ...t, uploadedByUser: t.creatorUserId === apiUser.id }
                : t
            )
          );
          syncLibraryFromServer(apiUser.display_name);
          syncMyTracksFromServer();
          showToast(`${apiUser.display_name}님, 환영합니다!`);
        }}
        onOfflineDemoLogin={(name) => {
          setUser((prev) => ({ ...prev, loggedIn: true, tier: 'free', name }));
          showToast(`${name}님(데모 세션)으로 로그인되었습니다.`);
        }}
        onOpenLegal={(kind) => {
          setAdminPage(false);
          setLegalPage(kind);
          window.history.pushState({}, '', `/${kind}`);
        }}
      />

      <AddToPlaylistModal
        track={playlistTargetTrack}
        playlists={playlists}
        onClose={() => setPlaylistTargetTrack(null)}
        onAddTrack={handleAddTrackToPlaylist}
        onOpenCreatePlaylist={openCreatePlaylistModal}
      />

      <ReportModal
        track={reportTargetTrack}
        onClose={() => setReportTargetTrack(null)}
        onSubmit={handleSubmitReport}
      />

      {toast && (
        <div className="fixed bottom-24 left-6 z-50 bg-[#282828] text-white text-sm px-4 py-2.5 rounded-lg shadow-xl border border-white/10">
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
