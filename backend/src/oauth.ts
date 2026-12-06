import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';

export interface VerifiedSocialProfile {
  provider: 'google' | 'apple';
  sub: string;
  email: string;
  displayName: string;
}

export async function verifyGoogleIdToken(
  idToken: string
): Promise<VerifiedSocialProfile> {
  const res = await fetch(
    `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
  );
  if (!res.ok) {
    throw new Error('Invalid Google ID token');
  }
  const data = (await res.json()) as {
    sub?: string;
    email?: string;
    name?: string;
    aud?: string;
  };
  const expectedAud = process.env.GOOGLE_CLIENT_ID;
  if (expectedAud && data.aud !== expectedAud) {
    throw new Error('Google ID token audience mismatch');
  }
  if (!data.sub || !data.email) {
    throw new Error('Google token missing sub or email');
  }
  return {
    provider: 'google',
    sub: data.sub,
    email: data.email.toLowerCase(),
    displayName: data.name ?? data.email.split('@')[0],
  };
}

interface AppleJwk {
  kid: string;
  kty: string;
  n: string;
  e: string;
  alg?: string;
}

export async function verifyAppleIdToken(
  idToken: string,
  fallbackName?: string
): Promise<VerifiedSocialProfile> {
  const decodedHeader = jwt.decode(idToken, { complete: true }) as {
    header?: { kid?: string; alg?: string };
  } | null;
  const kid = decodedHeader?.header?.kid;
  if (!kid) {
    throw new Error('Apple ID token missing kid');
  }

  const keysRes = await fetch('https://appleid.apple.com/auth/keys');
  if (!keysRes.ok) {
    throw new Error('Failed to fetch Apple JWKS');
  }
  const { keys } = (await keysRes.json()) as { keys: AppleJwk[] };
  const jwk = keys.find((k) => k.kid === kid);
  if (!jwk) {
    throw new Error('Matching Apple public key not found');
  }

  const publicKey = crypto.createPublicKey({
    key: jwk as unknown as crypto.JsonWebKey,
    format: 'jwk',
  });

  const payload = jwt.verify(idToken, publicKey, {
    algorithms: ['RS256'],
    issuer: 'https://appleid.apple.com',
    audience: process.env.APPLE_CLIENT_ID || undefined,
  }) as { sub?: string; email?: string };

  if (!payload.sub) {
    throw new Error('Apple ID token missing sub');
  }

  const email = (
    payload.email ?? `${payload.sub}@privaterelay.appleid.com`
  ).toLowerCase();

  return {
    provider: 'apple',
    sub: payload.sub,
    email,
    displayName: fallbackName?.trim() || email.split('@')[0],
  };
}
