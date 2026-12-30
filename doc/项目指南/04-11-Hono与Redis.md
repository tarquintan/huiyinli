# 04-11 回音里｜Hono 连接 Docker 中的 Redis

[项目目录](README.md) · [上一课，容器内验证 Redis](02-02-Docker-Compose与Redis.md) · [业务接口与 Redis](04-业务接口与Redis.md) · [V1 进度](08-V1开发与验收.md)

```text
services/api/src/
├── lib/
│   └── redis.ts   # 新增，使用 Bun 原生客户端发送 PING
└── index.ts       # 修改，注册 GET /api/health/redis
```

**2026-12-23 · 已完成**　首次连接 Redis 时，三个健康接口均返回 200，会话仍在内存中。下方一次性连接示例用于回顾。当前 [Redis 客户端](../../services/api/src/lib/redis.ts) 复用认证连接，[会话模块](../../services/api/src/lib/session.ts) 已接入 Redis。

## 1. 上一课已经收到 PONG，这次还要检查什么？

上一课的客户端 `redis-cli` 在 Redis 容器中运行。这次客户端在 **Mac 上运行的 Hono 进程里**。浏览器请求 3000 端口的 HTTP 接口，Bun 从 Mac 连接 `127.0.0.1:6379`，再由 Docker 转发到 Redis 容器。两次看到的端口号相同，客户端所在位置不同。端口设置见 [infra/compose.yaml](../../infra/compose.yaml)。

![浏览器访问 Redis 健康检查，由 Hono 调用 Bun 发出 PING，按连接结果返回 200 或 503](图解/04-11-Hono与Redis.png)

[时序图源码](图解/源码/04-11-Hono与Redis.mmd)

## 2. 新增 Redis 连接检查

打开 [services/api/src/lib/redis.ts](../../services/api/src/lib/redis.ts)。本机使用 Bun 1.3.14，已验证内置 [RedisClient](https://bun.com/docs/runtime/redis) 提供 [ping()](https://bun.com/reference/bun/RedisClient/ping)。无需执行安装命令，无需修改 `package.json`、`infra/.env` 或 Compose 服务定义。

```ts
import { RedisClient } from "bun"; // Bun 内置的 Redis 客户端

export async function checkRedis(): Promise<boolean> {
  // 本课单独检查一次新连接，地址对应 Docker 发布到 Mac 的端口
  const redis = new RedisClient("redis://127.0.0.1:6379", {
    connectionTimeout: 2000, // 建立连接的超时时间，单位为毫秒
    idleTimeout: 2000, // 连接后长时间收不到数据就断开
    autoReconnect: false, // 本次检查失败后不在后台反复重连
  });

  try {
    const reply = await redis.ping(); // 第一条命令自动建立连接
    return reply === "PONG"; // 收到预期回复才算健康
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";
    console.error("Redis 健康检查失败", code); // 只在后端记录错误码
    return false;
  } finally {
    redis.close(); // 释放本次检查专用的连接
  }
}
```

- 创建实例时还没有发送命令。第一次调用 `ping()` 时自动连接并发送 [PING](https://redis.io/docs/latest/commands/ping/)。本课只验证连接和回复，没有读写任何业务键。
- [两个超时选项](https://bun.com/reference/bun/RedisOptions)都以毫秒计。`connectionTimeout` 管建立连接的过程，`idleTimeout` 管连续收不到服务端数据的时间。两项分别计时，整次 HTTP 请求没有固定的两秒总时限。
- 这次练习验证每次新连接能否成功。每次请求有自己的客户端，成功或失败都会经过 `finally`。失败后再次访问该接口，会重新建立连接。验证时发现的重复手动连接问题见 [ISSUE-025](10-开发问题记录.md)。后续高频的会话读写会单独设计复用和故障恢复。

## 3. 在 Hono 入口注册路由

> 本节展示首次接入时的入口。现有项目在 [routes/health.ts](../../services/api/src/routes/health.ts) 定义三个健康检查，由 [app.ts](../../services/api/src/app.ts) 统一挂载。见 [04-27 Hono 路由统一注册](04-27-Hono路由统一注册.md)。

在下方历史示例中，`index.ts` 直接导入 `checkRedis`，把新路由放在数据库健康检查下方。沿用项目的顶层 `success` 和 `status` 字段，通过 [c.json()](https://hono.dev/docs/api/context#json) 指定状态码。

```ts
import { checkDatabase } from "@huiyinli/db"; // 引入数据库检查函数
import { Hono } from "hono";

import { checkRedis } from "./lib/redis"; // 引入 Redis 检查函数
import { fail } from "./lib/response"; // 统一返回业务错误
import { authRoutes } from "./routes/auth"; // 引入认证路由模块
import { userRoutes } from "./routes/users"; // 引入用户路由模块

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
  const code = "code" in error ? error.code : "UNKNOWN";
  console.error("请求处理失败", code); // 只在服务端记录错误码
  return fail(c, "INTERNAL_ERROR"); // 不向客户端暴露原始异常
});

export default app;
```

## 4. 在项目里验收

[开发脚本](../../services/api/package.json)使用 Bun 的 `--watch` 模式。若 API 正在运行，保存后等进程重启再刷新即可。未运行时，在 [services/api/](../../services/api/) 执行 [Hono 官方开发命令](https://hono.dev/docs/getting-started/bun)。

```bash
bun run dev
```

依次打开三个地址，在开发者工具的网络面板观察 HTTP 状态码。

| 地址                                                            | 成功时的含义                              |
| --------------------------------------------------------------- | ----------------------------------------- |
| [GET /api/health](http://127.0.0.1:3000/api/health)             | 200，Hono 能响应，保留 Shell 使用的字段   |
| [GET /api/health/db](http://127.0.0.1:3000/api/health/db)       | 200，PostgreSQL 返回了预期的查询结果      |
| [GET /api/health/redis](http://127.0.0.1:3000/api/health/redis) | 200，通过本机映射端口收到了 Redis 的 PONG |

Redis 健康时预期为 HTTP 200。

```json
{
  "success": true,
  "status": "healthy"
}
```

如果访问新地址时出现以下结果，先按状态码定位。

- **404 和 `ROUTE_NOT_FOUND`**　API 尚未匹配到路由。先检查路径、文件是否保存以及正在运行的入口。这是本课动手前项目的实测状态。
- **503 和 `unavailable`**　路由已经执行，Redis 检查未通过。到 [infra/](../../infra/) 运行 [docker compose ps](https://docs.docker.com/reference/cli/docker/compose/ps/)，核对 `redis` 服务健康状态和 `127.0.0.1:6379->6379/tcp`，再看 API 终端里的错误码。无需停掉正常服务来测试失败分支。

**示例验证**　2026-12-22，独立副本通过类型、lint 和格式检查。Hono CLI 在 Bun 运行时连接项目 Redis 返回 200。另在副本中分别验证正常连接、连接被拒绝、接受 TCP 连接后无响应三种情况。每组同时请求四次，再单独复查一次，正常组均为 200，两个失败组均为 503。原有应用与数据库健康检查始终为 200。测试没有更改项目端口或停止容器。

**2026-12-23 · 项目验收**　本机 3000 端口的应用、数据库和 Redis 健康接口均返回 200。Hono CLI 在 Bun 下复查 Redis 接口，得到 `healthy` 和 `Cache-Control: no-store`。未登录访问 `/api/users/me` 仍返回 401。下一课学习 [Redis 连接复用与断线恢复](04-12-Redis连接复用.md)。
