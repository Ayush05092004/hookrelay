import { createHash, createHmac, randomBytes, timingSafeEqual } from 'crypto';

export function generateApiKey(): { rawKey: string; prefix: string; hash: string } {
  const random = randomBytes(24).toString('hex');
  const rawKey = `hr_live_${random}`;
  return {
    rawKey,
    prefix: rawKey.slice(0, 14),
    hash: hashApiKey(rawKey),
  };
}

export function hashApiKey(rawKey: string): string {
  return createHash('sha256').update(rawKey).digest('hex');
}

export function generateSigningSecret(): string {
  return `whsec_${randomBytes(24).toString('hex')}`;
}

/**
 * Generates a Stripe-style HMAC-SHA256 signature header: "t=<unix_sec>,v1=<hex>"
 */
export function signWebhookPayload(
  secret: string,
  timestampSec: number,
  payloadJson: string,
): string {
  const signedContent = `${timestampSec}.${payloadJson}`;
  const signature = createHmac('sha256', secret)
    .update(signedContent)
    .digest('hex');
  return `t=${timestampSec},v1=${signature}`;
}

/**
 * Verifies a webhook signature header using constant-time comparison.
 */
export function verifyWebhookSignature(
  secret: string,
  signatureHeader: string,
  payloadJson: string,
  toleranceSec = 300,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((kv) => {
      const [k, v] = kv.split('=');
      return [k?.trim(), v?.trim()];
    }),
  );

  const ts = Number(parts.t);
  const v1 = parts.v1;
  if (!Number.isFinite(ts) || !v1) {
    return false;
  }

  if (Math.abs(nowSec - ts) > toleranceSec) {
    return false;
  }

  const expected = createHmac('sha256', secret)
    .update(`${ts}.${payloadJson}`)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'hex');
  const receivedBuf = Buffer.from(v1, 'hex');
  if (expectedBuf.length !== receivedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, receivedBuf);
}

/**
 * Computes exponential backoff delay in milliseconds with +/-15% jitter.
 */
export function computeBackoffMs(attemptNumber: number, baseDelayMs = 5000): number {
  const exp = baseDelayMs * Math.pow(2, Math.max(0, attemptNumber - 1));
  const capped = Math.min(exp, 300_000); // cap at 5 minutes
  const jitter = capped * 0.15 * (Math.random() * 2 - 1);
  return Math.round(capped + jitter);
}
