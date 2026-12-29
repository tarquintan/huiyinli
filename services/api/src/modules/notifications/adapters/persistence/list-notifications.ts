import type { AppDb } from "@huiyinli/db";
import { notifications } from "@huiyinli/db/schema";
import { desc, eq } from "drizzle-orm";

export async function selectNotifications(db: AppDb, receiverId: string, limit: number) {
  const results = await db
    .select({
      notificationId: notifications.notificationId, // 以后标记已读时使用
      eventType: notifications.eventType, // 区分点赞和评论
      actorId: notifications.actorId, // 谁发起了互动
      postId: notifications.postId,
      commentId: notifications.commentId, // 点赞时为 null
      createdAt: notifications.createdAt, // 通知入库时间
      readAt: notifications.readAt, // null 表示未读
    })
    .from(notifications)
    .where(eq(notifications.receiverId, receiverId)) // 只查当前登录用户收到的通知
    .orderBy(desc(notifications.createdAt), desc(notifications.notificationId)) // 同一时间按主键稳定排序
    .limit(limit); // 按应用层传入的数量限制查询结果

  return results; // 没有通知时返回空数组
}
