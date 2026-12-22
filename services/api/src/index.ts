import { Hono } from "hono";

import { checkDatabase } from "./lib/db"; // 引入数据库检查函数
import { userRoutes } from "./routes/users"; // 引入用户路由模块

const app = new Hono();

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

app.route("/api/users", userRoutes); // 给用户模块中的所有路由加上统一前缀

export default app;
