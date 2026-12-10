import crypto from 'node:crypto';
import type express from 'express';
import jwt from 'jsonwebtoken';
import { pool } from './db.js';

const JWT_SECRET = (() => {
  const secret = process.env.JWT_SECRET;
  if (!secret && process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be set in production');
  }
  return secret ?? 'musicfox-dev-jwt-secret-change-in-prod';
})();

export interface AuthPayload {
  userId: string;
  email: string;
  tokenVersion?: number;
}

export interface AuthedRequest extends express.Request {
  userId?: string;
  userEmail?: string;
}

export function signAuthToken(payload: AuthPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '30d' });
}

export function verifyAuthToken(token: string): AuthPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as AuthPayload;
  } catch {
    return null;
  }
}

export interface PlaySessionPayload {
  kind: 'play_session';
  jti: string;
  trackId: string;
  userId: string | null;
  startedAt: number;
}

export function signPlaySessionToken(params: {
  trackId: string;
  userId: string | null;
  startedAt?: number;
}): string {
  const payload: PlaySessionPayload = {
    kind: 'play_session',
    jti: crypto.randomUUID(),
    trackId: params.trackId,
    userId: params.userId,
    startedAt: params.startedAt ?? Date.now(),
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '6h' });
}

export function verifyPlaySessionTokenDetails(
  token: unknown,
  expected: { trackId: string; userId: string | null; minElapsedMs?: number }
): { valid: boolean; jti?: string } {
  if (typeof token !== 'string' || !token) return { valid: false };
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as PlaySessionPayload;
    if (decoded.kind !== 'play_session' || !decoded.jti) return { valid: false };
    if (decoded.trackId !== expected.trackId) return { valid: false };
    if ((decoded.userId ?? null) !== (expected.userId ?? null)) return { valid: false };
    const minElapsed = expected.minElapsedMs ?? 25_000;
    const elapsed = Date.now() - decoded.startedAt;
    if (!Number.isFinite(elapsed) || elapsed < minElapsed) return { valid: false };
    return { valid: true, jti: decoded.jti };
  } catch {
    return { valid: false };
  }
}

export function verifyPlaySessionToken(
  token: unknown,
  expected: { trackId: string; userId: string | null; minElapsedMs?: number }
): boolean {
  return verifyPlaySessionTokenDetails(token, expected).valid;
}

export interface AdSessionPayload {
  kind: 'ad_session';
  jti: string;
  userId: string;
  adType: string;
  startedAt: number;
}

export function signAdSessionToken(params: {
  userId: string;
  adType?: string;
  startedAt?: number;
}): string {
  const payload: AdSessionPayload = {
    kind: 'ad_session',
    jti: crypto.randomUUID(),
    userId: params.userId,
    adType: params.adType ?? 'rewarded',
    startedAt: params.startedAt ?? Date.now(),
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '1h' });
}

export function verifyAdSessionTokenDetails(
  token: unknown,
  expected: { userId: string; minElapsedMs?: number }
): { valid: boolean; jti?: string } {
  if (typeof token !== 'string' || !token) return { valid: false };
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as AdSessionPayload;
    if (decoded.kind !== 'ad_session' || !decoded.jti) return { valid: false };
    if (decoded.userId !== expected.userId) return { valid: false };
    const minElapsed = expected.minElapsedMs ?? 4000;
    const elapsed = Date.now() - decoded.startedAt;
    if (!Number.isFinite(elapsed) || elapsed < minElapsed) return { valid: false };
    return { valid: true, jti: decoded.jti };
  } catch {
    return { valid: false };
  }
}

export async function requireAuth(
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  const payload = verifyAuthToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Invalid or expired token' });
    return;
  }
  try {
    const userRes = await pool.query('SELECT token_version FROM users WHERE id = $1', [
      payload.userId,
    ]);
    const row = userRes.rows[0];
    if (!row || Number(row.token_version ?? 1) !== (payload.tokenVersion ?? 1)) {
      res.status(401).json({ error: 'Session invalidated. Please sign in again.' });
      return;
    }
  } catch {
    res.status(500).json({ error: 'Authentication verification failed' });
    return;
  }
  req.userId = payload.userId;
  req.userEmail = payload.email;
  next();
}

export async function optionalAuth(
  req: AuthedRequest,
  _res: express.Response,
  next: express.NextFunction
) {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const token = header.slice('Bearer '.length).trim();
    const payload = verifyAuthToken(token);
    if (payload) {
      try {
        const userRes = await pool.query('SELECT token_version FROM users WHERE id = $1', [
          payload.userId,
        ]);
        const row = userRes.rows[0];
        if (row && Number(row.token_version ?? 1) === (payload.tokenVersion ?? 1)) {
          req.userId = payload.userId;
          req.userEmail = payload.email;
        }
      } catch {
        // leave unauthenticated on transient DB failure
      }
    }
  }
  next();
}
