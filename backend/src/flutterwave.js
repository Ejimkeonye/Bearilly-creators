
const API_BASE_URL = 'https://api.flutterwave.com/v3';

export class FlutterwaveError extends Error {
  constructor(code, status = 502, definitive = false) {
    super(code);
    this.name = 'FlutterwaveError';
    this.code = code;
    this.status = status;
    this.definitive = definitive;
  }
}

function validateConfig(config) {
  if (
    !config ||
    typeof config.secretKey !== 'string' ||
    !config.secretKey.trim()
  ) {
    throw new FlutterwaveError(
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
      503
    );
  }
}

async function flutterwaveRequest(path, config, options = {}) {
  validateConfig(config);

  let response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      signal: AbortSignal.timeout(15000),
      headers: {
        Authorization: `Bearer ${config.secretKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      }
    });
  } catch {
    throw new FlutterwaveError(
      'PAYMENT_GATEWAY_UNAVAILABLE',
      502
    );
  }

  let result;

  try {
    result = await response.json();
  } catch {
    throw new FlutterwaveError(
      'INVALID_GATEWAY_RESPONSE',
      502
    );
  }

  if (!response.ok) {
    const definitive = [400, 422].includes(response.status);

    throw new FlutterwaveError(
      'PAYMENT_GATEWAY_REQUEST_FAILED',
      502,
      definitive
    );
  }

  if (
    result.status !== 'success' ||
    !result.data
  ) {
    throw new FlutterwaveError(
      'PAYMENT_GATEWAY_REQUEST_FAILED',
      502
    );
  }

  return result.data;
}

export function createFlutterwaveClient(config) {
  validateConfig(config);

  return Object.freeze({

    async createCheckout(payload) {
      if (
        !payload ||
        typeof payload !== 'object' ||
        typeof payload.tx_ref !== 'string' ||
        !payload.tx_ref.trim() ||
        !/^\d+(?:\.\d+)?$/.test(String(payload.amount)) ||
        Number(payload.amount) <= 0 ||
        typeof payload.currency !== 'string' ||
        !/^[A-Z]{3}$/.test(payload.currency) ||
        typeof payload.customer?.email !== 'string' ||
        !payload.customer.email.trim() ||
        typeof payload.redirect_url !== 'string'
      ) {
        throw new FlutterwaveError(
          'INVALID_CHECKOUT_PAYLOAD',
          400
        );
      }

      const data = await flutterwaveRequest(
        '/payments',
        config,
        {
          method: 'POST',
          body: JSON.stringify(payload)
        }
      );

      let checkoutUrl;

      try {
        checkoutUrl = new URL(data.link);
      } catch {
        throw new FlutterwaveError(
          'INVALID_CHECKOUT_RESPONSE',
          502
        );
      }

      if (
        checkoutUrl.protocol !== 'https:' ||
        checkoutUrl.hostname !== 'checkout.flutterwave.com' ||
        checkoutUrl.username ||
        checkoutUrl.password
      ) {
        throw new FlutterwaveError(
          'INVALID_CHECKOUT_RESPONSE',
          502
        );
      }

      return {
        checkoutUrl: checkoutUrl.toString()
      };
    },

    async verifyTransaction(transactionId) {
      const id = String(transactionId);

      if (!/^[1-9]\d*$/.test(id)) {
        throw new FlutterwaveError(
          'INVALID_TRANSACTION_ID',
          400
        );
      }

      return flutterwaveRequest(
        `/transactions/${id}/verify`,
        config,
        {
          method: 'GET'
        }
      );
    }

  });
}
