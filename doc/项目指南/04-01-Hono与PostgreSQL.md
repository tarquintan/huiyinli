# 04-01 回音里｜Hono 连接 Docker 中的 PostgreSQL

[项目目录](README.md) · [上一课，容器内查库](02-01-Docker-Compose与PostgreSQL.md) · [业务接口](04-业务接口与Redis.md) · [V1 进度](08-V1开发与验收.md)

**历史步骤。** 下面保留首次接入 Bun.SQL 时的文件和代码。开发脚本已在 06-06 改用 `--watch`，见[API 开发重载与长连接](06-06-RabbitMQ与Redis及SSE联动.md#23-保存源码后旧标签页还能收到消息吗)。当前项目已删除 API 的 `lib/db.ts`，数据库的获取与注入见 [04-26 Runtime 与数据库注入](04-26-Runtime与数据库注入.md)。

```text
services/api/
├── package.json         # 修改，开发时从 infra/.env 读取密码
└── src/
    ├── lib/
    │   └── db.ts        # 新增，复用 Bun.SQL 客户端并检查数据库
    └── index.ts         # 修改，注册 GET /api/health/db
```

**目标**　在浏览器访问 `GET /api/health/db`，让本机 Hono 请求 Docker 中的 PostgreSQL 执行一次 `SELECT 1 AS ok`。只有实际拿到数字 1 才返回 HTTP 200。原有 `/api/health` 继续服务于 Shell。

**进度**　已完成。2026-12-23 改密后复查，运行中的 API 访问数据库恢复为 200，三个健康接口均为 200。[ISSUE-028](10-开发问题记录.md) 已关闭。

## 1. 为什么连 5434

上次用 `docker compose exec` 让客户端和数据库在同一容器里通过 Unix 套接字通信。这次客户端换成了 Mac 上的 [Bun.SQL](https://bun.com/docs/runtime/sql)。浏览器把 HTTP 请求发到 Hono 的 3000 端口，Bun 把 SQL 发到 `127.0.0.1:5434`，Docker 再把连接转给容器内的 5432。这里的 5434 来自 [Compose 端口映射](https://docs.docker.com/compose/how-tos/networking/)。只有当后端也加入同一个 Compose 网络时，才直接用 `postgres:5432`。

![本课目标，普通健康检查直接返回，数据库检查根据是否读到密码和查询结果返回 200 或 503](图解/04-01-Hono与PostgreSQL.png)

[时序图源码](图解/源码/04-01-Hono与PostgreSQL.mmd)

## 2. 让开发脚本读到密码

打开 [services/api/package.json](../../services/api/package.json)。只替换现有的 `scripts.dev` 一项，保留其余字段。以下是项目脚本片段，合并到已有文件中。

```json
{
  "scripts": {
    "dev": "bun --env-file=../../infra/.env run --hot src/index.ts"
  }
}
```

- `--env-file=../../infra/.env` 让 Bun 从 `services/api/` 出发，向上两级找到现有的 `infra/.env`。Compose 读到的变量不会自动传给另一个 Mac 进程。这里显式加载这份文件，省去再复制一份密码。参见 [Bun 环境变量](https://bun.com/docs/runtime/environment-variables)。
- `run --hot src/index.ts` 保留原入口和[热重载](https://bun.com/docs/runtime/watch-mode)。开发脚本和环境变量改动后，停止原来的 API 进程再启动，确保加载新值。
- 本机 `infra/.env` 目前只有 `POSTGRES_PASSWORD`。密码只保留在这个已被 Git 忽略的文件里。不要写进源码、前端或截图。此处复用上节课的本地练习账号。后续增加更多服务时，为每个服务单独提供所需配置。

## 3. 手动新建 services/api/src/lib/db.ts

创建 `lib/` 和 `db.ts`，写入以下完整内容。项目已经有 Bun 类型声明，直接使用全局 [Bun.SQL](https://bun.com/reference/bun/SQL)，无需安装驱动或创建业务表。主机、端口、库名和用户名对应这台 Mac 的练习环境。

```ts
const password = process.env.POSTGRES_PASSWORD; // 来自开发脚本加载的 infra/.env

// 在模块里创建一次客户端，让多个请求复用连接池
const db = password
  ? new Bun.SQL({
      adapter: "postgres", // 使用 PostgreSQL 驱动
      hostname: "127.0.0.1", // Hono 运行在 Mac 上
      port: 5434, // Docker 发布到 Mac 的端口
      database: "huiyinli", // 对应 POSTGRES_DB
      username: "huiyinli", // 对应 POSTGRES_USER
      password, // 单独传入密码，无需拼接连接字符串
      connectionTimeout: 3, // 建立连接最多等 3 秒
    })
  : null; // 缺少密码时保留原来的健康检查

export async function checkDatabase(): Promise<boolean> {
  if (!db) {
    console.error("未读取到 POSTGRES_PASSWORD，请检查开发脚本和 infra/.env");
    return false;
  }

  try {
    const [row] = await db<{ ok: number }[]>`SELECT 1 AS ok`; // 取第一行，列名为 ok

    return row?.ok === 1; // 检查数据库实际返回的值
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";

    console.error("数据库检查失败", code); // 仅在后端记录错误码

    return false;
  }
}
```

重点看 `await db` 这一行。`db` 是数据库客户端的变量名，反引号中的内容是它要执行的 SQL。[PostgreSQL 的 AS](https://www.postgresql.org/docs/17/queries-select-lists.html) 把结果列命名为 `ok`，返回的一行可以看作 `{ ok: 1 }`。`<{ ok: number }[]>` 告诉 TypeScript 每一行的形状，`[row]` 取出第一行，`row?.ok === 1` 才真正校验结果。

`new Bun.SQL(...)` 准备好客户端。第一次执行查询时才建立连接，以后可以从连接池复用连接。每次访问数据库检查路由都会执行 SQL。这里的 3 秒只限制新建连接的等待时间。不要在每次请求结束时关闭整个连接池。

## 4. 修改 services/api/src/index.ts

保留 [现有入口](../../services/api/src/index.ts) 的 `/`、`/api/health` 和默认导出。只加两处。

在现有 `import { Hono } from "hono";` 后面添加导入。

```ts
import { checkDatabase } from "./lib/db"; // 引入数据库检查函数
```

在 `export default app;` 上方添加路由。

```ts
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
```

[Hono 的 c.json()](https://hono.dev/docs/api/context#json) 负责返回 JSON 和 HTTP 状态码。浏览器只拿到检查结果。原接口继续返回名字、状态和时间戳，Shell 原有的请求逻辑可以保持不变。

## 5. 重新启动 API，验证两个地址

如果上节课后暂停了数据库，先在 `infra/` 目录执行 [docker compose up --wait](https://docs.docker.com/reference/cli/docker/compose/up/)。容器已经健康时跳过。

回到 **`services/api/`** 目录。如果原来的 API 还在运行，先按 `Ctrl+C` 结束那个进程，再执行 [Hono 的 Bun 启动命令](https://hono.dev/docs/getting-started/bun)。

```bash
bun run dev
```

在浏览器依次打开两项，用开发者工具的网络面板确认状态码。

| 地址                                              | 成功时看到什么                                  | 验证了什么                        |
| ------------------------------------------------- | ----------------------------------------------- | --------------------------------- |
| [原接口](http://127.0.0.1:3000/api/health)        | HTTP 200，仍有 `name`、`status` 和 `timestamp`  | Hono 能响应，原页面仍有需要的数据 |
| [数据库接口](http://127.0.0.1:3000/api/health/db) | HTTP 200，`{"success":true,"status":"healthy"}` | 已经执行 SQL 并拿到 1             |

**如何判断问题出在哪一步？**

- 两个地址都无法打开，先检查 API 终端是否正常启动、访问的端口是否为 3000。
- 旧接口返回 200，新接口返回 404，检查路径和运行中的入口是否已注册新路由。
- 新接口返回 503 和 `{"success":false,"status":"unavailable"}`，说明 Hono 已经接到请求。按终端提示检查开发脚本、密码是否为空，再到 `infra/` 执行 [docker compose ps](https://docs.docker.com/reference/cli/docker/compose/ps/) 核对 `healthy` 和 `127.0.0.1:5434->5432/tcp`。数据库首次初始化后，单改 `.env` 不会同步重置库内密码。保留原数据卷。
- 如果单独使用 Hono CLI 复查，CLI 不会执行 `scripts.dev`。需要给应用选择 Bun 运行时并单独提供环境变量，详见 [ISSUE-021](10-开发问题记录.md)。本课用浏览器验收即可。

### 容器健康但数据库接口返回 503

容器内的存活检查和本机 Hono 通过映射端口进行的密码认证是两项检查。当时的 `db.ts` 只读取外层错误的 `code`，Drizzle 包装错误时可能显示 `UNKNOWN`。本次底层 `error.cause.errno` 是 [28P01，密码无效](https://www.postgresql.org/docs/17/errcodes-appendix.html)。排查时只看错误码，不打印连接参数或完整错误对象。

[PostgreSQL 官方镜像](https://hub.docker.com/_/postgres)在初始化空数据目录时使用数据库密码变量。要给已有角色换密码，需同步修改数据库和 API 的连接配置。无需删除数据卷或重建容器。

1. 在 [infra/](../../infra/) 执行 `docker compose exec postgres psql -U huiyinli -d huiyinli`。
2. 看到 `huiyinli=#` 后输入 [`\password huiyinli`](https://www.postgresql.org/docs/17/app-psql.html)，按提示输入两次新密码。输入会隐藏，不要将密码直接写在命令中。完成后输入 `\q` 退出。
3. 在 [infra 目录](../../infra/)的 `.env` 中 核对 `POSTGRES_PASSWORD` 与刚才输入的密码一致。建议给数据库单独生成一个密码，保持 Redis 配置不变。其他使用同一数据库角色的客户端也需更新。
4. 在 [services/api/](../../services/api/) 停掉旧进程后执行 `bun run dev`，重新检查应用、数据库和 Redis 三个健康接口是否均为 200。

## 6. 验收记录

- 2026-12-22，原项目的 `/api/health` 通过 Hono CLI 返回 200，新增路径在动手前返回 404。Docker 项目容器健康。
- 2026-12-22，临时目录用占位值验证了开发脚本读取相对路径。示例副本通过 Hono CLI 在 Bun 下连接本项目数据库并返回 200。缺少密码和模拟端口不可达时新接口均返回 503，原接口均返回 200。示例通过类型、lint 和格式检查。以上只验证示例。
- [x] 2026-12-22，原项目将数据库客户端命名为 `db`。改名前后在本机 3000 端口实测两个接口均返回 200，`GET /api/health` 的名称、状态和时间戳字段保持不变。
- [x] 2026-12-22，原项目的 `GET /api/health/db` 返回 `{"success":true,"status":"healthy"}`。另用 Hono CLI 在独立进程中模拟缺少密码，数据库接口返回 503，原接口保持 200。
