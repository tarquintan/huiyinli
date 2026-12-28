import { pgTable, text, timestamp, unique, uuid } from "drizzle-orm/pg-core";

import { users } from "./users";

export const notifications = pgTable(
  "notifications",
  {
    notificationId: uuid("id").defaultRandom().primaryKey(), // 通知 ID，标记已读时使用
    eventId: text("event_id").notNull(), // 原样保存消息的 eventId，重投时不能重新生成

    actorId: uuid("actor_id")
      .notNull()
      .references(() => users.id), // 操作者，小红
    receiverId: uuid("receiver_id")
      .notNull()
      .references(() => users.id), // 接收者，小明

    eventType: text("event_type", {
      enum: ["post.liked", "post.commented"], // 限定 TypeScript 类型，消息仍由 Zod 校验
    }).notNull(),

    postId: text("post_id").notNull(), // 兼容当前的 post_100
    commentId: text("comment_id"), // 点赞时为空，评论时保存评论 ID

    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(), // 互动发生时间
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(), // 通知创建时间
    readAt: timestamp("read_at", { withTimezone: true }), // NULL 表示未读
  },
  (table) => [
    // 同一位接收者对于同一个事件最多保存一条通知(幂等)
    unique("notifications_receiver_event_unique").on(table.receiverId, table.eventId),
  ],
);

export type NotificationRow = typeof notifications.$inferSelect; // 查询时的行类型
export type NewNotification = typeof notifications.$inferInsert; // 插入时的参数类型
