import { getAuthToken } from './api';

const API_BASE =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';

const PRESIGN_TIMEOUT_MS = 15_000;
const UPLOAD_TIMEOUT_MS = 120_000;

export interface UploadedMediaResult {
  key: string | null;
  previewUrl: string;
  mode: 'r2' | 'local' | 'browser-blob';
  failed?: boolean;
}

function defaultContentType(mediaKind: 'audio' | 'video' | 'thumbnail'): string {
  if (mediaKind === 'video') return 'video/mp4';
  if (mediaKind === 'thumbnail') return 'image/jpeg';
  return 'audio/mpeg';
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    globalThis.clearTimeout(timer);
  }
}

export async function uploadMediaFile(
  file: File,
  mediaKind: 'audio' | 'video' | 'thumbnail'
): Promise<UploadedMediaResult> {
  const blobUrl = URL.createObjectURL(file);

  try {
    const token = getAuthToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const contentType = file.type || defaultContentType(mediaKind);

    const presignRes = await fetchWithTimeout(
      `${API_BASE}/media/upload-url`,
      {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fileName: file.name,
          contentType,
          mediaKind,
        }),
      },
      PRESIGN_TIMEOUT_MS
    );

    if (!presignRes.ok) {
      return { key: null, previewUrl: blobUrl, mode: 'browser-blob', failed: true };
    }

    const { uploadUrl, key, mode } = (await presignRes.json()) as {
      uploadUrl: string;
      key: string;
      mode: 'r2' | 'local';
    };

    const putRes = await fetchWithTimeout(
      uploadUrl,
      {
        method: 'PUT',
        headers: {
          'Content-Type': contentType,
        },
        body: file,
      },
      UPLOAD_TIMEOUT_MS
    );

    if (!putRes.ok) {
      return { key: null, previewUrl: blobUrl, mode: 'browser-blob', failed: true };
    }

    return { key, previewUrl: blobUrl, mode, failed: false };
  } catch {
    return { key: null, previewUrl: blobUrl, mode: 'browser-blob', failed: true };
  }
}
