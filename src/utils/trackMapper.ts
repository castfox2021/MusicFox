import { ALBUMS, ARTISTS } from '../data/catalog';
import type { ApiTrackRow } from '../services/api';
import type { MoodFilter, Track } from '../types/music';
import { resolveAlbumId, resolveArtistId } from './catalog';

export function mapApiTrackRow(
  r: ApiTrackRow,
  currentUserId?: string
): Track {
  const artistName = r.artist || 'FoxCreator';
  const albumTitle = r.album || 'AI Creator Single';
  return {
    id: String(r.id),
    title: r.title,
    artist: artistName,
    artistId: resolveArtistId(artistName, ARTISTS),
    album: albumTitle,
    albumId: resolveAlbumId(artistName, albumTitle, ALBUMS),
    year: 2026,
    durationSec: Number(r.duration_sec) || 195,
    plays: `재생 ${Number(r.plays_count ?? 0).toLocaleString()}회`,
    genre: r.genre || '신스팝',
    moods: (r.moods?.length ? r.moods : ['휴식']) as MoodFilter[],
    accentColor: r.accent_color || '#ff4e45',
    secondaryColor: r.secondary_color || '#2b1055',
    artPattern: 'fox',
    audio: {
      bpm: 104,
      rootMidi: 57,
      scale: 'minor',
      chords: [
        [57, 60, 64, 67],
        [53, 57, 60, 64],
        [55, 59, 62, 67],
        [52, 55, 59, 64],
      ],
      synthType: 'chill',
    },
    lyrics:
      Array.isArray(r.lyrics) && r.lyrics.length > 0
        ? r.lyrics
        : [r.ai_prompt || '크리에이터가 업로드한 오리지널 트랙입니다.'],
    isAiGenerated: r.is_ai_generated,
    aiTool: r.ai_tool,
    aiPrompt: r.ai_prompt,
    audioUrl: r.audio_url,
    thumbnailUrl: r.thumbnail_url ?? null,
    audioKey: r.audio_key ?? null,
    videoKey: r.video_key ?? null,
    thumbnailKey: r.thumbnail_key ?? null,
    mediaType: r.media_type ?? 'audio',
    creatorUserId: r.creator_user_id ?? null,
    uploadedByUser: Boolean(
      currentUserId &&
        r.creator_user_id &&
        r.creator_user_id === currentUserId
    ),
    moderationStatus: r.moderation_status ?? 'approved',
    moderationNote: r.moderation_note ?? null,
    earningsWon: Number(r.earnings_won ?? 0),
    adImpressions: Number(r.ad_impressions ?? 0),
  };
}

function trackIdentityKey(track: Pick<Track, 'title' | 'artist'>): string {
  return `${track.title.trim().toLowerCase()}::${track.artist.trim().toLowerCase()}`;
}

export function mergeRefreshedCatalogTracks(
  prev: Track[],
  approvedTracks: Track[],
  seedIds: Set<string>,
  options?: { pruneUnlisted?: boolean }
): Track[] {
  const approvedById = new Map(approvedTracks.map((m) => [m.id, m]));
  const approvedByIdentity = new Set(approvedTracks.map(trackIdentityKey));
  const prune = options?.pruneUnlisted ?? true;
  const updatedPrev = prev
    .filter((t) => {
      if (seedIds.has(t.id) && !approvedById.has(t.id) && approvedByIdentity.has(trackIdentityKey(t))) {
        return false;
      }
      return (
        !prune ||
        seedIds.has(t.id) ||
        Boolean(t.uploadedByUser) ||
        approvedById.has(t.id)
      );
    })
    .map((t) => approvedById.get(t.id) ?? t);
  const existingIds = new Set(updatedPrev.map((t) => t.id));
  const newFromDb = approvedTracks.filter((m) => !existingIds.has(m.id));
  return [...newFromDb, ...updatedPrev];
}

export function mergeMyTracks(prev: Track[], myTracks: Track[]): Track[] {
  const byId = new Map(myTracks.map((m) => [m.id, m]));
  const updatedPrev = prev.map((t) => byId.get(t.id) ?? t);
  const existingIds = new Set(updatedPrev.map((t) => t.id));
  const newMine = myTracks.filter((m) => !existingIds.has(m.id));
  return [...newMine, ...updatedPrev];
}
