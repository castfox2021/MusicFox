import type { Album, Artist, Track } from '../types/music';

function slugifyCatalogKey(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9가-힣-_]/g, '');
  return normalized || 'unknown';
}

export function resolveArtistId(artistName: string, knownArtists: Artist[]): string {
  const trimmed = artistName.trim();
  const matched = knownArtists.find(
    (a) => a.name.toLowerCase() === trimmed.toLowerCase()
  );
  if (matched) return matched.id;
  return `art-${slugifyCatalogKey(trimmed)}`;
}

export function resolveAlbumId(
  artistName: string,
  albumTitle: string,
  knownAlbums: Album[]
): string {
  const trimmedAlbum = albumTitle.trim();
  const trimmedArtist = artistName.trim();
  const matched = knownAlbums.find(
    (a) =>
      a.title.toLowerCase() === trimmedAlbum.toLowerCase() &&
      a.artist.toLowerCase() === trimmedArtist.toLowerCase()
  );
  if (matched) return matched.id;
  return `alb-${slugifyCatalogKey(`${trimmedArtist}-${trimmedAlbum}`)}`;
}

export function buildDynamicCatalog(
  tracks: Track[],
  baseArtists: Artist[],
  baseAlbums: Album[]
): { artists: Artist[]; albums: Album[] } {
  const artistMap = new Map<string, Artist>();
  for (const a of baseArtists) {
    artistMap.set(a.id, a);
  }

  const albumMap = new Map<string, Album>();
  for (const al of baseAlbums) {
    albumMap.set(al.id, { ...al, trackIds: [...al.trackIds] });
  }

  for (const t of tracks) {
    if (!artistMap.has(t.artistId)) {
      artistMap.set(t.artistId, {
        id: t.artistId,
        name: t.artist,
        subscribers: '크리에이터 채널',
        genre: t.genre || 'AI 뮤직',
        bio: `${t.artist}의 오리지널 및 AI 창작 음악 채널입니다.`,
        accentColor: t.accentColor,
        secondaryColor: t.secondaryColor,
      });
    }

    const existingAlbum = albumMap.get(t.albumId);
    if (existingAlbum) {
      if (!existingAlbum.trackIds.includes(t.id)) {
        existingAlbum.trackIds.push(t.id);
      }
    } else {
      albumMap.set(t.albumId, {
        id: t.albumId,
        title: t.album,
        artist: t.artist,
        artistId: t.artistId,
        year: t.year || 2026,
        type: t.mediaType === 'video' ? '싱글' : '싱글',
        accentColor: t.accentColor,
        secondaryColor: t.secondaryColor,
        artPattern: t.artPattern,
        trackIds: [t.id],
      });
    }
  }

  return {
    artists: Array.from(artistMap.values()),
    albums: Array.from(albumMap.values()),
  };
}
