import { db } from "@huiyinli/db";
import { notifications } from "@huiyinli/db/schema";

import type { InsertNotification } from "../../application/create-notification";

export const insertNotification: InsertNotification = async (notification) => {
  if (!db) throw new Error("数据库未配置");

  const [result] = await db // 这次只插入一行，取出第一条返回记录
    .insert(notifications)
    .values(notification)
    .onConflictDoNothing({
      target: [notifications.receiverId, notifications.eventId], // 只跳过这一组键的冲突
    })
    .returning({ notificationId: notifications.notificationId }); // 只返回实际新增的记录

  return result?.notificationId ?? null; // 重复事件没有新增行，返回 null
};
