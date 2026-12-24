import { creationRow } from './notifications.js';
import { execute } from './notificationRepository.js';

// Inject a server-only writer. Never pass a request or expose this as an HTTP route.
export function notificationCreator(writer) {
  return async function createNotification(input) {
    const row = creationRow(input);
    await execute(() => writer.from('notifications').insert(row));
    return { created: true };
  };
}
