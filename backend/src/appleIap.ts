import crypto from 'node:crypto';

export interface AppleStoreKit2Payload {
  transactionId?: string;
  originalTransactionId?: string;
  bundleId?: string;
  productId?: string;
  expiresDate?: number;
  revocationDate?: number;
  environment?: string;
}

export interface AppleVerificationResult {
  valid: boolean;
  externalSubId: string;
  expiresDate: Date;
  reason?: string;
}

export function isJwsToken(token: string): boolean {
  const parts = token.trim().split('.');
  return parts.length === 3 && parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p));
}

function decodeBase64UrlJson<T>(segment: string): T {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/');
  const json = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(json) as T;
}

export function validateStoreKit2Payload(
  payload: AppleStoreKit2Payload,
  options?: {
    expectedBundleId?: string;
    expectedProductId?: string;
    nowMs?: number;
  }
): AppleVerificationResult {
  const expectedBundle =
    options?.expectedBundleId ??
    process.env.APPLE_BUNDLE_ID ??
    'com.castfox.musicfox';
  const expectedProduct =
    options?.expectedProductId ??
    process.env.APPLE_IAP_PRODUCT_ID ??
    'musicfox_premium_monthly';
  const nowMs = options?.nowMs ?? Date.now();

  const txId = payload.originalTransactionId ?? payload.transactionId ?? '';
  const expiresMs = Number(payload.expiresDate ?? 0);

  if (!txId) {
    return {
      valid: false,
      externalSubId: '',
      expiresDate: new Date(0),
      reason: 'Missing Apple transaction identifier',
    };
  }
  if (payload.bundleId !== expectedBundle) {
    return {
      valid: false,
      externalSubId: `ios_${txId}`,
      expiresDate: new Date(expiresMs || 0),
      reason: `Bundle ID mismatch (${payload.bundleId ?? 'unknown'})`,
    };
  }
  if (payload.productId !== expectedProduct) {
    return {
      valid: false,
      externalSubId: `ios_${txId}`,
      expiresDate: new Date(expiresMs || 0),
      reason: `Product ID mismatch (${payload.productId ?? 'unknown'})`,
    };
  }
  if (payload.revocationDate) {
    return {
      valid: false,
      externalSubId: `ios_${txId}`,
      expiresDate: new Date(expiresMs || 0),
      reason: 'Apple subscription was revoked/refunded',
    };
  }
  if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
    return {
      valid: false,
      externalSubId: `ios_${txId}`,
      expiresDate: new Date(expiresMs || 0),
      reason: 'Apple subscription is expired',
    };
  }

  return {
    valid: true,
    externalSubId: `ios_${txId}`,
    expiresDate: new Date(expiresMs),
  };
}

export function verifySignedAppleJws<T>(
  jws: string,
  options?: { skipAppleRootCheck?: boolean }
): { valid: boolean; payload?: T; reason?: string } {
  const parts = jws.trim().split('.');
  if (parts.length !== 3) {
    return { valid: false, reason: 'Malformed Apple JWS token' };
  }

  try {
    const [headerB64, payloadB64, sigB64] = parts;
    const header = decodeBase64UrlJson<{ alg?: string; x5c?: string[] }>(headerB64);
    if (header.alg !== 'ES256' || !Array.isArray(header.x5c) || header.x5c.length < 2) {
      return { valid: false, reason: 'Invalid Apple JWS header or x5c certificate chain' };
    }

    const certs = header.x5c.map((derB64) => {
      const der = Buffer.from(derB64, 'base64');
      return new crypto.X509Certificate(der);
    });

    for (let i = 0; i < certs.length - 1; i++) {
      if (!certs[i].verify(certs[i + 1].publicKey)) {
        return { valid: false, reason: 'Apple x5c certificate chain verification failed' };
      }
    }

    if (!options?.skipAppleRootCheck) {
      const rootCert = certs[certs.length - 1];
      if (!rootCert.subject.includes('Apple') || !rootCert.issuer.includes('Apple')) {
        return { valid: false, reason: 'Untrusted Apple root certificate' };
      }
    }

    const sigPadded = sigB64.replace(/-/g, '+').replace(/_/g, '/');
    const sigBuf = Buffer.from(sigPadded, 'base64');
    const verified = crypto.verify(
      'sha256',
      Buffer.from(`${headerB64}.${payloadB64}`, 'utf8'),
      { key: certs[0].publicKey, dsaEncoding: 'ieee-p1363' },
      sigBuf
    );
    if (!verified) {
      return { valid: false, reason: 'Invalid Apple JWS signature' };
    }

    const payload = decodeBase64UrlJson<T>(payloadB64);
    return { valid: true, payload };
  } catch (err) {
    return { valid: false, reason: `Apple JWS verification error: ${String(err)}` };
  }
}

export function verifyAppleStoreKit2Jws(
  jws: string,
  options?: {
    expectedBundleId?: string;
    expectedProductId?: string;
    nowMs?: number;
    skipAppleRootCheck?: boolean;
  }
): AppleVerificationResult {
  const verified = verifySignedAppleJws<AppleStoreKit2Payload>(jws, {
    skipAppleRootCheck: options?.skipAppleRootCheck,
  });
  if (!verified.valid || !verified.payload) {
    return {
      valid: false,
      externalSubId: '',
      expiresDate: new Date(0),
      reason: verified.reason,
    };
  }
  return validateStoreKit2Payload(verified.payload, options);
}

export interface AppleNotificationV2Outer {
  notificationType?: string;
  subtype?: string;
  data?: {
    bundleId?: string;
    signedTransactionInfo?: string;
  };
}

export function verifyAppleServerNotificationV2(
  signedPayload: string,
  options?: { skipAppleRootCheck?: boolean }
): {
  valid: boolean;
  notificationType?: string;
  externalSubId?: string;
  expiresDate?: Date;
  action?: 'activate' | 'deactivate' | 'ignore';
  reason?: string;
} {
  const outer = verifySignedAppleJws<AppleNotificationV2Outer>(signedPayload, options);
  if (!outer.valid || !outer.payload) {
    return { valid: false, reason: outer.reason };
  }

  const signedTx = outer.payload.data?.signedTransactionInfo;
  if (!signedTx) {
    return { valid: false, reason: 'Missing signedTransactionInfo in Apple notification' };
  }

  const txVerified = verifySignedAppleJws<AppleStoreKit2Payload>(signedTx, options);
  if (!txVerified.valid || !txVerified.payload) {
    return { valid: false, reason: txVerified.reason };
  }

  const tx = txVerified.payload;
  const txId = tx.originalTransactionId ?? tx.transactionId;
  if (!txId) {
    return { valid: false, reason: 'Missing transactionId in Apple notification' };
  }

  const type = outer.payload.notificationType ?? '';
  const externalSubId = `ios_${txId}`;
  const expiresDate = new Date(Number(tx.expiresDate ?? 0));

  if (type === 'EXPIRED' || type === 'REVOKE' || type === 'REFUND') {
    return {
      valid: true,
      notificationType: type,
      externalSubId,
      expiresDate: new Date(),
      action: 'deactivate',
    };
  }

  if (
    type === 'SUBSCRIBED' ||
    type === 'DID_RENEW' ||
    type === 'OFFER_REDEEMED'
  ) {
    const validated = validateStoreKit2Payload(tx);
    return {
      valid: true,
      notificationType: type,
      externalSubId,
      expiresDate,
      action: validated.valid ? 'activate' : 'deactivate',
    };
  }

  return {
    valid: true,
    notificationType: type,
    externalSubId,
    expiresDate,
    action: 'ignore',
  };
}
