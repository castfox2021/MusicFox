import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_PLAYER_PREFS, loadPlayerPrefs, savePlayerPrefs } from './playerPrefs';

describe('playerPrefs', () => {
  const storage = new Map<string, string>();

  beforeEach(() => {
    storage.clear();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => {
        storage.set(k, v);
      },
      removeItem: (k: string) => {
        storage.delete(k);
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('returns defaults when storage is empty or corrupted', () => {
    expect(loadPlayerPrefs()).toEqual(DEFAULT_PLAYER_PREFS);
    storage.set('musicfox_player_prefs', '{invalid-json');
    expect(loadPlayerPrefs()).toEqual(DEFAULT_PLAYER_PREFS);
  });

  it('clamps volume and validates repeat mode when loading', () => {
    storage.set(
      'musicfox_player_prefs',
      JSON.stringify({
        volume: 5,
        muted: true,
        repeat: 'invalid',
        shuffle: true,
        autoplay: false,
        sidebarCollapsed: true,
      })
    );

    expect(loadPlayerPrefs()).toEqual({
      volume: 1,
      muted: true,
      repeat: 'off',
      shuffle: true,
      autoplay: false,
      sidebarCollapsed: true,
    });
  });

  it('saves and reloads valid player preferences', () => {
    const custom = {
      volume: 0.4,
      muted: false,
      repeat: 'one' as const,
      shuffle: true,
      autoplay: false,
      sidebarCollapsed: true,
    };
    savePlayerPrefs(custom);
    expect(loadPlayerPrefs()).toEqual(custom);
  });
});
