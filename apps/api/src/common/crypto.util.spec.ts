import {
  computeBackoffMs,
  generateApiKey,
  hashApiKey,
  signWebhookPayload,
  verifyWebhookSignature,
} from './crypto.util';

describe('crypto.util', () => {
  it('generates prefixed API keys and deterministic SHA-256 hashes', () => {
    const { rawKey, prefix, hash } = generateApiKey();
    expect(rawKey.startsWith('hr_live_')).toBe(true);
    expect(rawKey.startsWith(prefix)).toBe(true);
    expect(hashApiKey(rawKey)).toBe(hash);
    expect(hash).toHaveLength(64);
  });

  it('signs and verifies webhook payloads with HMAC-SHA256', () => {
    const secret = 'whsec_test_secret_123';
    const payload = JSON.stringify({ event: 'order.created', amount: 500 });
    const nowSec = 1700000000;

    const header = signWebhookPayload(secret, nowSec, payload);
    expect(verifyWebhookSignature(secret, header, payload, 300, nowSec + 10)).toBe(true);
  });

  it('rejects tampered payloads, wrong secrets, and expired timestamps', () => {
    const secret = 'whsec_test_secret_123';
    const payload = JSON.stringify({ event: 'order.created', amount: 500 });
    const nowSec = 1700000000;

    const header = signWebhookPayload(secret, nowSec, payload);

    expect(
      verifyWebhookSignature(secret, header, JSON.stringify({ amount: 999 }), 300, nowSec),
    ).toBe(false);
    expect(
      verifyWebhookSignature('whsec_wrong', header, payload, 300, nowSec),
    ).toBe(false);
    expect(
      verifyWebhookSignature(secret, header, payload, 300, nowSec + 600),
    ).toBe(false);
  });

  it('computes bounded exponential backoff with jitter', () => {
    const d1 = computeBackoffMs(1, 5000);
    const d2 = computeBackoffMs(2, 5000);
    const dMax = computeBackoffMs(15, 5000);

    expect(d1).toBeGreaterThanOrEqual(4250);
    expect(d1).toBeLessThanOrEqual(5750);
    expect(d2).toBeGreaterThanOrEqual(8500);
    expect(d2).toBeLessThanOrEqual(11500);
    expect(dMax).toBeLessThanOrEqual(345000);
  });
});
