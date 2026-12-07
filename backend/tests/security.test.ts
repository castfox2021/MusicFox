import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyWebhookHmac } from '../src/payments.js';
import { signPlaySessionToken, verifyPlaySessionToken } from '../src/auth.js';
import { parseGooglePlaySubscriptionV2 } from '../src/googlePlay.js';
import {
  resolveSafeLocalPath,
  signLocalStream,
  signLocalUpload,
  verifyLocalStreamSignature,
  verifyLocalUploadSignature,
} from '../src/storage.js';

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

  it('parseGooglePlaySubscriptionV2 validates active, expired, and cancelled states', () => {
    const nowMs = Date.now();
    const futureIso = new Date(nowMs + 86400_000).toISOString();
    const pastIso = new Date(nowMs - 86400_000).toISOString();

    const active = parseGooglePlaySubscriptionV2(
      {
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        latestOrderId: 'GPA.1234-5678..0',
        lineItems: [{ expiryTime: futureIso }],
      },
      'tok_abc',
      nowMs
    );
    assert.equal(active.active, true);
    assert.equal(active.externalSubId, 'gp_GPA.1234-5678');

    const expired = parseGooglePlaySubscriptionV2(
      {
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        latestOrderId: 'GPA.1234-5678..0',
        lineItems: [{ expiryTime: pastIso }],
      },
      'tok_abc',
      nowMs
    );
    assert.equal(expired.active, false);

    const cancelled = parseGooglePlaySubscriptionV2(
      {
        subscriptionState: 'SUBSCRIPTION_STATE_CANCELED',
        latestOrderId: 'GPA.1234-5678..0',
        lineItems: [{ expiryTime: futureIso }],
      },
      'tok_abc',
      nowMs
    );
    assert.equal(cancelled.active, false);
  });
});
