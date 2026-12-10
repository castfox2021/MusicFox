import { describe, expect, it } from 'vitest';
import { computeBufferSha256Hex, isPcmBufferSilent } from './audioInspection';

describe('audioInspection', () => {
  it('detects silent vs non-silent PCM buffers', () => {
    const silent = new Float32Array(1024);
    expect(isPcmBufferSilent(silent)).toBe(true);

    const active = new Float32Array(1024);
    for (let i = 0; i < active.length; i++) {
      active[i] = Math.sin(i * 0.1) * 0.25;
    }
    expect(isPcmBufferSilent(active)).toBe(false);
  });

  it('computes deterministic 64-char SHA-256 hex digest', async () => {
    const data = new TextEncoder().encode('musicfox-audio-sample').buffer;
    const hash1 = await computeBufferSha256Hex(data);
    const hash2 = await computeBufferSha256Hex(data);
    expect(hash1).toMatch(/^[a-f0-9]{64}$/);
    expect(hash1).toBe(hash2);
  });
});
