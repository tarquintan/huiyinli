// TItem 由传入的查询函数推导，应用层无需依赖 Drizzle 的表定义
type SelectNotifications<TItem> = (receiverId: string, limit: number) => Promise<TItem[]>;

export function createNotificationListApplication<TItem>(
  selectNotifications: SelectNotifications<TItem>,
) {
  function listNotifications(receiverId: string) {
    return selectNotifications(receiverId, 20); // 第一版先取最近 20 条
  }

  return { listNotifications };
}
