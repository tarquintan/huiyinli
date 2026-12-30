import { Hono } from "hono";
import { streamSSE, type SSEMessage } from "hono/streaming";

import { fail } from "../lib/response";
import { getSessionUserId } from "../lib/session";
import { addConnection } from "../lib/sse/connections";

export function createEventRoutes() {
  const eventRoutes = new Hono();

  eventRoutes.get("/", async (c) => {
    const userId = await getSessionUserId(c); // 建立连接前先检查登录会话
    if (userId === undefined) return fail(c, "SESSION_UNAVAILABLE"); // Redis 不可用
    if (userId === null) return fail(c, "UNAUTHENTICATED"); // 未登录或会话已过期

    return streamSSE(c, async (stream) => {
      let stopped = false;

      async function send(message: SSEMessage) {
        if (stopped) return;

        // 用建连请求的 Cookie 复查原会话，流打开后不再改响应头
        const currentUserId = await getSessionUserId(c, { clearExpiredCookie: false });
        if (stopped) return; // 等 Redis 时可能已经断开

        if (currentUserId !== userId) {
          stop();
          const reason = currentUserId === undefined ? "unavailable" : "expired";
          await stream.writeSSE({ event: "session.end", data: JSON.stringify({ reason }) });
          await stream.close();
          return;
        }

        await stream.writeSSE(message);
      }

      const remove = addConnection(userId, send); // 注册的是函数，此时不会发送消息

      function stop() {
        stopped = true;
        remove(); // 只移除这条连接
      }

      stream.onAbort(() => {
        stop();
        console.info("SSE 客户端已断开"); // 只记录断开，不打印会话信息
      });

      try {
        await stream.writeSSE({
          event: "ready", // 每次连接成功后立即推送一次
          data: JSON.stringify({ message: "回音里已连接" }), // SSE 的 data 是文本
        });

        let sequence = 0; // 每条连接独立计数
        while (!stopped) {
          await stream.sleep(3000); // 本课每 3 秒推送一次心跳
          if (stopped) break; // 第二次检查可以避免等待结束后继续向已经断开的客户端发送消息

          sequence += 1;
          await send({
            event: "heartbeat",
            data: JSON.stringify({ sequence }),
          });
        }
      } finally {
        stop(); // 服务端结束或异常退出也要清理
      }
    });
  });

  return eventRoutes;
}
