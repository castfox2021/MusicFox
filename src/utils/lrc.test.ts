import { describe, expect, it } from 'vitest';
import { parseLyricsWithTimestamps } from './lrc';

describe('parseLyricsWithTimestamps', () => {
  it('parses [mm:ss.xx] LRC timestamps accurately', () => {
    const result = parseLyricsWithTimestamps(
      ['[00:12.50] 첫 번째 가사', '[01:05] 두 번째 가사', '후렴구'],
      180
    );

    expect(result).toEqual([
      { timeSec: 12, text: '첫 번째 가사', hasTimestamp: true },
      { timeSec: 65, text: '두 번째 가사', hasTimestamp: true },
      { timeSec: 65, text: '후렴구', hasTimestamp: false },
    ]);
  });

  it('distributes plain lyrics evenly across duration when no LRC tags exist', () => {
    const result = parseLyricsWithTimestamps(['A', 'B', 'C'], 90);
    expect(result).toEqual([
      { timeSec: 0, text: 'A', hasTimestamp: false },
      { timeSec: 30, text: 'B', hasTimestamp: false },
      { timeSec: 60, text: 'C', hasTimestamp: false },
    ]);
  });

  it('handles empty lyric arrays safely', () => {
    expect(parseLyricsWithTimestamps([], 120)).toEqual([]);
  });
});
