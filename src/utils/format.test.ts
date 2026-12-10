import { describe, expect, it } from 'vitest';
import { formatTime, parsePlayCount } from './format';

describe('formatTime', () => {
  it('formats 0 and negative values as 0:00', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(-15)).toBe('0:00');
  });

  it('pads seconds below 10', () => {
    expect(formatTime(5)).toBe('0:05');
    expect(formatTime(65)).toBe('1:05');
  });

  it('floors fractional seconds and formats minutes accurately', () => {
    expect(formatTime(195.9)).toBe('3:15');
    expect(formatTime(600)).toBe('10:00');
  });
});

describe('parsePlayCount', () => {
  it('parses Korean and English play count strings for chart sorting', () => {
    expect(parsePlayCount('4,810만회')).toBe(48_100_000);
    expect(parsePlayCount('1,420만')).toBe(14_200_000);
    expect(parsePlayCount('890만')).toBe(8_900_000);
    expect(parsePlayCount('재생 42회')).toBe(42);
    expect(parsePlayCount('1.5K')).toBe(1_500);
    expect(parsePlayCount('')).toBe(0);
  });
});
