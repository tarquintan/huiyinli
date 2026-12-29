# 04-14 回音里｜把登录会话从 Map 迁移到 Redis

[项目目录](README.md) · [上一课，Redis 访问控制](04-13-Redis访问控制.md) · [内存会话](04-10-登录与会话.md) · [V1 进度](08-V1开发与验收.md)

> 下方是由 Map 迁入 Redis 时的版本。当前[容器配置](../../infra/compose.yaml)还包含 RabbitMQ 和公开资料缓存权限。已有环境请保留这些设置，资料修改流程见 [04-16](04-16-修改本人资料与缓存失效.md)，当前路由的数据库注入方式见 [04-26](04-26-Runtime与数据库注入.md)。

```text
回音里社区/
├── infra/
│   └── compose.yaml  # 修改，只给会话键开放读写和 TTL
└── services/
    └── api/
        └── src/
            ├── lib/
            │   ├── redis.ts     # 修改，复用连接并区分未命中与故障
            │   ├── response.ts  # 修改，增加会话服务不可用错误
            │   └── session.ts   # 修改，使用 Redis 创建、查询、撤销会话
            └── routes/
                ├── auth.ts      # 修改，登录和退出等待 Redis 操作完成
                └── users.ts     # 修改，查询当前用户时区分 401 和 503
```

**2026-12-23 · 已完成**　项目已将登录会话迁移到 Redis。三个独立的 Bun 进程验证了登录、跨进程读取、会话轮换和退出。

## 1. 先看验收目标

用同一客户端登录，记录返回的用户 ID。只重启 API，在一小时内重新访问 `GET /api/users/me`，仍能看到自己的资料。退出后再次访问应得到 401。本课验证的是 API 进程重启，Redis 自身重启时会话能否恢复取决于持久化策略。

![会话写入 Redis，API 重启后读取同一会话，区分过期和服务不可用](图解/04-14-Redis会话.png)

[时序图源码](图解/源码/04-14-Redis会话.mmd)

浏览器把随机会话 ID 保存在 Cookie 里，后端对它取 SHA-256 摘要生成 Redis 键。键的结构为 `session:<摘要>`，值为用户 ID。密码哈希和公开资料仍留在 PostgreSQL，查询本人资料时沿用现有字段选择。不要在日志、截图或命令历史中记录真实 Cookie。参见 [OWASP 会话管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)。

### 如何区分会话 ID 和用户 ID

- `cookieName` 是浏览器查找 Cookie 时使用的名称。取出的值就是 `sessionId`，无需额外的 `cookieId`。
- `previousSessionId` 是本次登录前客户端带来的旧会话 ID。重新登录会生成新的 `sessionId`，同一个账号的 `userId` 保持不变。
- `buildSessionKey(sessionId)` 计算 `sessionIdHash`，返回带前缀的 `sessionKey`。Redis 用这个键查到 `userId`，再按用户主键查 PostgreSQL。

## 2. 先给会话键授权

在运行 API 的终端按 `Ctrl+C`。原 Map 中的会话会随进程退出而消失，接入后需要重新登录一次。本课开始前 Redis 只允许 PING。修改 [Redis ACL](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/) 后，`~session:*` 限定可访问的键，`+get +set +del` 用于会话操作，`+ttl` 用于练习观察剩余时间。不要开放所有键。

打开 [infra/compose.yaml](../../infra/compose.yaml)。

