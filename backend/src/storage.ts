import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const LOCAL_MEDIA_ROOT = path.resolve(__dirname, '..', 'media');

export const PLAYBACK_TTL_SECONDS = 30 * 60; // 30 minutes
export const UPLOAD_TTL_SECONDS = 15 * 60; // 15 minutes

const SIGNING_SECRET =
  process.env.MEDIA_SIGNING_SECRET ?? 'musicfox-dev-signing-secret';

export function isR2Enabled(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET
  );
}

let cachedS3Client: S3Client | null = null;

export function getR2Client(): S3Client {
  if (!isR2Enabled()) {
    throw new Error('Cloudflare R2 environment variables are not configured');
  }
  if (!cachedS3Client) {
    cachedS3Client = new S3Client({
      region: 'auto',
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
    });
  }
  return cachedS3Client;
}

export function getR2Bucket(): string {
  return process.env.R2_BUCKET ?? 'musicfox-media';
}

export function buildMediaKey(
  kind: 'audio' | 'video' | 'thumbnail',
  fileName: string
): string {
  const safeBase = fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  const id = crypto.randomUUID();
  return `tracks/${kind}/${id}-${safeBase}`;
}

export function resolveSafeLocalPath(key: string): string {
  const normalized = key.replace(/^\/+/, '');
  const target = path.resolve(LOCAL_MEDIA_ROOT, normalized);
  if (!target.startsWith(LOCAL_MEDIA_ROOT + path.sep)) {
    throw new Error('Invalid media key path');
  }
  return target;
}

export function ensureLocalDirForKey(key: string): string {
  const target = resolveSafeLocalPath(key);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  return target;
}

export async function createPresignedUploadUrl(params: {
  key: string;
  contentType: string;
  apiOrigin: string;
}): Promise<{ mode: 'r2' | 'local'; key: string; uploadUrl: string; expiresInSec: number }> {
  const { key, contentType, apiOrigin } = params;

  if (isR2Enabled()) {
    const client = getR2Client();
    const command = new PutObjectCommand({
      Bucket: getR2Bucket(),
      Key: key,
      ContentType: contentType,
    });
    const uploadUrl = await getSignedUrl(client, command, {
      expiresIn: UPLOAD_TTL_SECONDS,
    });
    return { mode: 'r2', key, uploadUrl, expiresInSec: UPLOAD_TTL_SECONDS };
  }

  const exp = Math.floor(Date.now() / 1000) + UPLOAD_TTL_SECONDS;
  const sig = signLocalUpload(key, exp);
  return {
    mode: 'local',
    key,
    uploadUrl: `${apiOrigin}/api/media/local-upload?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`,
    expiresInSec: UPLOAD_TTL_SECONDS,
  };
}

function signLocalScoped(scope: 'stream' | 'upload', key: string, exp: number): string {
  return crypto
    .createHmac('sha256', SIGNING_SECRET)
    .update(`${scope}:${key}:${exp}`)
    .digest('hex');
}

function verifyLocalScoped(
  scope: 'stream' | 'upload',
  key: string,
  exp: number,
  sig: string
): boolean {
  if (!Number.isFinite(exp) || Date.now() > exp * 1000) return false;
  const expected = signLocalScoped(scope, key, exp);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(sig, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function signLocalStream(key: string, exp: number): string {
  return signLocalScoped('stream', key, exp);
}

export function verifyLocalStreamSignature(
  key: string,
  exp: number,
  sig: string
): boolean {
  return verifyLocalScoped('stream', key, exp, sig);
}

export function signLocalUpload(key: string, exp: number): string {
  return signLocalScoped('upload', key, exp);
}

export function verifyLocalUploadSignature(
  key: string,
  exp: number,
  sig: string
): boolean {
  return verifyLocalScoped('upload', key, exp, sig);
}

export async function createSignedPlaybackUrl(
  key: string,
  apiOrigin: string
): Promise<{ url: string; mode: 'r2' | 'local'; expiresInSec: number }> {
  if (isR2Enabled()) {
    const client = getR2Client();
    const command = new GetObjectCommand({
      Bucket: getR2Bucket(),
      Key: key,
    });
    const url = await getSignedUrl(client, command, {
      expiresIn: PLAYBACK_TTL_SECONDS,
    });
    return { url, mode: 'r2', expiresInSec: PLAYBACK_TTL_SECONDS };
  }

  const exp = Math.floor(Date.now() / 1000) + PLAYBACK_TTL_SECONDS;
  const sig = signLocalStream(key, exp);
  const url = `${apiOrigin}/api/media/stream?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}`;
  return { url, mode: 'local', expiresInSec: PLAYBACK_TTL_SECONDS };
}

const AVATAR_MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const AVATAR_EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
};

export function getAvatarMimeType(fileName: string): string {
  const ext = path.extname(fileName).replace('.', '').toLowerCase();
  return AVATAR_EXT_TO_MIME[ext] ?? 'application/octet-stream';
}

export async function saveAvatarBuffer(params: {
  userId: string;
  contentType: string;
  buffer: Buffer;
  apiOrigin: string;
}): Promise<{ fileName: string; avatarUrl: string }> {
  const normalizedType = params.contentType.split(';')[0].trim().toLowerCase();
  const ext = AVATAR_MIME_TO_EXT[normalizedType];
  if (!ext) {
    throw new Error('Unsupported image type. Use PNG, JPEG, WebP, or GIF.');
  }
  const fileName = `${params.userId}-${Date.now()}.${ext}`;
  const key = `avatars/${fileName}`;

  if (isR2Enabled()) {
    const client = getR2Client();
    await client.send(
      new PutObjectCommand({
        Bucket: getR2Bucket(),
        Key: key,
        Body: params.buffer,
        ContentType: normalizedType,
      })
    );
  } else {
    const targetPath = ensureLocalDirForKey(key);
    fs.writeFileSync(targetPath, params.buffer);
  }

  return {
    fileName,
    avatarUrl: `${params.apiOrigin}/api/avatars/${encodeURIComponent(fileName)}`,
  };
}

export async function computeStoredMediaSha256(key: string): Promise<string | null> {
  if (!key) return null;
  try {
    if (isR2Enabled()) {
      const client = getR2Client();
      const resp = await client.send(
        new GetObjectCommand({
          Bucket: getR2Bucket(),
          Key: key,
        })
      );
      if (!resp.Body) return null;
      const hash = crypto.createHash('sha256');
      for await (const chunk of resp.Body as AsyncIterable<Uint8Array>) {
        hash.update(chunk);
      }
      return hash.digest('hex');
    }

    const filePath = resolveSafeLocalPath(key);
    if (!fs.existsSync(filePath)) return null;
    return await new Promise<string>((resolve, reject) => {
      const hash = crypto.createHash('sha256');
      const stream = fs.createReadStream(filePath);
      stream.on('data', (chunk) => hash.update(chunk));
      stream.on('end', () => resolve(hash.digest('hex')));
      stream.on('error', reject);
    });
  } catch {
    return null;
  }
}
