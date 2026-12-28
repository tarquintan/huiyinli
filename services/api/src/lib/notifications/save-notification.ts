import { notifications } from "../../db/schema/notifications";
import { db } from "../db";
import type { CommentEvent } from "../rabbitmq/schemas/comment-event";
import type { LikeEvent } from "../rabbitmq/schemas/like-event";

export async function saveNotification(event: LikeEvent | CommentEvent) {
  if (!db) throw new Error("数据库未配置");

  const [result] = await db // 这次只插入一行，取出第一条返回记录
    .insert(notifications)
    .values({
      eventId: event.eventId, // 保留原事件 ID，重投时才能去重
      eventType: event.type,
      actorId: event.data.actorId,
      receiverId: event.data.receiverId,
      postId: event.data.postId,
      commentId: "commentId" in event.data ? event.data.commentId : null, // 点赞没有评论 ID
      occurredAt: new Date(event.occurredAt), // 保留互动发生时间
    })
    .onConflictDoNothing({
      target: [notifications.receiverId, notifications.eventId], // 只跳过这一组键的冲突
    })
    .returning({ notificationId: notifications.notificationId }); // 只返回实际新增的记录

  return result?.notificationId ?? null; // 重复事件没有新增行，返回 null
}
