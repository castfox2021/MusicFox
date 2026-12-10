import { afterEach, describe, expect, it, vi } from 'vitest';
import { copyTextToClipboard } from './clipboard';

describe('copyTextToClipboard', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('uses navigator.clipboard.writeText when available', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });

    const ok = await copyTextToClipboard('https://musicfox.live/?track=1');
    expect(ok).toBe(true);
    expect(writeText).toHaveBeenCalledWith('https://musicfox.live/?track=1');
  });

  it('returns false gracefully when clipboard API fails and document is unavailable', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('denied'));
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.stubGlobal('document', undefined);

    const ok = await copyTextToClipboard('hello');
    expect(ok).toBe(false);
  });
});
