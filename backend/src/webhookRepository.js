export class WebhookRepositoryError extends Error {
  constructor(code) {
    super(code);
    this.name = 'WebhookRepositoryError';
    this.code = code;
  }
}

export function createWebhookRepository(supabase) {
  if (!supabase) {
    throw new WebhookRepositoryError(
      'SUPABASE_ADMIN_CLIENT_REQUIRED'
    );
  }

  return Object.freeze({

    async registerEvent({
      eventId,
      eventType,
      txRef,
      providerTransactionId
    }) {
      if (
        typeof eventId !== 'string' ||
        !eventId.trim() ||
        typeof eventType !== 'string' ||
        !eventType.trim()
      ) {
        throw new WebhookRepositoryError(
          'INVALID_WEBHOOK_EVENT'
        );
      }

      const { data, error } = await supabase
        .from('webhook_events')
        .insert({
          provider: 'flutterwave',
          event_id: eventId,
          event_type: eventType,
          tx_ref: txRef || null,
          provider_transaction_id:
            providerTransactionId || null,
          processing_status: 'received'
        })
        .select('id')
        .maybeSingle();

      if (error) {
        if (error.code === '23505') {
          return {
            duplicate: true,
            eventId
          };
        }

        throw new WebhookRepositoryError(
          'WEBHOOK_EVENT_REGISTRATION_FAILED'
        );
      }

      if (!data) {
        throw new WebhookRepositoryError(
          'WEBHOOK_EVENT_NOT_REGISTERED'
        );
      }

      return {
        duplicate: false,
        databaseId: data.id,
        eventId
      };
    }

  });
}