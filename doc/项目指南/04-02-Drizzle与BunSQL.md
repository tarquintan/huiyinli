# 04-02 回音里｜用 Drizzle ORM 复用 Bun.SQL

[项目目录](README.md) · [上一课，Hono 连接 PostgreSQL](04-01-Hono与PostgreSQL.md) · [业务接口](04-业务接口与Redis.md) · [V1 进度](08-V1开发与验收.md)

**本课进度**　2026-12-22，已完成。项目使用 Drizzle ORM 1.0.0-rc.6，两个健康检查接口均已验收。下一课学习 [users 用户表设计](04-03-users用户表.md)。

```text
回音里社区/
├── bun.lock                   # 修改，Bun 自动更新锁文件
└── services/
    └── api/
        ├── package.json       # 修改，Bun 自动记录依赖
        └── src/
            └── lib/
                └── db.ts      # 修改，用 Drizzle 调用原来的数据库客户端
```

**目标**　保持接口、SQL 和返回值不变，把 `SELECT 1 AS ok` 交给 Drizzle 执行。这样能单独验证 ORM 是否接入成功。后续再定义表结构和执行迁移。

## 1. 谁负责连接，谁负责查询

![数据库健康检查通过 Drizzle 实例 db 调用 Bun.SQL 客户端 sql，复用连接池](图解/04-02-Drizzle与BunSQL.png)

[Mermaid 源码](图解/源码/04-02-Drizzle与BunSQL.mmd)

上一课直接使用 Bun.SQL，当时把客户端命名为 `db`。接入 Drizzle 后，项目把底层客户端命名为 `sql`，把应用实际调用的 Drizzle 实例命名为 `db`。两者共享一个连接池，每次健康检查只执行一条查询。

## 2. 在 services/api/ 目录安装

首次安装时执行 [Drizzle 官方 Bun SQL 教程](https://orm.drizzle.team/docs/get-started/bun-sql-new) 中的第一条 Bun 命令。已安装的项目跳过本节。

```bash
bun add drizzle-orm@rc
```

`@rc` 指向候选发布版，具体版本可能变化。本课按官网的 Bun SQL 示例选用这个标签，复查时使用了 `1.0.0-rc.6`。先核对 `services/api/package.json` 的 `dependencies` 已出现 `drizzle-orm`，仓库根目录的 `bun.lock` 由 Bun 更新。项目已有 `@types/bun`，这一课不涉及 Drizzle Kit 命令、迁移文件和新环境变量。

## 3. 修改 services/api/src/lib/db.ts

下面是当时 `db.ts` 的完整代码，保留了上一课的环境变量、端口和配置注释。当前连接由 [client.ts](../../packages/db/src/client.ts) 创建，见 [04-26 Runtime 与数据库注入](04-26-Runtime与数据库注入.md)，无需恢复此文件。

```ts
import { drizzle } from "drizzle-orm/bun-sql"; // 让 Drizzle 使用 Bun 原生驱动

const password = process.env.POSTGRES_PASSWORD; // 来自开发脚本加载的 infra/.env

// 在模块里创建一次客户端，让多个请求复用连接池
const sql = password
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

// 创建 Drizzle ORM 实例，复用现有的数据库连接池
const db = sql ? drizzle({ client: sql }) : null;

export async function checkDatabase(): Promise<boolean> {
  if (!db) {
    console.error("未读取到 POSTGRES_PASSWORD，请检查开发脚本和 infra/.env");
    return false;
  }

  try {
    const [row] = await db.execute<{ ok: number }>("SELECT 1 AS ok"); // 通过 Drizzle 执行 SQL，取第一行

    return row?.ok === 1; // 检查数据库实际返回的值
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";

    console.error("数据库检查失败", code); // 仅在后端记录错误码

    return false;
  }
}
```

- [drizzle({ client })](https://orm.drizzle.team/docs/connect-bun-sql) 接收已有客户端。这里传入的变量名为 `sql`，所以写成 `{ client: sql }`。缺少密码时 `sql` 和 `db` 都为空，检查函数返回 `false`。
- 上一课的泛型 `{ ok: number }[]` 描述所有行。这次 `execute<{ ok: number }>` 的泛型描述单行，Bun SQL 驱动仍然返回多行，继续用 `[row]` 取出第一行。
- 本课只使用固定查询。后续有用户输入时用 [Drizzle 参数化查询](https://orm.drizzle.team/docs/sql)，不要把输入直接拼进 SQL 字符串。

## 4. 验收

保存后在 `services/api/` 使用 [Hono 官方 Bun 开发命令](https://hono.dev/docs/getting-started/bun)。如果本来的 API 仍在运行，先用 `Ctrl+C` 停止旧进程。

```bash
bun run dev
```

- [x] [原健康接口](http://127.0.0.1:3000/api/health) 仍返回 200，名称、状态和时间戳都在。
- [x] [数据库检查](http://127.0.0.1:3000/api/health/db) 返回 200 和 `{"success":true,"status":"healthy"}`。
- [x] `db.ts` 只有一处 `new Bun.SQL(...)`，查询已使用 `db.execute(...)`。

**2026-12-22 · 已完成**　原项目本机 3000 端口与 Hono CLI 复查均通过。CLI 在独立进程中模拟缺少密码时，数据库接口返回 503，原接口保持 200。API 类型检查、lint 和格式检查通过。

下一步先定义 [users 表的 Schema](04-03-users用户表.md)，随后学习如何用 Drizzle Kit 生成迁移、审阅 SQL 和应用迁移。
