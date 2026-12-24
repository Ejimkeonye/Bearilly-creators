import { Router } from 'express';
import { notificationRepository } from './notificationRepository.js';
import { notificationService, NotificationError } from './notifications.js';

export function createNotificationRouter({ authenticate }) {
  const router = Router();
  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, authenticate, (req, res, next) => {
    res.locals.notifications = notificationService(notificationRepository(req.supabase), req.user?.id);
    if (!req.supabase) throw new NotificationError(503, 'NOTIFICATIONS_UNAVAILABLE');
    if (req.headers['transfer-encoding'] || Number(req.headers['content-length']) > 0) {
      throw new NotificationError(400, 'INVALID_INPUT');
    }
    next();
  });

  router.get('/', async (req, res) => res.json(await res.locals.notifications.history(req.query)));
  router.get('/unread-count', async (req, res) => res.json(await res.locals.notifications.unread()));
  router.patch('/read-all', async (req, res) => res.json(await res.locals.notifications.readAll()));
  router.patch('/:id/read', async (req, res) => res.json(await res.locals.notifications.read(req.params.id)));
  router.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND' } }));
  router.use((error, req, res, next) => {
    if (res.headersSent) return next(error);
    if (error instanceof NotificationError) {
      return res.status(error.status).json({ error: { code: error.code } });
    }
    if (error instanceof URIError) return res.status(400).json({ error: { code: 'INVALID_INPUT' } });
    res.status(500).json({ error: { code: 'INTERNAL_ERROR' } });
  });
  return router;
}