```yaml
name: huiyinli # Compose 项目名称，区分不同项目的容器和数据卷

services: # 定义当前项目需要的服务
  postgres: # PostgreSQL 服务名称
    image: postgres:17-alpine # 使用 PostgreSQL 17 Alpine 镜像

    environment: # 传入容器的环境变量
      POSTGRES_USER: huiyinli # 初始化数据库管理员
      POSTGRES_DB: huiyinli # 初始化数据库名称
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?请先在 infra/.env 中填写数据库密码}

    ports: # 端口映射
      - "127.0.0.1:5434:5432" # 本机地址:本机端口:容器端口

    volumes: # 数据持久化
      - postgres_data:/var/lib/postgresql/data

    healthcheck: # 容器健康检查
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s # 每隔 5 秒检查一次
      timeout: 3s # 单次检查超时时间
      retries: 10 # 连续失败 10 次后标记为不健康

  redis: # 与 postgres 同级，单独运行 Redis
    image: redis:8-alpine # 使用 Redis 8 官方 Alpine 镜像

    secrets:
      - redis_password # 只给 Redis 容器挂载这份密码

    command: # 读取密码文件，为 default 用户设置 ACL
      - sh
      - -ec
      - |
        # 密码文件缺失或为空时退出，避免匿名启动
        test -s /run/secrets/redis_password
        # 取文件的 SHA-256 摘要，保留 PING，并把读写范围限定到 session:*
        hash=$$(sha256sum /run/secrets/redis_password | cut -d ' ' -f 1)
        exec docker-entrypoint.sh redis-server --user default reset on "#$$hash" +ping +get +set +del +ttl '~session:*'

    ports:
      - "127.0.0.1:${REDIS_PORT:-6379}:6379" # 供后续在 Mac 上运行的 Hono 连接

    volumes:
      - redis_data:/data # 单独保存 Redis 写入磁盘的数据文件

    healthcheck:
      test: # 只给健康检查进程设置 redis-cli 使用的密码
        - CMD-SHELL
        - |
          export REDISCLI_AUTH="$$(cat /run/secrets/redis_password)"
          test "$$(redis-cli PING)" = "PONG" # 收到 PONG 才算健康
      interval: 5s
      timeout: 3s
      retries: 10

volumes: # 声明项目使用的命名数据卷
  postgres_data:
  redis_data: # 新增 Redis 的命名卷

secrets:
  redis_password:
    environment: REDIS_PASSWORD # 从 infra/.env 获取，按文件提供给容器
```

