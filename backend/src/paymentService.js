
import { randomUUID } from 'node:crypto';
import { FlutterwaveError } from './flutterwave.js';

export class PaymentServiceError extends Error {
  constructor(code) {
    super(code);
    this.name = 'PaymentServiceError';
    this.code = code;
  }
}

function formatMinorAmount(amountMinor, currency) {
  let amount;

  try {
    amount = BigInt(amountMinor);
  } catch {
    throw new PaymentServiceError('INVALID_PAYMENT_AMOUNT');
  }

  if (amount <= 0n) {
    throw new PaymentServiceError('INVALID_PAYMENT_AMOUNT');
  }

  let decimalPlaces;

  try {
    decimalPlaces = new Intl.NumberFormat('en', {
      style: 'currency',
      currency
    }).resolvedOptions().maximumFractionDigits;
  } catch {
    throw new PaymentServiceError('INVALID_CURRENCY');
  }

  const divisor = 10n ** BigInt(decimalPlaces);
  const whole = amount / divisor;
  const fraction = amount % divisor;

  if (decimalPlaces === 0) {
    return whole.toString();
  }

  return `${whole}.${fraction
    .toString()
    .padStart(decimalPlaces, '0')}`;
}

export function createPaymentService({
  repository,
  recoveryRepository,
  flutterwave,
  config,
  frontendUrl
}) {
  if (
    !repository ||
    !recoveryRepository ||
    !flutterwave ||
    !config ||
    !frontendUrl
  ) {
    throw new PaymentServiceError(
      'PAYMENT_SERVICE_DEPENDENCIES_REQUIRED'
    );
  }

  return Object.freeze({

    async initiateCheckout({ productId, currency, customer }) {
      if (
        !customer ||
        typeof customer.email !== 'string' ||
        !customer.email.trim()
      ) {
        throw new PaymentServiceError(
          'CUSTOMER_EMAIL_REQUIRED'
        );
      }

      const price = await repository.findActiveProductPrice(
        productId,
        currency
      );

      if (!price) {
        throw new PaymentServiceError(
          'PRODUCT_NOT_AVAILABLE'
        );
      }

      const order = await repository.createCheckoutOrder(
        productId,
        currency
      );

      if (
        order.amountMinor !== price.amountMinor ||
        order.currency !== price.currency
      ) {
        throw new PaymentServiceError(
          'ORDER_PRICE_MISMATCH'
        );
      }

      const txRef = `BRL-${randomUUID()}`;

      const payment = await repository.createPendingPayment(
        order.orderId,
        txRef
      );

      if (
        payment.amountMinor !== order.amountMinor ||
        payment.currency !== order.currency
      ) {
        throw new PaymentServiceError(
          'PAYMENT_AMOUNT_MISMATCH'
        );
      }

      const amount = formatMinorAmount(
        payment.amountMinor,
        payment.currency
      );

      let checkout;

      try {
        checkout = await flutterwave.createCheckout({
          tx_ref: payment.transactionReference,
          amount,
          currency: payment.currency,
          customer: {
            email: customer.email.trim()
          },
          customizations: {
            title: 'BEARILLY Creators',
            description: 'Digital product purchase'
          },
          redirect_url: `${frontendUrl}/payment/verify`
        });
      } catch (error) {
        if (
          error instanceof FlutterwaveError &&
          error.definitive
        ) {
          await recoveryRepository.markPaymentFailed(
            payment.paymentId
          );
        }

        throw error;
      }

      await repository.saveCheckoutUrl(
        payment.paymentId,
        checkout.checkoutUrl
      );

      return {
        orderId: order.orderId,
        paymentId: payment.paymentId,
        transactionReference: payment.transactionReference,
        checkoutUrl: checkout.checkoutUrl
      };
    }

  });
}
