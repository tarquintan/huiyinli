import type { AppDb } from "@huiyinli/db";
import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";

import { fail, ok } from "../../lib/response";
import { getSessionUserId } from "../../lib/session";
import { sendToUser } from "../../lib/sse/connections";
import { createNotificationModule } from "./module";

const markReadSchema = z.strictObject({
  ids: z.array(z.uuid()).min(1).max(20), // 每次最多提交一页的通知 ID
});

const readBodyLimit = bodyLimit({
  maxSize: 16 * 1024, // 沿用资料修改接口的 16 KiB 上限
  onError: (c) => fail(c, "BODY_TOO_LARGE"),
});

export function createNotificationRoutes(getDatabase: () => AppDb) {
  const notificationRoutes = new Hono();

  // 三个接口共用会话检查，receiverId 只在本次请求中有效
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

  notificationRoutes.patch("/read", requireReceiver, readBodyLimit, async (c) => {
    const contentType = c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase();
    if (contentType !== "application/json") return fail(c, "UNSUPPORTED_MEDIA_TYPE");

    const body = await c.req.json<unknown>().catch(() => undefined);
    if (body === undefined) return fail(c, "INVALID_JSON");

    const input = markReadSchema.safeParse(body); // 只允许提交 ids
    if (!input.success) return fail(c, "INVALID_NOTIFICATION_IDS");

    const notifications = createNotificationModule(getDatabase());
    const receiverId = c.get("receiverId");
    const result = await notifications.markNotificationsRead(receiverId, input.data.ids);

    if (result.updatedCount > 0) {
      // 写库成功且状态确实变化，才提醒该用户的各个标签页重新查询
      sendToUser(receiverId, { event: "notifications.read", data: "{}" });
    }

    return ok(c, result); // 重复提交也返回 200
  });

  return notificationRoutes;
}
