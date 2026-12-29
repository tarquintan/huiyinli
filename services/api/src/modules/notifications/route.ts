import type { AppDb } from "@huiyinli/db";
import { Hono } from "hono";

import { fail, ok } from "../../lib/response";
import { getSessionUserId } from "../../lib/session";
import { createNotificationModule } from "./module";

export function createNotificationRoutes(getDatabase: () => AppDb) {
  const notificationRoutes = new Hono();

  notificationRoutes.get("/", async (c) => {
    c.header("Cache-Control", "no-store"); // 个人通知不保存在浏览器缓存中
    const receiverId = await getSessionUserId(c); // 接收者只从会话中获取

    if (receiverId === undefined) return fail(c, "SESSION_UNAVAILABLE"); // Redis 不可用
    if (receiverId === null) return fail(c, "UNAUTHENTICATED"); // 未登录或会话已过期

    const notifications = createNotificationModule(getDatabase()); // 验证会话后再取库
    const results = await notifications.listNotifications(receiverId);
    return ok(c, results);
  });

  return notificationRoutes;
}
