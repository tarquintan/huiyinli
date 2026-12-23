# 04-12 回音里｜Redis 连接复用与断线恢复

[项目目录](README.md) · [上一课，Hono 连接 Redis](04-11-Hono与Redis.md) · [业务接口与 Redis](04-业务接口与Redis.md) · [V1 进度](08-V1开发与验收.md)

```text
services/api/src/
└── lib/
    └── redis.ts  # 修改，复用可用连接，旧连接断开时为 PING 重试一次
```

**2026-12-23 · 已完成**　项目的 [redis.ts](../../services/api/src/lib/redis.ts) 已复用客户端。连续两批请求复用了同一个连接，空闲后再请求也全部成功。原有 [HTTP 接口](../../services/api/src/index.ts) 和 [Map 会话](../../services/api/src/lib/session.ts) 保持不变。

## 1. 两次请求，几条连接？

第一次访问时，`getRedis()` 创建客户端，在第一个 `await` 之前保存引用。第一条 [PING](https://redis.io/docs/latest/commands/ping/) 发起连接。紧接着的请求可以取到同一个客户端，每次仍然向 Redis 发送 PING。复用范围是当前进程的这个模块实例。

![正常时复用连接，已连接的客户端报连接关闭时只重试一次，仍失败则返回 503](图解/04-12-Redis连接复用.png)

[时序图源码](图解/源码/04-12-Redis连接复用.mmd)

## 2. 手动修改 redis.ts

打开 [services/api/src/lib/redis.ts](../../services/api/src/lib/redis.ts)。保留上一课的端口、超时配置和错误码记录，移除每次成功后也会执行的关闭操作。原来的 `checkRedis()` 仍然返回 `Promise<boolean>`。

```ts
import { RedisClient } from "bun"; // Bun 内置的 Redis 客户端

let sharedRedis: RedisClient | undefined; // 同一个 API 进程内复用

function getRedis(): RedisClient {
  if (sharedRedis) return sharedRedis; // 已有客户端，直接复用

  // 上一课每次检查都新建连接，本课按需创建，地址对应 Docker 发布到 Mac 的端口
  const redis = new RedisClient("redis://127.0.0.1:6379", {
    connectionTimeout: 2000, // 建立连接的超时时间，单位为毫秒
    idleTimeout: 2000, // 连接后长时间收不到数据就断开
    autoReconnect: false, // 本次检查失败后不在后台反复重连
  });

  redis.onconnect = () => {
    console.info("Redis 连接已建立"); // 练习时观察实际建连次数
  };

  redis.onclose = () => {
    if (sharedRedis === redis) sharedRedis = undefined; // 旧连接关闭时不能清掉新客户端
  };

  sharedRedis = redis; // 在第一个 await 之前保存，并发请求也能复用
  return redis;
}

export function checkRedis(): Promise<boolean> {
  return pingRedis(true); // 本次健康检查最多额外尝试一次
}

async function pingRedis(canRetry: boolean): Promise<boolean> {
  const redis = getRedis();
  const wasConnected = redis.connected; // 记录检查前的状态，实际是否可用仍由 PING 判断

  try {
    const reply = await redis.ping(); // 第一条命令自动建立连接
    return reply === "PONG"; // 收到预期回复才算健康
  } catch (error) {
    if (sharedRedis === redis) {
      sharedRedis = undefined; // 先移除失败的客户端，下次请求会重新创建
      redis.close(); // 只释放失败的连接，正常返回时保留连接
    }

    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";

    if (canRetry && wasConnected && code === "ERR_REDIS_CONNECTION_CLOSED") {
      return pingRedis(false); // 旧连接断开，只给本次 PING 一次重试机会
    }

    console.error("Redis 健康检查失败", code); // 只在后端记录错误码
    return false;
  }
}
```

### 旧连接为什么要判断身份？

假设请求 A 和 B 都在使用客户端 1。A 先发现连接断开，清空共享引用并创建客户端 2。稍后 B 的错误处理或客户端 1 的关闭回调才执行。此时 `sharedRedis === redis` 为假，旧回调就不会清空客户端 2。

### 为什么只重试一次？

[RedisClient 的连接状态和事件](https://bun.com/docs/runtime/redis)可以帮助判断何时清理引用。`connected` 记录的是检查开始前客户端所见的状态。是否真正可用仍需等待 [ping()](https://bun.com/reference/bun/RedisClient/ping) 的结果。

| 情况                                             | 本次行为                                                          |
| ------------------------------------------------ | ----------------------------------------------------------------- |
| 收到 `PONG`                                      | 返回 200，连接保持可复用                                          |
| 检查前已连接，收到 `ERR_REDIS_CONNECTION_CLOSED` | 取新的客户端并调用 `pingRedis(false)`，成功返回 200，失败返回 503 |
| 首次建连被拒绝，或出现超时等其他错误             | 本次返回 503，下次请求可以重新建立连接                            |
| 空闲时已经触发 `onclose`                         | 移除旧引用，下一次请求直接新建客户端                              |

[autoReconnect](https://bun.com/reference/bun/RedisOptions) 控制客户端的自动重连。本课将它关闭，由检查函数决定什么时候再发一次 PING。两秒空闲超时沿用上一课，方便观察连接变化。这里的重试仅针对无副作用的 PING。以后练习点赞计数时，若服务器已完成加一但客户端没有收到回复，重复执行可能多加一次。

## 3. 在同一个 API 进程验证

如果 3000 端口还没有 API 进程监听，先在 [services/api/](../../services/api/) 执行 [Hono 的 Bun 开发命令](https://hono.dev/docs/getting-started/bun)，保持终端运行。

```bash
bun run dev
```

保存文件后打开 [Redis 健康检查](http://127.0.0.1:3000/api/health/redis)，观察运行 API 的终端。确认浏览器停留在项目的 3000 端口，等待几秒后，在浏览器开发者工具的 Console 执行以下练习。它只请求本机的健康检查地址，无需写入项目文件。

```js
const requests = Array.from({ length: 4 }, async () => {
  const response = await fetch("/api/health/redis");
  return response.status; // 收集每次请求的 HTTP 状态码
}); // 在回调结束后再关闭 Array.from

await Promise.all(requests); // 等待四个请求全部完成
```

1. 预期四个状态码都是 200。观察这一批请求新增的连接日志。首次需要建连时，正常情况下只新增一条「Redis 连接已建立」，有现成连接时可能不新增。
2. 间隔几秒再执行同一段。旧连接若还可用，就继续复用。旧连接若已关闭，应能恢复并返回 200。定时器和关闭事件时机取决于运行环境。
3. 复查 [应用健康检查](http://127.0.0.1:3000/api/health) 和 [数据库健康检查](http://127.0.0.1:3000/api/health/db) 仍为 200。不要以多次独立启动 CLI 进程的方式判断模块是否复用。

**验证依据**　独立副本使用 Bun 1.3.14、Hono 5.0.3 和项目 Redis 8.12.2。四次并发与紧随的一次请求均为 200，通过 [CLIENT LIST](https://redis.io/docs/latest/commands/client-list/) 确认连接 ID 相同。空闲约三秒后再次请求也为 200，观察到新的连接 ID。使用仅限本机的临时转发端口模拟中断，首次中断后恢复为 200，重试也中断时为 503，下一次恢复成功。无响应时约两秒返回 503。项目容器始终运行。相关排查见 [ISSUE-026](10-开发问题记录.md)。

## 4. 控制台出现四个 undefined，怎么定位？

先打开 Network 面板，清空记录，用 `health/redis` 过滤，再执行一批。若网络面板里没有新增请求，检查 `Array.from` 的右括号。写成 `Array.from({ length: 4 }), async () => …` 会让数组提前生成，四个元素都是 `undefined`。回调落到了 `Promise.all` 的第二个参数上，没被调用。此时 `response.status` 这一行也没有执行。参见 [Array.from 的第二个参数](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/Array/from) 和 [Promise.all 的参数](https://developer.mozilla.org/zh-CN/docs/Web/JavaScript/Reference/Global_Objects/Promise/all)。

![回调位置错误时没有请求，修正后四个并发请求共用一条 Redis 连接](图解/04-12-并发请求检查.png)

[时序图源码](图解/源码/04-12-并发请求检查.mmd) · [ISSUE-027](10-开发问题记录.md)

## 5. 项目验收

2026-12-23，在本机 Chrome 对运行在 3000 端口的项目 API 进行检查。结合浏览器实际发出的请求、Redis 连接计数及连接 ID 对照。

| 操作                       | 本批 HTTP 请求 | 返回结果         | 本批新增 Redis 连接 |
| -------------------------- | -------------- | ---------------- | ------------------- |
| 回调放在 `Array.from` 外面 | 0              | 四个 `undefined` | 0                   |
| 正确执行第一批             | 4              | 全部 200         | 1                   |
| 立即再执行一批             | 4              | 全部 200         | 0，连接 ID 不变     |
| 空闲约 3.2 秒再执行        | 4              | 全部 200         | 1，连接 ID 已变化   |

终端每次触发 `onconnect` 才打印一次「Redis 连接已建立」。页面首次打开、刷新、空闲后重连或独立 CLI 检查都可能产生新日志。只比较同一批请求前后的增量。截图中的累计行数无法确定每次建连对应哪个操作。

下一课学习 [Redis 访问控制与环境变量](04-13-Redis访问控制.md)，为容器健康检查和 Bun 客户端分别配置认证。
