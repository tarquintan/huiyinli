import type { AppDb } from "@huiyinli/db";
import { Hono, type MiddlewareHandler } from "hono";

import { fail, ok } from "../../lib/response";
import { getSessionUserId } from "../../lib/session";
import { createNotificationModule } from "./module";

export function createNotificationRoutes(getDatabase: () => AppDb) {
  const notificationRoutes = new Hono();

  // 两个接口共用会话检查，receiverId 只在本次请求中有效
  const requireReceiver: MiddlewareHandler<{ Variables: { receiverId: string } }> = async (
    c,
    next,
  ) => {
    c.header("Cache-Control", "no-store"); // 个人通知不保存在浏览器缓存中
    const receiverId = await getSessionUserId(c); // 接收者只从会话中获取

    if (receiverId === undefined) return fail(c, "SESSION_UNAVAILABLE"); // Redis 不可用
    if (receiverId === null) return fail(c, "UNAUTHENTICATED"); // 未登录或会话已过期

    c.set("receiverId", receiverId); // 保存已验证的接收者 ID
    await next(); // 会话有效，继续执行对应的路由
  };

  notificationRoutes.get("/", requireReceiver, async (c) => {
    const notifications = createNotificationModule(getDatabase()); // 验证会话后再取库
    const results = await notifications.listNotifications(c.get("receiverId"));
    return ok(c, results);
  });

  notificationRoutes.get("/unread", requireReceiver, async (c) => {
    const notifications = createNotificationModule(getDatabase());
    const result = await notifications.getUnreadCount(c.get("receiverId"));
    return ok(c, result); // 返回 data.unreadCount
  });

  return notificationRoutes;
}
