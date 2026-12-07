import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { verifyWebhookHmac } from '../src/payments.js';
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
});
