# 04-26 回音里｜Runtime 与数据库注入

[项目目录](README.md) · [上一课，Schema 子路径](04-25-Schema子路径导出.md) · [通知入库](05-07-真实用户与通知入库.md) · [V1 进度](08-V1开发与验收.md#当前进度)

```text
回音里社区/
├── packages/
│   └── db/
│       └── src/
│           ├── client.ts                      # 修改，统一判空并提供关池函数
│           ├── health.ts                      # 修改，在探测时取库
│           └── index.ts                       # 修改，公开取库函数与非空类型
└── services/
    └── api/
        └── src/
            ├── runtime.ts                     # 新增，按入口装配依赖
            ├── index.ts                       # 修改，挂载路由并区分缺配置错误
            ├── routes/
            │   ├── auth.ts                    # 修改，注册和登录通过校验后取库
            │   └── users.ts                   # 修改，保留会话和缓存优先顺序
            ├── modules/
            │   └── notifications/
            │       ├── adapters/
            │       │   └── persistence/
            │       │       └── insert-notification.ts # 修改，接收 db
            │       ├── index.ts               # 修改，公开通知模块工厂
            │       └── module.ts              # 修改，把 db 交给写入函数
            ├── lib/
            │   └── rabbitmq/
            │       ├── consumers/
            │       │   └── interaction.ts     # 修改，接收保存函数并提供退出信号
            │       └── handlers/
            │           ├── like.ts            # 修改，传入保存函数
            │           └── comment.ts         # 修改，传入保存函数
            └── scripts/
                ├── helpers/
                │   └── get-demo-user-ids.ts   # 修改，接收非空 db
                ├── create-demo-user.ts        # 修改，脚本结束统一关池
                ├── update-delete-demo-user.ts # 修改，复用脚本入口并保留事务
                ├── publish-like.ts            # 修改，查找用户后发布
                ├── publish-comment.ts         # 修改，查找用户后发布
                └── consume-likes.ts           # 修改，启动前检查，退出后关池
```

**2026-12-29 · 已完成**　原来有八处业务代码自行判断数据库实例是否为空。现在只有数据库包能读到可空的实例。Runtime 负责决定谁在什么时机拿到数据库，通知模块负责把数据库传给具体的读写函数。无需新增环境变量、安装依赖或执行迁移。

## 1. 先读 Runtime

![三个入口需要数据库的时机](图解/04-26-Runtime与数据库注入.png)

[分工图源码](图解/源码/04-26-Runtime与数据库注入.mmd) · 图中的三条路径分别运行在独立的 Bun 进程。每个进程复用自己的 Drizzle 实例与 Postgres.js 连接池。

下面同步 [04-27](04-27-Hono路由统一注册.md) 的 Runtime 版本。消费者和短脚本的函数保持原样。

[services/api/src/runtime.ts](../../services/api/src/runtime.ts)

```ts
import { checkDatabase, closeDatabase, getDatabase, type AppDb } from "@huiyinli/db"; // 引入数据库检查函数

import { checkRedis } from "./lib/redis"; // 引入 Redis 检查函数
import { createNotificationModule } from "./modules/notifications";

export function createApiRuntime() {
  // 传函数，让校验失败或命中 Redis 的请求可以直接返回
  return { getDatabase, checkDatabase, checkRedis };
}

export type ApiRuntime = ReturnType<typeof createApiRuntime>;

export async function createConsumerRuntime() {
  // 消费每条消息都需要写库，先探测一次，失败时不订阅
  if (!(await checkDatabase())) throw new Error("消费者数据库检查失败");
  const db = getDatabase(); // 复用探测时的 Drizzle 实例
  return { notifications: createNotificationModule(db) };
}

export async function runDatabaseScript(task: (db: AppDb) => Promise<void>) {
  try {
    const db = getDatabase();
    await task(db);
  } finally {
    await closeDatabase(); // 只关闭本次脚本进程的连接池
  }
}
```

读代码时留意括号。传入 `getDatabase` 表示把函数交给路由，执行 `getDatabase()` 才会拿到实例。调用它只做判空，不会申请新连接或执行 SQL。

| 入口       | 传入什么           | 为什么                                                                     |
| ---------- | ------------------ | -------------------------------------------------------------------------- |
| Hono       | `getDatabase` 函数 | 请求可能只需校验参数、返回未登录或读取缓存。缺少密码时基础健康检查仍可用。 |
| 互动消费者 | 非空的 `db`        | 每条有效消息都要保存通知。先执行一次 `SELECT 1`，成功后再装配并订阅。      |
| 四个短脚本 | 非空的 `db`        | 每次执行都有明确结束点，统一在 `finally` 关闭本次脚本的连接池。            |

## 2. 数据库包只在一处判空

沿用参考项目印前模块的命名，区分创建连接和使用连接。回音里将可空的 `runtimeConnection` 留在数据库包内，只有 `getDatabase()` 能向业务层交出非空的 `db`。这样既能让健康接口独立响应，也能让通知模块使用 `createNotificationModule(db)` 的写法。

| 名称                | 读代码时的含义                                                                     |
| ------------------- | ---------------------------------------------------------------------------------- |
| `createDatabase()`  | 进程加载数据库包时调用一次。创建成功返回 `{ client, db }`，初始化失败返回 `null`。 |
| `runtimeConnection` | 本进程持有的工厂返回值，保留在包内。                                               |
| `client`            | Postgres.js 客户端。任务结束时，`closeDatabase()` 调用它的 `end()`。               |
| `db`                | 基于同一个客户端创建的 Drizzle 实例。用于查询、插入、更新和事务。                  |
| `getDatabase()`     | 检查 `runtimeConnection` 后交出其中的 `db`，不会重新创建连接池。                   |

[client.ts](../../packages/db/src/client.ts) 在模块加载时初始化。缺配置时保留空值，方便 Hono 继续处理无需查库的请求。业务第一次真正需要查询时，`getDatabase()` 通过抛出 `DatabaseNotConfiguredError` 排除空值。由返回类型推导出的 `AppDb` 用于约束持久化层参数。

[packages/db/src/client.ts](../../packages/db/src/client.ts)

```ts
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

function createDatabase() {
  try {
    const password = process.env.POSTGRES_PASSWORD; // 从入口加载的环境变量读取
    if (!password) throw new Error("未读取到 POSTGRES_PASSWORD");

    const client = postgres({
      host: "127.0.0.1", // Bun 运行在本机
      port: 5434, // Docker 映射到本机的端口
      database: "huiyinli", // 对应 POSTGRES_DB
      user: "huiyinli", // 对应 POSTGRES_USER
      password, // 由入口传入，不拼接连接字符串
    });

    const db = drizzle({ client }); // Drizzle 复用这个 Postgres.js 客户端
    return { client, db }; // client 管理连接池，db 执行业务查询
  } catch {
    console.error("数据库初始化失败，请检查开发脚本和 infra/.env");
    return null; // 缺少密码时保留原来的健康检查
  }
}

// 在模块里创建一次客户端，让多个请求复用连接池
const runtimeConnection = createDatabase();

export class DatabaseNotConfiguredError extends Error {}

// 供健康检查、业务模块和独立脚本导入，取库时统一排除 null
export function getDatabase() {
  if (!runtimeConnection) throw new DatabaseNotConfiguredError("数据库未配置");
  return runtimeConnection.db; // 复用本进程的实例，不额外执行 SQL
}

export type AppDb = ReturnType<typeof getDatabase>;

export async function closeDatabase() {
  await runtimeConnection?.client.end(); // 启动失败时可能没有实例，清理不再调用 getDatabase()
}
```

[health.ts](../../packages/db/src/health.ts) 通过实际查询确认数据库可达。即使已经拿到实例，后续查询仍可能因为网络、权限或约束失败。探测不会保证下一条写入一定成功。

[packages/db/src/health.ts](../../packages/db/src/health.ts)

```ts
import { DatabaseNotConfiguredError, getDatabase } from "./client"; // 健康检查和业务查询共用同一个实例

export async function checkDatabase(): Promise<boolean> {
  try {
    const db = getDatabase();
    const [result] = await db.execute<{ ok: number }>("SELECT 1 AS ok"); // 通过 Drizzle 执行 SQL，取第一行

    return result?.ok === 1; // 检查数据库实际返回的值
  } catch (error) {
    if (error instanceof DatabaseNotConfiguredError) return false; // 缺配置时仍能访问基础健康接口

    const cause = error instanceof Error ? error.cause : undefined; // Drizzle 把驱动异常放在 cause 里
    const failure = cause instanceof Error && "code" in cause ? cause : error;
    const code = failure instanceof Error && "code" in failure ? failure.code : "UNKNOWN";

    console.error("数据库检查失败", code); // 仅在后端记录错误码

    return false;
  }
}
```

[packages/db/src/index.ts](../../packages/db/src/index.ts)

```ts
export { getDatabase, closeDatabase, DatabaseNotConfiguredError, type AppDb } from "./client"; // 让其他工作区可以通过包名导入数据库实例
export { checkDatabase } from "./health"; // 统一导出数据库健康检查
```

## 3. Hono 延迟到请求需要时取库

在 04-26 初版中，`createApiRuntime()` 还会创建两个路由实例。[04-27](04-27-Hono路由统一注册.md) 已将创建和挂载操作移到 [app.ts](../../services/api/src/app.ts)。Runtime 现在只为 HTTP 入口提供 `getDatabase`、`checkDatabase` 和 `checkRedis`。

- [index.ts](../../services/api/src/index.ts) 启动时创建一次 Runtime 并默认导出应用。[app.ts](../../services/api/src/app.ts) 把缺配置异常映射为 `DATABASE_UNAVAILABLE`（503），其他未分类异常仍走 500。[健康检查](../../services/api/src/routes/health.ts) 沿用自己的响应结构。
- [auth.ts](../../services/api/src/routes/auth.ts) 的 `createAuthRoutes(getDatabase)` 在输入校验后才取库。注册信息错误仍是 400。登录成功后使用原来的 Redis 会话，退出无需 PostgreSQL。
- [users.ts](../../services/api/src/routes/users.ts) 的 `createUserRoutes(getDatabase)` 先检查会话或 UUID。公开资料命中 Redis 时直接返回，未命中或 Redis 不可用再查库。查询本人仍需确认账号存在。

## 4. 从启动到第一条消息

[消费入口](../../services/api/src/scripts/consume-likes.ts) 启动时只装配一次。[模块入口](../../services/api/src/modules/notifications/index.ts) 公开工厂，[module.ts](../../services/api/src/modules/notifications/module.ts) 让写入函数记住这次传入的数据库对象。每条消息到达时只需传事件。下方代码已同步 [06-01 查询我的通知](06-01-查询我的通知.md) 的查询逻辑，HTTP 请求通过会话校验后才取库，消费者仍只使用保存函数。

[services/api/src/modules/notifications/module.ts](../../services/api/src/modules/notifications/module.ts)

```ts
import type { AppDb } from "@huiyinli/db";

import { insertNotification } from "./adapters/persistence/insert-notification";
import { selectNotifications } from "./adapters/persistence/list-notifications";
import { createNotificationApplication } from "./application/create-notification";
import { createNotificationListApplication } from "./application/list-notifications";

export function createNotificationModule(db: AppDb) {
  // 原先在模块加载时把 Drizzle 写入函数交给应用层，点赞和评论共用这套实现
  // 现在由 Runtime 在探测通过后调用工厂，写入函数记住传进来的 db
  const { saveNotification } = createNotificationApplication((notification) =>
    insertNotification(db, notification),
  );

  // 查询和写入共用传入的 db，路由只需提供当前用户的 ID
  const { listNotifications } = createNotificationListApplication((receiverId, limit) =>
    selectNotifications(db, receiverId, limit),
  );

  return { saveNotification, listNotifications }; // 保留消费者使用的 saveNotification
}

export type SaveNotification = ReturnType<typeof createNotificationModule>["saveNotification"];
```

[写入适配器](../../services/api/src/modules/notifications/adapters/persistence/insert-notification.ts) 用传入的实例执行 SQL。[互动消费者](../../services/api/src/lib/rabbitmq/consumers/interaction.ts) 把同一个保存函数交给[点赞](../../services/api/src/lib/rabbitmq/handlers/like.ts)或[评论](../../services/api/src/lib/rabbitmq/handlers/comment.ts)处理函数。完整调用见[通知模块分层](05-07-真实用户与通知入库.md#41-通知模块如何保存一条通知)。

![订阅前探测，收到退出信号后等待连接和在途消息处理完成](图解/04-26-消费者启动与退出.png)

[时序图源码](图解/源码/04-26-消费者启动与退出.mmd) · 图中成功路径使用正常 ACK 模式。开启 [05-08 演示开关](05-08-消息重投与消费幂等.md)会在保存之后、确认之前暂停。

[services/api/src/scripts/consume-likes.ts](../../services/api/src/scripts/consume-likes.ts)

```ts
import { closeDatabase } from "@huiyinli/db";

import { consumeInteractions } from "../lib/rabbitmq/consumers/interaction";
import { createConsumerRuntime } from "../runtime";

try {
  const { notifications } = await createConsumerRuntime();
  const { stop, closed } = await consumeInteractions(notifications.saveNotification); // 保留原脚本入口，同时消费点赞和评论
  console.log("等待点赞和评论消息，按 Ctrl+C 停止");
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  await closed; // 订阅成功后保持运行，等待连接关闭和在途写入结束
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
} catch {
  console.error("消费启动失败，请检查 infra/.env、数据库、RabbitMQ 服务及路由配置");
  process.exitCode = 1;
} finally {
  // 该消费者独立运行，连接结束时再关闭本进程的数据库连接池
  await closeDatabase().catch(() => {
    process.exitCode = 1;
  });
}
```

1. 探测失败时不会连接 RabbitMQ。探测成功后，`consumeInteractions` 返回 `stop` 和 `closed`，此时订阅已建立。
2. 正常处理时，新通知返回通知 ID，指定联合键重复返回 `null`，两者都可以确认。写入抛错时停止消费，未确认消息回队。
3. 收到 SIGINT 或 SIGTERM 时先关闭消息连接。当前 `prefetch(1)` 只允许一条未确认消息，`closed` 等待这条消息的处理完成后才结束。若以后增大预取数，应同时跟踪全部在途任务。
4. 如果写库还在等待，旧消费者退出前不会补发 ACK。即使这次写入最终成功，下一次投递仍可利用原事件 ID 去重。入口在 `finally` 中关闭本进程的连接池。

## 5. 四个短脚本如何复用入口

[创建练习用户](../../services/api/src/scripts/create-demo-user.ts)和[修改删除练习用户](../../services/api/src/scripts/update-delete-demo-user.ts)接收 `runDatabaseScript` 提供的实例。事务内仍用 `tx`，确保异常时整笔回滚。[发布点赞](../../services/api/src/scripts/publish-like.ts)和[发布评论](../../services/api/src/scripts/publish-comment.ts)把同一实例交给[查询两名用户的函数](../../services/api/src/scripts/helpers/get-demo-user-ids.ts)。查询不到用户时不会发布。脚本成功或失败都经过同一个清理入口。

## 6. 验证记录

| 范围                 | 验证结果                                                                                                                                               |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 项目只读检查         | 从 API 导入数据库包，两次获取得到同一实例。数据库健康检查通过，并查到两位不同的练习用户。未在项目队列收发消息。                                        |
| 无密码的独立进程     | 基础健康检查 200，数据库健康检查 503。无效参数 400、无会话 401、有效输入需要查库时 503。                                                               |
| 隔离 HTTP 验证       | 41 次请求覆盖注册、登录、资料读写、缓存和退出。缺配置时暖缓存仍命中，模拟未知查询异常保持 500。                                                        |
| 隔离脚本与消费者验证 | 四个短脚本的成功、失败均只关闭一次连接池。缺配置、密码错误时未连接消息队列。写入失败恢复、ACK 之前重投、锁等待时退出后重投均符合预期。临时容器已移除。 |

数据库包类型、API 源码类型、lint 和格式检查通过。完整 API 类型检查仍有 [ISSUE-036](10-开发问题记录.md#issue-036api-完整类型检查遇到-drizzle-声明错误) 的三条 Drizzle 声明诊断。项目队列的操作记录见 [05-08](05-08-消息重投与消费幂等.md#7-本次验收)，隔离验证单独记录。
