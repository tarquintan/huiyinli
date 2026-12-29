type CountUnreadNotifications = (receiverId: string) => Promise<number>;

export function createUnreadCountApplication(countUnreadNotifications: CountUnreadNotifications) {
  async function getUnreadCount(receiverId: string) {
    const unreadCount = await countUnreadNotifications(receiverId); // 统计全部未读，不受列表上限影响
    return { unreadCount }; // 交给路由作为响应中的 data
  }

  return { getUnreadCount };
}
