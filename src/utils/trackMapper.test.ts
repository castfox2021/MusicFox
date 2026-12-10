import { describe, expect, it } from 'vitest';
import { mapApiTrackRow } from './trackMapper';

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
});
