import { describe, expect, it } from 'vitest';
import { buildDynamicCatalog, resolveAlbumId, resolveArtistId } from './catalog';
import type { Album, Artist, Track } from '../types/music';

const baseArtists: Artist[] = [
  {
    id: 'art-fox-noir',
    name: 'Fox Noir',
    subscribers: '120만',
    genre: '신스웨이브',
    bio: 'bio',
    accentColor: '#ff4e45',
    secondaryColor: '#2b1055',
  },
];

const baseAlbums: Album[] = [
  {
    id: 'alb-midnight',
    title: 'Midnight Fox',
    artist: 'Fox Noir',
    artistId: 'art-fox-noir',
    year: 2026,
    type: '앨범',
    accentColor: '#ff4e45',
    secondaryColor: '#2b1055',
    artPattern: 'fox',
    trackIds: ['trk-1'],
  },
];

describe('catalog utilities', () => {
  it('resolves known artist and album case-insensitively', () => {
    expect(resolveArtistId('  fox noir ', baseArtists)).toBe('art-fox-noir');
    expect(resolveAlbumId('FOX NOIR', 'midnight fox', baseAlbums)).toBe('alb-midnight');
  });

  it('slugifies unknown artist and album keys including Korean characters', () => {
    expect(resolveArtistId('네온 여우!', baseArtists)).toBe('art-네온-여우');
    expect(resolveAlbumId('네온 여우', '새벽 드라이브', baseAlbums)).toBe(
      'alb-네온-여우-새벽-드라이브'
    );
  });

  it('builds dynamic artists and albums without mutating base inputs', () => {
    const newTrack: Track = {
      id: 'trk-custom',
      title: 'Custom Song',
      artist: '새 아티스트',
      artistId: 'art-새-아티스트',
      album: '첫 싱글',
      albumId: 'alb-새-아티스트-첫-싱글',
      year: 2026,
      durationSec: 180,
      plays: '재생 10회',
      genre: '로파이',
      moods: ['휴식'],
      accentColor: '#ff0000',
      secondaryColor: '#000000',
      artPattern: 'fox',
      audio: {
        bpm: 100,
        rootMidi: 60,
        scale: 'minor',
        chords: [[60, 63, 67]],
        synthType: 'chill',
      },
      lyrics: [],
    };

    const result = buildDynamicCatalog([newTrack], baseArtists, baseAlbums);
    expect(result.artists).toHaveLength(2);
    expect(result.albums).toHaveLength(2);
    expect(baseAlbums[0].trackIds).toEqual(['trk-1']);
  });
});
