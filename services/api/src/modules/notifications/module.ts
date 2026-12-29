import type { AppDb } from "@huiyinli/db";

import { insertNotification } from "./adapters/persistence/insert-notification";
import { createNotificationApplication } from "./application/create-notification";

export function createNotificationModule(db: AppDb) {
  // 原先在模块加载时把 Drizzle 写入函数交给应用层，点赞和评论共用这套实现
  // 现在由 Runtime 在探测通过后调用工厂，写入函数记住传进来的 db
  return createNotificationApplication((notification) => insertNotification(db, notification));
}

export type SaveNotification = ReturnType<typeof createNotificationModule>["saveNotification"];
