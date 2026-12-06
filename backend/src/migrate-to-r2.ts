import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { PutObjectCommand } from '@aws-sdk/client-s3';
import {
  getR2Bucket,
  getR2Client,
  isR2Enabled,
  LOCAL_MEDIA_ROOT,
} from './storage.js';

dotenv.config();

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walkFiles(full));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

function guessContentType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.ogg') return 'audio/ogg';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.webm') return 'video/webm';
  return 'application/octet-stream';
}

async function migrate() {
  if (!isR2Enabled()) {
    console.error(
      'Missing R2 env vars (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET).'
    );
    process.exit(1);
  }

  const files = walkFiles(LOCAL_MEDIA_ROOT);
  if (files.length === 0) {
    console.log(`No files found in ${LOCAL_MEDIA_ROOT}. Nothing to migrate.`);
    return;
  }

  const client = getR2Client();
  const bucket = getR2Bucket();
  console.log(`Migrating ${files.length} files from ${LOCAL_MEDIA_ROOT} to R2 bucket "${bucket}"...`);

  let uploaded = 0;
  for (const fullPath of files) {
    const key = path.relative(LOCAL_MEDIA_ROOT, fullPath).split(path.sep).join('/');
    const body = fs.readFileSync(fullPath);
    const contentType = guessContentType(fullPath);

    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      })
    );

    uploaded++;
    console.log(`[${uploaded}/${files.length}] Uploaded -> ${key} (${contentType})`);
  }

  console.log('Migration complete!');
}

migrate().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
