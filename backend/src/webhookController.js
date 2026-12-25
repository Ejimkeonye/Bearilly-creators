import {
  verifyFlutterwaveWebhook,
  WebhookVerificationError
} from './webhookVerification.js';

import {
  WebhookRepositoryError
} from './webhookRepository.js';

export class WebhookControllerError extends Error {
  constructor(code) {
    super(code);
    this.name = 'WebhookControllerError';
    this.code = code;
  }
}

export function createWebhookController({
  repository,
  secretHash
}) {
  if (!repository || !secretHash) {
    throw new WebhookControllerError(
      'WEBHOOK_DEPENDENCIES_REQUIRED'
    );
  }

  return Object.freeze({

    async handleFlutterwaveWebhook(req, res) {
      try {
        verifyFlutterwaveWebhook({
          headers: req.headers,
          secretHash
        });

        const payload = req.body;

        if (
          !payload ||
          typeof payload !== 'object' ||
          Array.isArray(payload)
        ) {
          return res.status(400).json({
            error: { code: 'INVALID_WEBHOOK_BODY' }
          });
        }

        const eventType = payload.event;
        const transactionId = payload.data?.id;
        const txRef = payload.data?.tx_ref;

        if (
          typeof eventType !== 'string' ||
          !eventType.trim() ||
          (typeof transactionId !== 'string' &&
            typeof transactionId !== 'number') ||
          !/^[1-9]\d*$/.test(String(transactionId))
        ) {
          return res.status(400).json({
            error: { code: 'INVALID_WEBHOOK_EVENT' }
          });
        }

        const eventId =
          `flutterwave:${eventType}:${transactionId}`;

        const result = await repository.registerEvent({
          eventId,
          eventType,
          txRef:
            typeof txRef === 'string' ? txRef : null,
          providerTransactionId: String(transactionId)
        });

        return res.status(200).json({
          received: true,
          duplicate: result.duplicate
        });

      } catch (error) {
        if (error instanceof WebhookVerificationError) {
          return res.status(401).json({
            error: { code: error.code }
          });
        }

        if (error instanceof WebhookRepositoryError) {
          return res.status(500).json({
            error: { code: 'WEBHOOK_PROCESSING_FAILED' }
          });
        }

        return res.status(500).json({
          error: { code: 'WEBHOOK_PROCESSING_FAILED' }
        });
      }
    }

  });
}