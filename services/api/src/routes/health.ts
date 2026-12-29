import { Hono } from "hono";

type HealthChecks = {
  checkDatabase: () => Promise<boolean>;
  checkRedis: () => Promise<boolean>;
};

export function createHealthRoutes({ checkDatabase, checkRedis }: HealthChecks) {
  const healthRoutes = new Hono();

  healthRoutes.get("/", (c) => {
    return c.json({
      success: true,
      name: "回音里社区",
      status: "healthy",
      timestamp: Date.now(),
    });
  });

  // 新增数据库健康检查接口
  healthRoutes.get("/db", async (c) => {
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
  healthRoutes.get("/redis", async (c) => {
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

  return healthRoutes;
}
