const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const CURRENCY_PATTERN = /^[A-Z]{3}$/;

export class PaymentValidationError extends Error {
  constructor(code) {
    super(code);
    this.name = 'PaymentValidationError';
    this.code = code;
  }
}

export function validateCheckoutRequest(body) {
  if (
    !body ||
    typeof body !== 'object' ||
    Array.isArray(body)
  ) {
    throw new PaymentValidationError('INVALID_INPUT');
  }

  const allowedFields = ['product_id', 'currency'];

  if (
    Object.keys(body).some(
      (key) => !allowedFields.includes(key)
    )
  ) {
    throw new PaymentValidationError('INVALID_INPUT');
  }

  const productId = body.product_id;
  const currency = body.currency;

  if (
    typeof productId !== 'string' ||
    !UUID_PATTERN.test(productId)
  ) {
    throw new PaymentValidationError('INVALID_PRODUCT_ID');
  }

  if (
    typeof currency !== 'string' ||
    !CURRENCY_PATTERN.test(currency)
  ) {
    throw new PaymentValidationError('INVALID_CURRENCY');
  }

  return {
    productId,
    currency
  };
}