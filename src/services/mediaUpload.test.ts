import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadMediaFile } from './mediaUpload';

describe('uploadMediaFile', () => {
  beforeEach(() => {
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:mock-preview'),
      revokeObjectURL: vi.fn(),
    });
    vi.stubGlobal('localStorage', {
      getItem: () => 'test-jwt',
      setItem: vi.fn(),
      removeItem: vi.fn(),
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns failed: true when presign fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(new Response(null, { status: 401 }))
    );

    const file = new File(['abc'], 'song.mp3', { type: 'audio/mpeg' });
    const res = await uploadMediaFile(file, 'audio');

    expect(res.failed).toBe(true);
    expect(res.key).toBeNull();
    expect(res.mode).toBe('browser-blob');
  });

  it('returns failed: true when binary PUT fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              uploadUrl: 'https://r2.example.com/put',
              key: 'audio/123.mp3',
              mode: 'r2',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        )
        .mockResolvedValueOnce(new Response(null, { status: 500 }))
    );

    const file = new File(['abc'], 'song.mp3', { type: 'audio/mpeg' });
    const res = await uploadMediaFile(file, 'audio');

    expect(res.failed).toBe(true);
    expect(res.key).toBeNull();
  });

  it('returns key and failed: false when presign and PUT succeed', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce(
          new Response(
            JSON.stringify({
              uploadUrl: 'https://r2.example.com/put',
              key: 'audio/123.mp3',
              mode: 'r2',
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        )
        .mockResolvedValueOnce(new Response(null, { status: 200 }))
    );

    const file = new File(['abc'], 'song.mp3', { type: 'audio/mpeg' });
    const res = await uploadMediaFile(file, 'audio');

    expect(res).toEqual({
      key: 'audio/123.mp3',
      previewUrl: 'blob:mock-preview',
      mode: 'r2',
      failed: false,
    });
  });
});
