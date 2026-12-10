import { describe, expect, it } from 'vitest';
import { formatTime } from './format';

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
