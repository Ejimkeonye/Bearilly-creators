
import { PaymentServiceError } from './paymentService.js';
import {
  PaymentValidationError,
  validateCheckoutRequest
} from './paymentValidation.js';
import { FlutterwaveError } from './flutterwave.js';
import { PaymentRepositoryError } from './paymentRepository.js';

export function createPaymentController(service) {
  if (!service) {
    throw new TypeError('Payment service is required');
  }

  return Object.freeze({

    async initiateCheckout(req, res) {
      try {
        const { productId, currency } =
          validateCheckoutRequest(req.body);

        const customer = {
          email: req.user?.email
        };

        if (
          typeof customer.email !== 'string' ||
          !customer.email.trim()
        ) {
          return res.status(400).json({
            error: { code: 'CUSTOMER_EMAIL_REQUIRED' }
          });
        }

        const result = await service.initiateCheckout({
          productId,
          currency,
          customer
        });

        return res.status(201).json({
          data: result
        });

      } catch (error) {
        if (error instanceof PaymentValidationError) {
          return res.status(400).json({
            error: { code: error.code }
          });
        }

        if (error instanceof PaymentServiceError) {
          const statusByCode = {
            PRODUCT_NOT_AVAILABLE: 404,
            PAYMENT_GATEWAY_NOT_CONFIGURED: 503,
            PAYMENT_GATEWAY_UNAVAILABLE: 502
          };

          return res.status(
            statusByCode[error.code] || 400
          ).json({
            error: { code: error.code }
          });
        }

        if (error instanceof FlutterwaveError) {
          const status = [400, 502, 503].includes(error.status)
            ? error.status
            : 502;

          return res.status(status).json({
            error: { code: error.code }
          });
        }

        if (error instanceof PaymentRepositoryError) {
          return res.status(500).json({
            error: {
              code: 'PAYMENT_DATA_OPERATION_FAILED'
            }
          });
        }

        return res.status(500).json({
          error: { code: 'PAYMENT_CHECKOUT_FAILED' }
        });
      }
    }

  });
}
