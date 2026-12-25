import express from 'express';

export function createWebhookRouter({
  controller
}) {
  if (
    !controller ||
    typeof controller.handleFlutterwaveWebhook !== 'function'
  ) {
    throw new TypeError(
      'Missing webhook controller'
    );
  }

  const router = express.Router();

  router.post(
    '/',
    express.json({ limit: '64kb' }),
    async (req, res) => {
      await controller.handleFlutterwaveWebhook(
        req,
        res
      );
    }
  );

  return router;
}