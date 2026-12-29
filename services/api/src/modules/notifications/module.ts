import type { AppDb } from "@huiyinli/db";

import { countUnreadNotifications } from "./adapters/persistence/count-unread";
import { insertNotification } from "./adapters/persistence/insert-notification";
import { selectNotifications } from "./adapters/persistence/list-notifications";
import { createNotificationApplication } from "./application/create-notification";
import { createUnreadCountApplication } from "./application/get-unread-count";
import { createNotificationListApplication } from "./application/list-notifications";

export function createNotificationModule(db: AppDb) {
  // 原先在模块加载时把 Drizzle 写入函数交给应用层，点赞和评论共用这套实现
  // 现在由 Runtime 在探测通过后调用工厂，写入函数记住传进来的 db
  const { saveNotification } = createNotificationApplication((notification) =>
    insertNotification(db, notification),
  );

  // 查询和写入共用传入的 db，路由只需提供当前用户的 ID
  const { listNotifications } = createNotificationListApplication((receiverId, limit) =>
    selectNotifications(db, receiverId, limit),
  );

  // 复用同一个 db，计数查询只需要接收者 ID
  const { getUnreadCount } = createUnreadCountApplication((receiverId) =>
    countUnreadNotifications(db, receiverId),
  );

  return { saveNotification, listNotifications, getUnreadCount }; // 保留消费者使用的 saveNotification
}

export type SaveNotification = ReturnType<typeof createNotificationModule>["saveNotification"];
