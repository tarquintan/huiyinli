import type { AppDb } from "@huiyinli/db";
import { notifications } from "@huiyinli/db/schema";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";

export async function updateReadAt(db: AppDb, receiverId: string, notificationIds: string[]) {
  const results = await db
    .update(notifications)
    .set({ readAt: sql`statement_timestamp()` }) // 同一次更新使用相同的数据库时间
    .where(
      and(
        eq(notifications.receiverId, receiverId), // 只改当前账号收到的通知
        inArray(notifications.notificationId, notificationIds), // 只改选中的通知
        isNull(notifications.readAt), // 保留第一次已读时间
      ),
    )
    .returning({ notificationId: notifications.notificationId }); // 只返回实际更新的行

  return results.length; // 没有匹配的未读通知时返回 0
}
