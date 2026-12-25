import { timingSafeEqual } from 'node:crypto';

export class WebhookVerificationError extends Error {
  constructor(code) {
    super(code);
    this.name = 'WebhookVerificationError';
    this.code = code;
  }
}

export function verifyFlutterwaveWebhook({
  headers,
  secretHash
}) {
  if (
    !headers ||
    typeof secretHash !== 'string' ||
    !secretHash.trim()
  ) {
    throw new WebhookVerificationError(
      'INVALID_WEBHOOK_CONFIGURATION'
    );
  }

  const receivedHash = headers['verif-hash'];

  if (typeof receivedHash !== 'string') {
    throw new WebhookVerificationError(
      'WEBHOOK_SIGNATURE_MISSING'
    );
  }

  const expected = Buffer.from(secretHash, 'utf8');
  const received = Buffer.from(receivedHash, 'utf8');

  if (
    expected.length !== received.length ||
    !timingSafeEqual(expected, received)
  ) {
    throw new WebhookVerificationError(
      'INVALID_WEBHOOK_SIGNATURE'
    );
  }

  return true;
}