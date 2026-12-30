type UpdateReadAt = (receiverId: string, notificationIds: string[]) => Promise<number>;

export function createMarkReadApplication(updateReadAt: UpdateReadAt) {
  async function markNotificationsRead(receiverId: string, notificationIds: string[]) {
    const updatedCount = await updateReadAt(receiverId, notificationIds); // 立即执行函数，这里传入的是箭头函数((a, b)=>{})(a, b)
    return { updatedCount }; // 本次从未读变为已读的条数
  }

  return { markNotificationsRead };
}
