export class PaymentAdminRepositoryError extends Error {
  constructor(code) {
    super(code);
    this.name = 'PaymentAdminRepositoryError';
    this.code = code;
  }
}

export function createPaymentAdminRepository(supabase) {
  if (!supabase) {
    throw new PaymentAdminRepositoryError(
      'SUPABASE_ADMIN_CLIENT_REQUIRED'
    );
  }

  return Object.freeze({

    async markPaymentFailed(paymentId) {
      const { error } = await supabase.rpc(
        'mark_payment_failed',
        {
          p_payment_id: paymentId
        }
      );

      if (error) {
        throw new PaymentAdminRepositoryError(
          'PAYMENT_FAILURE_UPDATE_FAILED'
        );
      }
    }

  });
}