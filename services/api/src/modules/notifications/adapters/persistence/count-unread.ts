import type { AppDb } from "@huiyinli/db";
import { notifications } from "@huiyinli/db/schema";
import { and, count, eq, isNull } from "drizzle-orm";

export async function countUnreadNotifications(db: AppDb, receiverId: string) {
  const [result] = await db
    .select({ unreadCount: count() }) // COUNT(*) 统计满足条件的行数
    .from(notifications)
    .where(
      and(
        eq(notifications.receiverId, receiverId), // 只统计本人收到的通知
        isNull(notifications.readAt), // read_at 为 NULL 表示未读
      ),
    );

  // 没有匹配的通知时，COUNT(*) 仍会返回一行，值为 0
  if (!result) throw new Error("未读数量查询缺少统计结果");

  return result.unreadCount;
}
