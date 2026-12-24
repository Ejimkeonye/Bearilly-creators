import { NotificationError } from './notifications.js';

export async function execute(operation) {
  try {
    const result = await operation();
    if (result.error) throw result.error;
    return result;
  } catch {
    throw new NotificationError(503, 'NOTIFICATIONS_UNAVAILABLE');
  }
}

export function notificationRepository(client) {
  return {
    async history(owner, offset, limit) {
      const { data } = await execute(() => client.from('notifications')
        .select('id,user_id,title,message,category,is_read,created_at,read_at')
        .eq('user_id', owner)
        .order('created_at', { ascending: false }).order('id', { ascending: false })
        .range(offset, offset + limit - 1));
      return data;
    },
    async unread(owner) {
      const { count } = await execute(() => client.from('notifications')
        .select('id', { count: 'exact', head: true }).eq('user_id', owner).eq('is_read', false));
      if (!Number.isSafeInteger(count) || count < 0) throw new NotificationError(503, 'NOTIFICATIONS_UNAVAILABLE');
      return count;
    },
    async read(id) {
      return (await execute(() => client.rpc('read_notification', { notification_id: id }))).data;
    },
    async readAll() {
      return (await execute(() => client.rpc('read_all_notifications'))).data;
    }
  };
}
