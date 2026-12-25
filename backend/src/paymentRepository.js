
export class PaymentRepositoryError extends Error {
  constructor(code) {
    super(code);
    this.name = 'PaymentRepositoryError';
    this.code = code;
  }
}

export function createPaymentRepository(supabase) {
  if (!supabase) {
    throw new PaymentRepositoryError(
      'SUPABASE_CLIENT_REQUIRED'
    );
  }

  return Object.freeze({

    async findActiveProductPrice(productId, currency) {
      const { data, error } = await supabase.rpc(
        'get_checkout_product_price',
        {
          p_product_id: productId,
          p_currency: currency
        }
      );

      if (error) {
        throw new PaymentRepositoryError(
          'PRODUCT_PRICE_LOOKUP_FAILED'
        );
      }

      if (!data || data.length === 0) {
        return null;
      }

      const price = data[0];

      return {
        priceId: price.price_id,
        productId: price.product_id,
        amountMinor: String(price.amount_minor),
        currency: price.currency,
        creatorId: price.creator_id,
        productTitle: price.product_title
      };
    },

    async createCheckoutOrder(productId, currency) {
      const { data, error } = await supabase.rpc(
        'create_checkout_order',
        {
          p_product_id: productId,
          p_currency: currency
        }
      );

      if (error) {
        throw new PaymentRepositoryError(
          'CHECKOUT_ORDER_CREATION_FAILED'
        );
      }

      if (!data || data.length === 0) {
        throw new PaymentRepositoryError(
          'CHECKOUT_ORDER_NOT_CREATED'
        );
      }

      const order = data[0];

      return {
        orderId: order.order_id,
        amountMinor: String(order.total_amount_minor),
        currency: order.currency
      };
    },

    async createPendingPayment(orderId, txRef) {
      const { data, error } = await supabase.rpc(
        'create_pending_payment',
        {
          p_order_id: orderId,
          p_tx_ref: txRef
        }
      );

      if (error) {
        throw new PaymentRepositoryError(
          'PENDING_PAYMENT_CREATION_FAILED'
        );
      }

      if (!data || data.length === 0) {
        throw new PaymentRepositoryError(
          'PENDING_PAYMENT_NOT_CREATED'
        );
      }

      const payment = data[0];

      return {
        paymentId: payment.payment_id,
        transactionReference: payment.transaction_reference,
        amountMinor: String(payment.amount_minor),
        currency: payment.currency
      };
    },

    async saveCheckoutUrl(paymentId, checkoutUrl) {
      const { error } = await supabase.rpc(
        'save_payment_checkout_url',
        {
          p_payment_id: paymentId,
          p_checkout_url: checkoutUrl
        }
      );

      if (error) {
        throw new PaymentRepositoryError(
          'CHECKOUT_URL_SAVE_FAILED'
        );
      }
    }

  });
}
