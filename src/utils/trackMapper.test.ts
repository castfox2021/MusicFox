import { describe, expect, it } from 'vitest';
import {
  mapApiTrackRow,
  mergeMyTracks,
  mergeRefreshedCatalogTracks,
} from './trackMapper';

describe('mapApiTrackRow', () => {
  it('maps server track row and marks uploadedByUser when creator matches', () => {
    const mapped = mapApiTrackRow(
      {
        id: 'trk-db-1',
        creator_user_id: 'usr-1',
        title: '네온 밤',
        artist: 'FoxCreator',
        album: 'AI Creator Single',
        genre: '신스팝',
        moods: ['드라이브'],
        duration_sec: 210,
        is_ai_generated: true,
        ai_tool: 'Suno v4',
        ai_prompt: 'synthwave night drive',
        plays_count: 42,
        earnings_won: 360,
        moderation_status: 'pending',
        moderation_note: null,
      },
      'usr-1'
    );

    expect(mapped.id).toBe('trk-db-1');
    expect(mapped.uploadedByUser).toBe(true);
    expect(mapped.moderationStatus).toBe('pending');
    expect(mapped.plays).toBe('재생 42회');
    expect(mapped.earningsWon).toBe(360);
  });

  it('defaults moderationStatus to approved and uploadedByUser to false for others', () => {
    const mapped = mapApiTrackRow(
      {
        id: 'trk-db-2',
        creator_user_id: 'usr-other',
        title: '새벽 감성',
        artist: 'OtherArtist',
        album: 'Single',
        genre: '로파이',
        moods: [],
        duration_sec: 0,
        is_ai_generated: false,
      },
      'usr-1'
    );

    expect(mapped.uploadedByUser).toBe(false);
    expect(mapped.moderationStatus).toBe('approved');
    expect(mapped.durationSec).toBe(195);
    expect(mapped.moods).toEqual(['휴식']);
  });

  it('updates existing tracks and prunes unapproved tracks on catalog refresh', () => {
    const seed = mapApiTrackRow({
      id: 'trk-1',
      title: 'Seed Track',
      artist: 'Fox',
      album: 'Album',
      genre: '신스팝',
      moods: ['휴식'],
      duration_sec: 180,
      is_ai_generated: true,
    });
    const revokingTrack = mapApiTrackRow({
      id: 'db-revoked',
      title: 'Now Rejected',
      artist: 'Other',
      album: 'Single',
      genre: '신스팝',
      moods: ['휴식'],
      duration_sec: 180,
      is_ai_generated: true,
    });
    const myPending = mapApiTrackRow(
      {
        id: 'db-mine',
        creator_user_id: 'usr-1',
        title: 'My Pending',
        artist: 'Me',
        album: 'Single',
        genre: '신스팝',
        moods: ['휴식'],
        duration_sec: 180,
        is_ai_generated: true,
        moderation_status: 'pending',
      },
      'usr-1'
    );
    const updatedApproved = mapApiTrackRow({
      id: 'db-approved',
      title: 'Approved Title v2',
      artist: 'Creator',
      album: 'Single',
      genre: '신스팝',
      moods: ['휴식'],
      duration_sec: 200,
      is_ai_generated: true,
    });
    const prevApproved = { ...updatedApproved, title: 'Approved Title v1' };

    const merged = mergeRefreshedCatalogTracks(
      [prevApproved, revokingTrack, myPending, seed],
      [updatedApproved],
      new Set(['trk-1'])
    );

    expect(merged.map((t) => t.id)).toEqual(['db-approved', 'db-mine', 'trk-1']);
    expect(merged[0].title).toBe('Approved Title v2');

    const withMine = mergeMyTracks(merged, [{ ...myPending, moderationStatus: 'rejected' }]);
    expect(withMine.find((t) => t.id === 'db-mine')?.moderationStatus).toBe('rejected');
  });

  it('deduplicates local seed tracks when a DB track shares the same title and artist', () => {
    const localSeed = mapApiTrackRow({
      id: 'trk-1',
      title: '새벽 두 시의 여우',
      artist: 'Fox Noir',
      album: 'Neon Seoul',
      genre: '신스팝',
      moods: ['새벽'],
      duration_sec: 195,
      is_ai_generated: true,
    });
    const dbDuplicate = mapApiTrackRow({
      id: 'uuid-db-1',
      title: '새벽 두 시의 여우',
      artist: 'Fox Noir',
      album: 'Neon Seoul',
      genre: '신스팝',
      moods: ['새벽'],
      duration_sec: 195,
      is_ai_generated: true,
    });

    const merged = mergeRefreshedCatalogTracks(
      [localSeed],
      [dbDuplicate],
      new Set(['trk-1'])
    );

    expect(merged.map((t) => t.id)).toEqual(['uuid-db-1']);
  });
});
