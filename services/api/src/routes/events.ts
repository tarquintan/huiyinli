import { Hono } from "hono";
import { streamSSE } from "hono/streaming";

import { fail } from "../lib/response";
import { getSessionUserId } from "../lib/session";

export function createEventRoutes() {
  const eventRoutes = new Hono();

  eventRoutes.get("/", async (c) => {
    const userId = await getSessionUserId(c); // 建立连接前先检查登录会话
    if (userId === undefined) return fail(c, "SESSION_UNAVAILABLE"); // Redis 不可用
    if (userId === null) return fail(c, "UNAUTHENTICATED"); // 未登录或会话已过期

    return streamSSE(c, async (stream) => {
      stream.onAbort(() => {
        console.info("SSE 客户端已断开"); // 只记录断开，不打印会话信息
      });

      await stream.writeSSE({
        event: "ready", // 每次连接成功后立即推送一次
        data: JSON.stringify({ message: "回音里已连接" }), // SSE 的 data 是文本
      });

      let sequence = 0; // 每条连接独立计数
      while (!stream.aborted) {
        await stream.sleep(3000); // 本课每 3 秒推送一次心跳
        if (stream.aborted) break; // 第二次检查可以避免等待结束后继续向已经断开的客户端发送消息

        sequence += 1;
        await stream.writeSSE({
          event: "heartbeat",
          data: JSON.stringify({ sequence }),
        });
      }
    });
  });

  return eventRoutes;
}