在 [infra/](../../infra/) 依次执行 [配置校验](https://docs.docker.com/reference/cli/docker/compose/config/) 和 [更新 Redis 服务](https://docs.docker.com/reference/cli/docker/compose/up/)。原有的命名卷和 PostgreSQL 服务保持不变。

```bash
docker compose config --quiet
docker compose up --wait redis
docker compose ps
```

验证 [redis-cli](https://redis.io/docs/latest/develop/tools/cli/) 的访问范围。每条命令在提示时输入 Redis 密码，使用练习键，避免操作实际会话。

```bash
docker compose exec redis redis-cli --askpass SET session:probe hello EX 30
docker compose exec redis redis-cli --askpass TTL session:probe
docker compose exec redis redis-cli --askpass GET demo:ttl
```

第一条返回 OK，第二条在 30 秒内返回剩余秒数，过期后为 -2。第三条必须返回 NOPERM，因为键不在允许的范围内。只检查 PING 无法发现权限遗漏。[SET](https://redis.io/docs/latest/commands/set/) · [TTL](https://redis.io/docs/latest/commands/ttl/)

## 3. 复用同一个客户端

把上一课只执行 PING 的函数提取为 `runRedis<T>`。成功时保留每条命令的原始结果，执行失败时返回 `undefined`。默认关闭重试，需要明确传入 `true` 才会在旧连接关闭时重放一条命令。保留 [Bun 客户端](https://bun.com/docs/runtime/redis) 的认证和连接清理逻辑。

打开 [services/api/src/lib/redis.ts](../../services/api/src/lib/redis.ts)。

```ts
import { RedisClient } from "bun"; // Bun 内置的 Redis 客户端

let sharedRedis: RedisClient | undefined; // 同一个 API 进程内复用

function getRedis(): RedisClient | undefined {
  if (sharedRedis) return sharedRedis; // 已有客户端，直接复用

  // 04-12 连接复用：上一课每次检查都新建连接，本课按需创建，地址对应 Docker 发布到 Mac 的端口
  const password = process.env.REDIS_PASSWORD; // 由开发脚本加载 infra/.env
  const port = process.env.REDIS_PORT || "6379"; // 和 Compose 的本机端口保持一致

  if (!password || !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    console.error("请检查 infra/.env 中的 REDIS_PASSWORD 和 REDIS_PORT");
    return undefined; // 缺少密码时不尝试匿名连接
  }

  const url = new URL(`redis://127.0.0.1:${port}`);
  url.username = "default"; // 对应 Redis ACL 中的用户
  url.password = password; // 交给 URL 处理，不打印包含密码的地址

  const redis = new RedisClient(url.toString(), {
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

export async function checkRedis(): Promise<boolean> {
  const reply = await runRedis((redis) => redis.ping(), true); // 本次健康检查最多额外尝试一次
  return reply === "PONG"; // 收到预期回复才算健康
}

// 只有能安全重放的单条命令才显式开启重试
export async function runRedis<T>(
  command: (redis: RedisClient) => Promise<T>,
  canRetry = false,
): Promise<T | undefined> {
  const redis = getRedis();
  if (!redis) return undefined; // 当前 Redis 配置不可用，健康接口返回 503

  const wasConnected = redis.connected; // 记录执行前的状态，实际是否可用仍由命令结果判断

  try {
    return await command(redis); // 第一条命令自动建立连接，await 让 catch 捕获异步错误
  } catch (error) {
    if (sharedRedis === redis) {
      sharedRedis = undefined; // 先移除失败的客户端，下次请求会重新创建
      redis.close(); // 只释放失败的连接，正常返回时保留连接
    }

    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";

    if (canRetry && wasConnected && code === "ERR_REDIS_CONNECTION_CLOSED") {
      return runRedis(command, false); // 旧连接断开，只给本次命令一次重试机会
    }

    console.error("Redis 命令失败", code); // 只在后端记录错误码
    return undefined; // 命令出错，区别于 GET 未命中返回的 null
  }
}
```

## 4. 为会话故障增加独立的 503 错误

打开 [services/api/src/lib/response.ts](../../services/api/src/lib/response.ts)。

```ts
import type { Context } from "hono";

// 每个错误码对应一个 HTTP 状态码和一条可以公开的提示
const errors = {
  INVALID_JSON: { status: 400, message: "请求体不是有效的 JSON" },
  INVALID_REGISTER_INPUT: { status: 400, message: "注册信息格式错误" },
  INVALID_LOGIN_INPUT: { status: 400, message: "登录信息格式错误" },
  INVALID_CREDENTIALS: { status: 401, message: "用户名或密码错误" }, // 不区分账号不存在和密码错误
  UNAUTHENTICATED: { status: 401, message: "请先登录" }, // 没有有效的登录会话
  USERNAME_TAKEN: { status: 409, message: "用户名已被使用" },
  BODY_TOO_LARGE: { status: 413, message: "请求体过大" },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, message: "请使用 application/json" },
  INVALID_USER_ID: { status: 400, message: "用户 ID 格式错误" },
  USER_NOT_FOUND: { status: 404, message: "用户不存在" },
  ROUTE_NOT_FOUND: { status: 404, message: "接口不存在" },
  DATABASE_UNAVAILABLE: { status: 503, message: "数据库暂不可用" },
  SESSION_UNAVAILABLE: { status: 503, message: "会话服务暂不可用，请稍后重试" },
  INTERNAL_ERROR: { status: 500, message: "服务器内部错误" },
} as const; // 保留 400、404 等字面量类型

type ErrorCode = keyof typeof errors; // 只允许使用上面定义的错误码

export function ok<T>(c: Context, data: T, status: 200 | 201 = 200) {
  return c.json({ success: true, data }, status); // 默认返回 200，创建成功时传 201
}

export function fail(c: Context, code: ErrorCode) {
  const { status, message } = errors[code];
  return c.json({ success: false, code, message }, status);
}
```

## 5. 替换 Map

本课用 [SET EXAT](https://bun.com/reference/bun/RedisClient/set) 在一次写入中指定绝对过期时间。截止时间在调用前算好，重试时沿用同一个新键、用户 ID 和截止时间。普通 [GET](https://redis.io/docs/latest/commands/get/) 不续期。[DEL](https://redis.io/docs/latest/commands/del/) 返回 0 表示键已不存在，重复退出仍算成功。这个重试策略不能直接套到累加点赞数等操作上。

打开 [services/api/src/lib/session.ts](../../services/api/src/lib/session.ts)。

```ts
import { createHash, randomBytes } from "node:crypto";

import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

import { runRedis } from "./redis";

const cookieName = "huiyinli_session";
const ttlSeconds = 60 * 60; // 本地练习中，登录后固定有效 1 小时
const cookieOptions = {
  path: "/api", // 认证路由和用户路由都能收到
  httpOnly: true, // 浏览器脚本不能通过 document.cookie 读取
  sameSite: "Lax",
  secure: process.env.NODE_ENV === "production", // 本机使用 HTTP，生产环境必须用 HTTPS
} as const;

function buildSessionKey(sessionId: string) {
  const sessionIdHash = createHash("sha256").update(sessionId).digest("hex");
  return `session:${sessionIdHash}`; // Redis 键名不直接包含可登录的 Cookie 原值
}

export async function startSession(c: Context, userId: string) {
  const sessionId = randomBytes(32).toString("hex"); // 每次登录都生成新的随机会话 ID
  const sessionKey = buildSessionKey(sessionId);
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds; // Unix 秒，重试也不延长有效期
  const saved = await runRedis((r) => r.set(sessionKey, userId, "EXAT", expiresAt), true);
  if (saved !== "OK") return false; // 写入失败时不签发 Cookie

  const previousSessionId = getCookie(c, cookieName); // Cookie 中保存的是上一次的会话 ID
  if (previousSessionId) {
    const deleted = await runRedis((r) => r.del(buildSessionKey(previousSessionId)), true);
    if (deleted === undefined) return false; // 登录成功前撤销这个客户端的旧会话
  }

  setCookie(c, cookieName, sessionId, { ...cookieOptions, maxAge: ttlSeconds }); // Max-Age 的单位是秒
  return true;
}

export async function endSession(c: Context) {
  const sessionId = getCookie(c, cookieName);
  if (sessionId) {
    const deleted = await runRedis((r) => r.del(buildSessionKey(sessionId)), true);
    if (deleted === undefined) return false; // 撤销失败时保留 Cookie，允许重试退出
  }

  deleteCookie(c, cookieName, cookieOptions); // 通知浏览器删除相同路径下的 Cookie
  return true; // 服务端已撤销或原本就没有这条记录
}

export async function getSessionUserId(c: Context) {
  const sessionId = getCookie(c, cookieName);
  if (!sessionId) return null; // 未登录

  const userId = await runRedis((r) => r.get(buildSessionKey(sessionId)), true);
  if (userId === null) {
    deleteCookie(c, cookieName, cookieOptions); // 会话已过期或被撤销，清理旧 Cookie
  }

  return userId; // 字符串为用户 ID，null 表示未登录，undefined 表示 Redis 不可用
}
```

重登时先创建新记录，再撤销当前客户端的旧会话，最后写 Cookie。两次 Redis 写操作并非原子操作。若第二步失败，返回 503，不下发新 Cookie，未交付的新记录到期后自动清理。这个练习版本没有处理同一浏览器同时提交多次登录的竞争。

## 6. 登录和退出要等到操作结束

打开 [services/api/src/routes/auth.ts](../../services/api/src/routes/auth.ts)。

```ts
import { db } from "@huiyinli/db";
import { users } from "@huiyinli/db/schema";
import { eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";

import { fail, ok } from "../lib/response";
import { endSession, startSession } from "../lib/session";

export const authRoutes = new Hono();

const isProduction = process.env.NODE_ENV === "production";
const passwordSchema = z.string().min(1); // 本地练习只要求非空字符串，Bun 无法对空密码生成哈希

const registerSchema = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,32}$/)
    .toLowerCase(), // 登录名统一小写
  nickname: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[^\p{Cc}]+$/u), // 排除控制字符
  password: isProduction
    ? passwordSchema.refine((value) => {
        const length = Array.from(value).length; // 按 Unicode 码点计数，保留密码中的空格
        return length >= 15 && length <= 128;
      })
    : passwordSchema,
});

const loginSchema = z.strictObject({
  username: registerSchema.shape.username, // 复用注册时的登录名规则
  password: isProduction
    ? passwordSchema.refine((value) => Array.from(value).length <= 128) // 保留空格
    : passwordSchema,
});

const authBodyLimit = bodyLimit({
  maxSize: 16 * 1024, // 注册请求最多 16 KiB，登录和退出沿用同一上限
  onError: (c) => fail(c, "BODY_TOO_LARGE"),
});

function isJson(c: Context) {
  return c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase() === "application/json";
}

// 每个进程准备一次备用哈希，查不到账号时也做一次密码验证
const fallbackHash = Bun.password.hash(crypto.randomUUID(), { algorithm: "argon2id" });

authRoutes.post("/register", authBodyLimit, async (c) => {
  if (!isJson(c)) return fail(c, "UNSUPPORTED_MEDIA_TYPE");

  const body = await c.req.json<unknown>().catch(() => undefined); // 单独处理 JSON 解析失败
  if (body === undefined) return fail(c, "INVALID_JSON");

  const result = registerSchema.safeParse(body);
  if (!result.success) return fail(c, "INVALID_REGISTER_INPUT");
  if (!db) return fail(c, "DATABASE_UNAVAILABLE");

  const { username, nickname, password } = result.data;
  const passwordHash = await Bun.password.hash(password, { algorithm: "argon2id" });

  const [profile] = await db
    .insert(users)
    .values({ username, nickname, passwordHash }) // 只把哈希写入数据库
    .onConflictDoNothing({ target: users.username }) // 由唯一约束处理重名和并发注册
    .returning({
      id: users.id,
      nickname: users.nickname,
      avatarUrl: users.avatarUrl,
      bio: users.bio,
    }); // 只返回公开资料

  if (!profile) return fail(c, "USERNAME_TAKEN");

  return ok(c, profile, 201); // 已创建账号，暂不登录
});

authRoutes.post("/login", authBodyLimit, async (c) => {
  c.header("Cache-Control", "no-store");
  if (!isJson(c)) return fail(c, "UNSUPPORTED_MEDIA_TYPE");

  const body = await c.req.json<unknown>().catch(() => undefined);
  if (body === undefined) return fail(c, "INVALID_JSON");

  const result = loginSchema.safeParse(body);
  if (!result.success) return fail(c, "INVALID_LOGIN_INPUT");
  if (!db) return fail(c, "DATABASE_UNAVAILABLE");

  const { username, password } = result.data;
  const [user] = await db
    .select({ id: users.id, passwordHash: users.passwordHash }) // 只查验证身份需要的字段
    .from(users)
    .where(eq(users.username, username));

  const hash = user?.passwordHash ?? (await fallbackHash);
  const valid = await Bun.password.verify(password, hash); // 输入的密码在前，保存的哈希在后
  if (!user || !valid) return fail(c, "INVALID_CREDENTIALS");

  const started = await startSession(c, user.id); // 只有验证通过才能建立会话
  if (!started) return fail(c, "SESSION_UNAVAILABLE");
  return ok(c, { id: user.id }); // 会话 ID 通过 Set-Cookie 发送，响应体中只有用户 ID
});

authRoutes.post("/logout", authBodyLimit, async (c) => {
  c.header("Cache-Control", "no-store");
  if (!isJson(c)) return fail(c, "UNSUPPORTED_MEDIA_TYPE");

  const ended = await endSession(c); // 只撤销当前客户端携带的会话，重复退出也返回成功
  if (!ended) return fail(c, "SESSION_UNAVAILABLE");
  return ok(c, null);
});
```

## 7. 读取会话时区分三种结果

| 读取结果    | 路由行为                                         |
| ----------- | ------------------------------------------------ |
| 用户 ID     | 继续从 PostgreSQL 查询四个公开字段               |
| `null`      | 无 Cookie、过期或会话已被撤销，返回 401          |
| `undefined` | 无法确认会话，返回 503，保留 Cookie 供恢复后重试 |

打开 [services/api/src/routes/users.ts](../../services/api/src/routes/users.ts)。

```ts
import { db } from "@huiyinli/db";
import { users } from "@huiyinli/db/schema";
import { eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { z } from "zod";

import { fail, ok } from "../lib/response";
import { endSession, getSessionUserId } from "../lib/session";

export const userRoutes = new Hono(); // 用户模块的子路由
const userIdSchema = z.uuid(); // 与 users.id 的 UUID 类型对应

// 固定路径先注册，避免后面的 /:id 把 me 当成 UUID
userRoutes.get("/me", async (c) => {
  c.header("Cache-Control", "no-store");
  const userId = await getSessionUserId(c);
  if (userId === undefined) return fail(c, "SESSION_UNAVAILABLE");
  if (userId === null) return fail(c, "UNAUTHENTICATED");

  return replyWithProfile(c, userId, "session");
});

userRoutes.get("/:id", async (c) => {
  const result = userIdSchema.safeParse(c.req.param("id")); // 读取并校验路径参数

  if (!result.success) {
    return fail(c, "INVALID_USER_ID");
  }

  return replyWithProfile(c, result.data, "url"); // result.data 是通过校验的 ID
});

async function replyWithProfile(c: Context, userId: string, source: "session" | "url") {
  if (!db) {
    return fail(c, "DATABASE_UNAVAILABLE");
  }

  // 未捕获的查询异常交给入口中的 app.onError 处理
  const [profile] = await db
    .select({
      id: users.id,
      nickname: users.nickname,
      avatarUrl: users.avatarUrl,
      bio: users.bio,
    }) // 只查询公开字段
    .from(users)
    .where(eq(users.id, userId));

  if (!profile) {
    if (source === "session") {
      const ended = await endSession(c); // 账号已经删除，原会话也要失效
      if (!ended) return fail(c, "SESSION_UNAVAILABLE");
      return fail(c, "UNAUTHENTICATED");
    }

    return fail(c, "USER_NOT_FOUND");
  }

  return ok(c, profile); // 默认返回 200
}
```

## 8. 在项目里验证重启

在 [services/api/](../../services/api/) 启动 API，沿用 [Hono 开发命令](https://hono.dev/docs/getting-started/bun)。

```bash
bun run dev
```

1. 复查 [应用](http://127.0.0.1:3000/api/health)、[PostgreSQL](http://127.0.0.1:3000/api/health/db) 和 [Redis](http://127.0.0.1:3000/api/health/redis) 均返回 200。
2. 在自动管理 Cookie 的本地 HTTP 客户端中，按[登录指南第 5 节](04-10-登录与会话.md)登录练习账号。没有已知密码的账号时先[注册](04-09-用户注册.md)。保持主机名为 `127.0.0.1`。
3. 同一客户端请求 `GET /api/users/me`，确认返回 200 且用户 ID 与登录一致。
4. 只停止 API 并再次运行 `bun run dev`，不关闭 Redis，不清除 Cookie，也不重新登录。再次请求 `/api/users/me`，应返回 200 和相同 ID。
5. 发出 `POST /api/auth/logout`，请求体用 JSON `{}`，再查 `/api/users/me` 应返回 401。公开资料接口仍可用。
6. 若健康检查正常但登录返回 503，先检查会话键的 SET 权限与键前缀，再检查是否已应用新的 Compose 配置。若重启后为 401，先检查是否在迁移后重新登录过、客户端是否保存 Cookie、有效期是否已过。

**独立副本验证**　2026-12-23，临时 PostgreSQL 与 Redis 使用独立端口、凭据和数据卷。23 次请求覆盖登录、会话轮换、独立客户端、到期、Redis 认证失败和原接口。GET 前后 TTL 从 3599 秒降到 3596 秒。另行让登录进程完全退出，在新 Bun 进程中用相同 Cookie 得到同一个用户 ID，退出后重放旧 Cookie 得到 401。

**项目验证**　2026-12-23，项目连接现有 PostgreSQL 和 Redis，首个进程登录并退出后，新进程用同一 Cookie 查到相同的用户 ID。再次登录后会话 ID 改变，旧会话返回 401。第三个进程退出登录后，重放旧 Cookie 返回 401，重复退出成功。三个健康接口均为 200。临时账号和会话已清理。
