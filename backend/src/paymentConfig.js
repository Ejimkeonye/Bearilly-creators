export class PaymentConfigurationError extends Error {
  constructor(code) {
    super(code);
    this.name = 'PaymentConfigurationError';
    this.code = code;
  }
}

export function getWebhookSecretHash(env = process.env) {
  const secretHash = env.FLUTTERWAVE_WEBHOOK_SECRET_HASH;

  if (
    typeof secretHash !== 'string' ||
    !secretHash.trim()
  ) {
    return null;
  }

  return secretHash;
}

export function getPaymentConfig(env = process.env) {
  const environment = env.FLUTTERWAVE_ENV || 'sandbox';

  if (!['sandbox', 'production'].includes(environment)) {
    throw new PaymentConfigurationError(
      'INVALID_PAYMENT_ENVIRONMENT'
    );
  }

  const secretKey = env.FLUTTERWAVE_SECRET_KEY;

  if (
    typeof secretKey !== 'string' ||
    !secretKey.trim()
  ) {
    throw new PaymentConfigurationError(
      'PAYMENT_GATEWAY_NOT_CONFIGURED'
    );
  }

  if (
    environment === 'sandbox' &&
    !secretKey.startsWith('FLWSECK_TEST-')
  ) {
    throw new PaymentConfigurationError(
      'INVALID_SANDBOX_SECRET_KEY'
    );
  }

  if (
    environment === 'production' &&
    secretKey.startsWith('FLWSECK_TEST-')
  ) {
    throw new PaymentConfigurationError(
      'INVALID_PRODUCTION_SECRET_KEY'
    );
  }

  return Object.freeze({
    environment,
    secretKey,
    baseUrl: 'https://api.flutterwave.com/v3'
  });
}