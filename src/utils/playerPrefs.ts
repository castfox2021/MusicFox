import type { RepeatMode } from '../types/music';

const PREFS_KEY = 'musicfox_player_prefs';

export interface PlayerPrefs {
  volume: number;
  muted: boolean;
  repeat: RepeatMode;
  shuffle: boolean;
  autoplay: boolean;
  sidebarCollapsed: boolean;
}

export const DEFAULT_PLAYER_PREFS: PlayerPrefs = {
  volume: 0.75,
  muted: false,
  repeat: 'off',
  shuffle: false,
  autoplay: true,
  sidebarCollapsed: false,
};

export function loadPlayerPrefs(): PlayerPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PLAYER_PREFS;
    const parsed = JSON.parse(raw) as Partial<PlayerPrefs> | null;
    if (!parsed || typeof parsed !== 'object') return DEFAULT_PLAYER_PREFS;

    const vol =
      typeof parsed.volume === 'number' && Number.isFinite(parsed.volume)
        ? Math.max(0, Math.min(1, parsed.volume))
        : DEFAULT_PLAYER_PREFS.volume;
    const repeat: RepeatMode =
      parsed.repeat === 'off' || parsed.repeat === 'all' || parsed.repeat === 'one'
        ? parsed.repeat
        : DEFAULT_PLAYER_PREFS.repeat;

    return {
      volume: vol,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : DEFAULT_PLAYER_PREFS.muted,
      repeat,
      shuffle:
        typeof parsed.shuffle === 'boolean' ? parsed.shuffle : DEFAULT_PLAYER_PREFS.shuffle,
      autoplay:
        typeof parsed.autoplay === 'boolean' ? parsed.autoplay : DEFAULT_PLAYER_PREFS.autoplay,
      sidebarCollapsed:
        typeof parsed.sidebarCollapsed === 'boolean'
          ? parsed.sidebarCollapsed
          : DEFAULT_PLAYER_PREFS.sidebarCollapsed,
    };
  } catch {
    return DEFAULT_PLAYER_PREFS;
  }
}

export function savePlayerPrefs(prefs: PlayerPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors in restricted environments
  }
}
