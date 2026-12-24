const categories = new Set(['account', 'product', 'marketplace', 'payment', 'commission', 'platform_announcement']);
const uuid = /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i;

export class NotificationError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
    this.code = code;
  }
}

function invalid() {
  throw new NotificationError(400, 'INVALID_INPUT');
}

function isId(value) {
  return typeof value === 'string' && uuid.test(value);
}

function integer(value, fallback, max) {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || !/^[1-9]\d*$/.test(value) || Number(value) > max) invalid();
  return Number(value);
}

export function notificationService(repository, userId) {
  if (!isId(userId)) throw new NotificationError(401, 'AUTH_REQUIRED');
  return {
    async history(query) {
      if (Object.keys(query).some(k => !['page', 'limit'].includes(k))) invalid();
      const page = integer(query.page, 1, 10000);
      const limit = integer(query.limit, 20, 100);
      const rows = await repository.history(userId, (page - 1) * limit, limit);
      const notifications = rows.map(row => {
        if (row.user_id !== userId) throw new NotificationError(503, 'NOTIFICATIONS_UNAVAILABLE');
        const { id, title, message, category, is_read, created_at, read_at } = row;
        return { id, title, message, category, is_read, created_at, read_at };
      });
      return { notifications, page, limit };
    },
    async unread() {
      return { unread_count: await repository.unread(userId) };
    },
    async read(id) {
      if (!isId(id)) invalid();
      const read_at = await repository.read(id);
      if (read_at === null) throw new NotificationError(404, 'NOTIFICATION_NOT_FOUND');
      return { id, is_read: true, read_at };
    },
    async readAll() {
      return { updated: await repository.readAll() };
    }
  };
}

// Only server modules can construct creation payloads. Keep metadata flat and bounded.
export function creationRow(input) {
  if (!input || typeof input !== 'object' || Object.keys(input).some(key =>
    !['userId', 'title', 'message', 'category', 'metadata'].includes(key))) invalid();
  const { userId, title, message, category, metadata = null } = input;
  if (!isId(userId) || !categories.has(category)) invalid();
  for (const [text, limit] of [[title, 150], [message, 2000]]) {
    if (typeof text !== 'string' || !text.trim() || text.includes('\0') || text.trim().length > limit) invalid();
  }
  if (metadata !== null) {
    if (typeof metadata !== 'object' || Object.getPrototypeOf(metadata) !== Object.prototype ||
        Object.keys(metadata).length > 10) invalid();
    for (const [key, value] of Object.entries(metadata)) {
      if (!/^[a-z][a-z0-9_]{0,39}$/.test(key) ||
          !(typeof value === 'boolean' || Number.isFinite(value) ||
            (typeof value === 'string' && !value.includes('\0') && value.length <= 200))) invalid();
    }
    if (Buffer.byteLength(JSON.stringify(metadata)) > 3000) invalid();
  }
  return { user_id: userId, title: title.trim(), message: message.trim(), category, metadata };
}
