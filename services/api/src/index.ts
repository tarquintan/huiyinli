import { DatabaseNotConfiguredError } from "@huiyinli/db";
import { Hono } from "hono";

import { checkRedis } from "./lib/redis"; // 引入 Redis 检查函数
import { fail } from "./lib/response"; // 统一返回业务错误
import { createApiRuntime } from "./runtime";

const { authRoutes, userRoutes, checkDatabase } = createApiRuntime();
const app = new Hono();

// 中间件要注册在需要计时的路由前面
app.use("/api/*", async (c, next) => {
  const start = performance.now(); // 请求进入时记录开始时间

  await next(); // 交给后续中间件或路由处理

  const elapsed = performance.now() - start;
  c.header("X-Response-Time", `${elapsed.toFixed(2)}ms`); // 把耗时写入响应头
});

app.get("/", (c) => {
  return c.text("Hello Hono!");
});

app.get("/api/health", (c) => {
  return c.json({
    success: true,
    name: "回音里社区",
    status: "healthy",
    timestamp: Date.now(),
  });
});

// 新增数据库健康检查接口
app.get("/api/health/db", async (c) => {
  const ready = await checkDatabase(); // 等 PostgreSQL 返回查询结果

  return c.json(
    {
      success: ready,
      status: ready ? "healthy" : "unavailable",
    },
    ready ? 200 : 503, // 200 表示查询成功，503 表示数据库暂不可用
  );
});

// 新增 Redis 健康检查接口
app.get("/api/health/redis", async (c) => {
  c.header("Cache-Control", "no-store"); // 每次请求都读取当前状态
  const ready = await checkRedis(); // 等待 Redis 回复 PONG

  return c.json(
    {
      success: ready,
      status: ready ? "healthy" : "unavailable",
    },
    ready ? 200 : 503, // 200 表示 Redis 可用，503 表示暂不可用
  );
});

app.route("/api/auth", authRoutes); // 注册接口的完整路径是 /api/auth/register
app.route("/api/users", userRoutes); // 给用户模块中的所有路由加上统一前缀

app.notFound((c) => fail(c, "ROUTE_NOT_FOUND")); // 请求未匹配到任何路由

app.onError((error, c) => {
  if (error instanceof DatabaseNotConfiguredError) return fail(c, "DATABASE_UNAVAILABLE");

  const code = "code" in error ? error.code : "UNKNOWN";
  console.error("请求处理失败", code); // 只在服务端记录错误码
  return fail(c, "INTERNAL_ERROR"); // 不向客户端暴露原始异常
});

export default app;
