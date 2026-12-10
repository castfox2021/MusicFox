import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyWebhookHmac } from '../src/payments.js';
import {
  signAdSessionToken,
  signAuthToken,
  signPlaySessionToken,
  verifyAdSessionTokenDetails,
  verifyAuthToken,
  verifyPlaySessionToken,
} from '../src/auth.js';
import { parseGooglePlaySubscriptionV2 } from '../src/googlePlay.js';
import {
  isJwsToken,
  validateStoreKit2Payload,
  verifyAppleStoreKit2Jws,
} from '../src/appleIap.js';
import {
  resolveSafeLocalPath,
  signLocalStream,
  signLocalUpload,
  verifyLocalStreamSignature,
  verifyLocalUploadSignature,
} from '../src/storage.js';
import {
  generateOneTimeCode,
  hashOneTimeToken,
  timingSafeEqualHex,
} from '../src/authTokens.js';

describe('Security & Storage Invariants', () => {
  it('verifyWebhookHmac rejects missing secret or signature', () => {
    assert.equal(verifyWebhookHmac('{"ok":true}', 'sig', undefined), false);
    assert.equal(verifyWebhookHmac('{"ok":true}', undefined, 'my-secret'), false);
    assert.equal(verifyWebhookHmac('{"ok":true}', 'wrong-sig', 'my-secret'), false);

    const payload = '{"orderId":"ord_123"}';
    const secret = 'test-webhook-secret';
    const validSig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    assert.equal(verifyWebhookHmac(payload, validSig, secret), true);
  });

  it('signLocalStream & verifyLocalStreamSignature reject expired or tampered URLs', () => {
    const key = 'tracks/audio/demo.mp3';
    const futureExp = Math.floor(Date.now() / 1000) + 600;
    const pastExp = Math.floor(Date.now() / 1000) - 10;

    const validSig = signLocalStream(key, futureExp);
    assert.equal(verifyLocalStreamSignature(key, futureExp, validSig), true);
    assert.equal(verifyLocalStreamSignature('tracks/audio/other.mp3', futureExp, validSig), false);
    assert.equal(verifyLocalStreamSignature(key, pastExp, signLocalStream(key, pastExp)), false);
  });

  it('stream signatures cannot be reused for local upload and vice versa', () => {
    const key = 'tracks/audio/demo.mp3';
    const exp = Math.floor(Date.now() / 1000) + 600;
    const streamSig = signLocalStream(key, exp);
    const uploadSig = signLocalUpload(key, exp);

    assert.equal(verifyLocalUploadSignature(key, exp, uploadSig), true);
    assert.equal(verifyLocalUploadSignature(key, exp, streamSig), false);
    assert.equal(verifyLocalStreamSignature(key, exp, uploadSig), false);
  });

  it('resolveSafeLocalPath blocks directory traversal attempts', () => {
    assert.throws(() => resolveSafeLocalPath('../../etc/passwd'), /Invalid media key path/);
    const safe = resolveSafeLocalPath('tracks/audio/test.mp3');
    assert.ok(safe.endsWith('tracks/audio/test.mp3'));
  });

  it('verifyPlaySessionToken enforces elapsed time, trackId, and userId', () => {
    const oldStart = Date.now() - 30_000;
    const recentStart = Date.now() - 5_000;

    const validToken = signPlaySessionToken({
      trackId: 'trk-1',
      userId: 'usr-1',
      startedAt: oldStart,
    });
    assert.equal(verifyPlaySessionToken(validToken, { trackId: 'trk-1', userId: 'usr-1' }), true);
    assert.equal(verifyPlaySessionToken(validToken, { trackId: 'trk-2', userId: 'usr-1' }), false);
    assert.equal(verifyPlaySessionToken(validToken, { trackId: 'trk-1', userId: 'usr-2' }), false);
    assert.equal(verifyPlaySessionToken('tampered.token.value', { trackId: 'trk-1', userId: 'usr-1' }), false);

    const tooFastToken = signPlaySessionToken({
      trackId: 'trk-1',
      userId: 'usr-1',
      startedAt: recentStart,
    });
    assert.equal(verifyPlaySessionToken(tooFastToken, { trackId: 'trk-1', userId: 'usr-1' }), false);
  });

  it('parseGooglePlaySubscriptionV2 validates active, canceled-before-expiry, product mismatch, and expired states', () => {
    const nowMs = Date.now();
    const futureIso = new Date(nowMs + 86400_000).toISOString();
    const pastIso = new Date(nowMs - 86400_000).toISOString();

    const active = parseGooglePlaySubscriptionV2(
      {
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        latestOrderId: 'GPA.1234-5678..0',
        lineItems: [{ expiryTime: futureIso, productId: 'musicfox_premium_monthly' }],
      },
      'tok_abc',
      nowMs
    );
    assert.equal(active.active, true);
    assert.equal(active.externalSubId, 'gp_GPA.1234-5678');

    const canceledButUnexpired = parseGooglePlaySubscriptionV2(
      {
        subscriptionState: 'SUBSCRIPTION_STATE_CANCELED',
        latestOrderId: 'GPA.1234-5678..0',
        lineItems: [{ expiryTime: futureIso, productId: 'musicfox_premium_monthly' }],
      },
      'tok_abc',
      nowMs
    );
    assert.equal(canceledButUnexpired.active, true);

    const wrongProduct = parseGooglePlaySubscriptionV2(
      {
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        latestOrderId: 'GPA.1234-5678..0',
        lineItems: [{ expiryTime: futureIso, productId: 'other_cheap_product' }],
      },
      'tok_abc',
      nowMs
    );
    assert.equal(wrongProduct.active, false);

    const expired = parseGooglePlaySubscriptionV2(
      {
        subscriptionState: 'SUBSCRIPTION_STATE_CANCELED',
        latestOrderId: 'GPA.1234-5678..0',
        lineItems: [{ expiryTime: pastIso, productId: 'musicfox_premium_monthly' }],
      },
      'tok_abc',
      nowMs
    );
    assert.equal(expired.active, false);
  });

  it('StoreKit 2 JWS detection and payload validation enforce bundleId, productId, revocation, and expiry', () => {
    assert.equal(isJwsToken('hdr.payload.sig'), true);
    assert.equal(isJwsToken('base64legacyreceipt=='), false);

    const nowMs = Date.now();
    const valid = validateStoreKit2Payload(
      {
        bundleId: 'com.castfox.musicfox',
        productId: 'musicfox_premium_monthly',
        originalTransactionId: '200000012345',
        expiresDate: nowMs + 86400_000,
      },
      { nowMs }
    );
    assert.equal(valid.valid, true);
    assert.equal(valid.externalSubId, 'ios_200000012345');

    const wrongProd = validateStoreKit2Payload(
      {
        bundleId: 'com.castfox.musicfox',
        productId: 'wrong_product',
        originalTransactionId: '200000012345',
        expiresDate: nowMs + 86400_000,
      },
      { nowMs }
    );
    assert.equal(wrongProd.valid, false);

    const revoked = validateStoreKit2Payload(
      {
        bundleId: 'com.castfox.musicfox',
        productId: 'musicfox_premium_monthly',
        originalTransactionId: '200000012345',
        expiresDate: nowMs + 86400_000,
        revocationDate: nowMs - 1000,
      },
      { nowMs }
    );
    assert.equal(revoked.valid, false);

    const forgedJws = verifyAppleStoreKit2Jws('invalid.jws.token');
    assert.equal(forgedJws.valid, false);
  });

  it('verifyAdSessionTokenDetails enforces userId, elapsed time, and jti', () => {
    const valid = signAdSessionToken({
      userId: 'usr-1',
      adType: 'rewarded',
      startedAt: Date.now() - 5000,
    });
    const res = verifyAdSessionTokenDetails(valid, { userId: 'usr-1', minElapsedMs: 4000 });
    assert.equal(res.valid, true);
    assert.ok(res.jti);

    const wrongUser = verifyAdSessionTokenDetails(valid, { userId: 'usr-2', minElapsedMs: 4000 });
    assert.equal(wrongUser.valid, false);

    const tooFast = signAdSessionToken({
      userId: 'usr-1',
      adType: 'rewarded',
      startedAt: Date.now() - 500,
    });
    assert.equal(
      verifyAdSessionTokenDetails(tooFast, { userId: 'usr-1', minElapsedMs: 4000 }).valid,
      false
    );
  });

  it('auth action tokens bind code to email and purpose using timing-safe comparison', () => {
    const code = generateOneTimeCode();
    assert.match(code, /^\d{6}$/);

    const h1 = hashOneTimeToken('User@MusicFox.live', 'reset_password', code);
    const h2 = hashOneTimeToken('user@musicfox.live', 'reset_password', code);
    const hWrongPurpose = hashOneTimeToken('user@musicfox.live', 'verify_email', code);
    const hWrongEmail = hashOneTimeToken('other@musicfox.live', 'reset_password', code);

    assert.equal(timingSafeEqualHex(h1, h2), true);
    assert.equal(timingSafeEqualHex(h1, hWrongPurpose), false);
    assert.equal(timingSafeEqualHex(h1, hWrongEmail), false);
    assert.equal(timingSafeEqualHex(h1, 'short'), false);
  });

  it('auth JWT preserves tokenVersion for password-reset invalidation', () => {
    const token = signAuthToken({
      userId: 'usr-1',
      email: 'user@musicfox.live',
      tokenVersion: 3,
    });
    const decoded = verifyAuthToken(token);
    assert.ok(decoded);
    assert.equal(decoded?.userId, 'usr-1');
    assert.equal(decoded?.tokenVersion, 3);
  });
});
