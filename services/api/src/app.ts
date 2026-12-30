import { DatabaseNotConfiguredError } from "@huiyinli/db";
import { Hono } from "hono";

import { fail } from "./lib/response"; // 统一返回业务错误
import { createNotificationRoutes } from "./modules/notifications";
import { createAuthRoutes } from "./routes/auth"; // 引入认证路由模块
import { createEventRoutes } from "./routes/events";
import { createHealthRoutes } from "./routes/health";
import { createUserRoutes } from "./routes/users"; // 引入用户路由模块
import type { ApiRuntime } from "./runtime";

export function createApiApp({ getDatabase, checkDatabase, checkRedis }: ApiRuntime) {
  const app = new Hono();
  const api = new Hono(); // 只有这个子应用会挂到 /api 下

  app.get("/", (c) => {
    return c.text("Fuck you Hono!");
  });

  // 中间件要注册在需要计时的路由前面
  api.use("*", async (c, next) => {
    const start = performance.now(); // 请求进入时记录开始时间

    await next(); // 交给后续中间件或路由处理

    const elapsed = performance.now() - start;
    c.header("X-Response-Time", `${elapsed.toFixed(2)}ms`); // 把耗时写入响应头
  });

  api.route("/health", createHealthRoutes({ checkDatabase, checkRedis }));
  api.route("/auth", createAuthRoutes(getDatabase)); // 注册接口的完整路径是 /api/auth/register
  api.route("/users", createUserRoutes(getDatabase)); // 给用户模块中的所有路由加上统一前缀
  api.route("/notifications", createNotificationRoutes(getDatabase)); // 先注册通知分组
  api.route("/events", createEventRoutes()); // GET /api/events，建立 SSE 连接

  app.route("/api", api); // 子路由注册完毕后再统一挂载前缀

  app.notFound((c) => fail(c, "ROUTE_NOT_FOUND")); // 请求未匹配到任何路由

  app.onError((error, c) => {
    if (error instanceof DatabaseNotConfiguredError) return fail(c, "DATABASE_UNAVAILABLE");

    const code = "code" in error ? error.code : "UNKNOWN";
    console.error("请求处理失败", code); // 只在服务端记录错误码
    return fail(c, "INTERNAL_ERROR"); // 不向客户端暴露原始异常
  });

  return app;
}
