
import express from 'express';
import { PaymentConfigurationError } from './paymentConfig.js';
import { FlutterwaveError } from './flutterwave.js';

export function createPaymentRouter({
  authenticate,
  controllerForRequest
}) {
  if (
    typeof authenticate !== 'function' ||
    typeof controllerForRequest !== 'function'
  ) {
    throw new TypeError(
      'Missing payment router dependencies'
    );
  }

  const router = express.Router();

  router.post(
    '/checkout',
    (req, res, next) => {
      res.set('Cache-Control', 'no-store');
      next();
    },
    authenticate,
    express.json({ limit: '16kb' }),
    async (req, res) => {
      try {
        const controller = controllerForRequest(req);

        await controller.initiateCheckout(req, res);

      } catch (error) {
        if (res.headersSent) {
          return;
        }

        if (error instanceof PaymentConfigurationError) {
          return res.status(503).json({
            error: {
              code: error.code
            }
          });
        }

        if (error instanceof FlutterwaveError) {
          return res.status(error.status || 502).json({
            error: {
              code: error.code
            }
          });
        }

        return res.status(500).json({
          error: {
            code: 'PAYMENT_CHECKOUT_FAILED'
          }
        });
      }
    }
  );

  return router;
}
