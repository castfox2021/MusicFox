import { getAuthToken } from './api';

const API_BASE =
  import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000/api';

export interface UploadedMediaResult {
  key: string | null;
  previewUrl: string;
  mode: 'r2' | 'local' | 'browser-blob';
}

export async function uploadMediaFile(
  file: File,
  mediaKind: 'audio' | 'video'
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

    const presignRes = await fetch(`${API_BASE}/media/upload-url`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type || (mediaKind === 'video' ? 'video/mp4' : 'audio/mpeg'),
        mediaKind,
      }),
    });

    if (!presignRes.ok) {
      return { key: null, previewUrl: blobUrl, mode: 'browser-blob' };
    }

    const { uploadUrl, key, mode } = (await presignRes.json()) as {
      uploadUrl: string;
      key: string;
      mode: 'r2' | 'local';
    };

    const putRes = await fetch(uploadUrl, {
      method: 'PUT',
      headers: {
        'Content-Type': file.type || (mediaKind === 'video' ? 'video/mp4' : 'audio/mpeg'),
      },
      body: file,
    });

    if (!putRes.ok) {
      return { key: null, previewUrl: blobUrl, mode: 'browser-blob' };
    }

    return { key, previewUrl: blobUrl, mode };
  } catch {
    return { key: null, previewUrl: blobUrl, mode: 'browser-blob' };
  }
}
