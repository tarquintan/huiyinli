# 04-02 回音里｜用 Drizzle ORM 复用 Bun.SQL

[项目目录](README.md) · [上一课，Hono 连接 PostgreSQL](04-01-Hono与PostgreSQL.md) · [业务接口](04-业务接口与Redis.md) · [V1 进度](08-V1开发与验收.md)

**本课进度**　依赖已安装。继续练习时直接从第 3 节开始，只需手动修改 `services/api/src/lib/db.ts`。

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

**目标**　保持接口、SQL 和返回值不变，把 `SELECT 1 AS ok` 交给 Drizzle 执行。这样能单独验证 ORM 是否接入成功。建表和迁移留到下一课。

## 1. 谁负责连接，谁负责查询

![当前直接使用 db，下一步通过 orm 使用同一个 db 客户端](图解/04-02-Drizzle与BunSQL.png)

[Mermaid 源码](图解/源码/04-02-Drizzle与BunSQL.mmd)

图中两条路径代表改动前后，每次检查只执行一条查询。现有的 `db` 是 Bun.SQL 客户端，负责管理连接池。新增的 `orm` 是 Drizzle 实例，通过 `client: db` 复用这个客户端。以后可以用 TypeScript 定义表结构，让 Drizzle 根据字段推导查询结果类型。

## 2. 在 services/api/ 目录安装

首次安装时执行 [Drizzle 官方 Bun SQL 教程](https://orm.drizzle.team/docs/get-started/bun-sql-new) 中的第一条 Bun 命令。已安装的项目跳过本节。

```bash
bun add drizzle-orm@rc
```

`@rc` 指向候选发布版，具体版本可能变化。本课按官网的 Bun SQL 示例选用这个标签，复查时使用了 `1.0.0-rc.6`。先核对 `services/api/package.json` 的 `dependencies` 已出现 `drizzle-orm`，仓库根目录的 `bun.lock` 由 Bun 更新。项目已有 `@types/bun`，这一课不涉及 Drizzle Kit 命令、迁移文件和新环境变量。

## 3. 修改 services/api/src/lib/db.ts

打开 [db.ts](../../services/api/src/lib/db.ts)，按下面的完整文件更新。保留上节课的环境变量、端口、连接池配置和原有注释。

```ts
import { drizzle } from "drizzle-orm/bun-sql"; // 让 Drizzle 使用 Bun 原生驱动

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

const orm = db ? drizzle({ client: db }) : null; // 复用现有连接池

export async function checkDatabase(): Promise<boolean> {
  if (!orm) {
    console.error("未读取到 POSTGRES_PASSWORD，请检查开发脚本和 infra/.env");
    return false;
  }

  try {
    const [row] = await orm.execute<{ ok: number }>("SELECT 1 AS ok"); // 取第一行，列名为 ok

    return row?.ok === 1; // 检查数据库实际返回的值
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";

    console.error("数据库检查失败", code); // 仅在后端记录错误码

    return false;
  }
}
```

- [drizzle({ client })](https://orm.drizzle.team/docs/connect-bun-sql) 接收已有客户端。这里传入的变量名为 `db`，所以写成 `{ client: db }`。缺少密码时 `db` 和 `orm` 都为空，仍由原分支返回 `false`。
- 上一课的泛型 `{ ok: number }[]` 描述所有行。这次 `execute<{ ok: number }>` 的泛型描述单行，Bun SQL 驱动仍然返回多行，继续用 `[row]` 取出第一行。
- 本课只使用固定查询。后续有用户输入时用 [Drizzle 参数化查询](https://orm.drizzle.team/docs/sql)，不要把输入直接拼进 SQL 字符串。

## 4. 验收

保存后在 `services/api/` 使用 [Hono 官方 Bun 开发命令](https://hono.dev/docs/getting-started/bun)。如果本来的 API 仍在运行，先用 `Ctrl+C` 停止旧进程。

```bash
bun run dev
```

- [ ] [原健康接口](http://127.0.0.1:3000/api/health) 仍返回 200，名称、状态和时间戳都在。
- [ ] [数据库检查](http://127.0.0.1:3000/api/health/db) 返回 200 和 `{"success":true,"status":"healthy"}`。
- [ ] 检查 `db.ts` 只有一处 `new Bun.SQL(...)`，查询已使用 `orm.execute(...)`。如果想确认请求确实经过 Drizzle，可在此行设断点，再刷新数据库接口。

**2026-12-22 · 进行中**　已核对原项目的 `services/api/package.json`、`bun.lock` 和本机安装包，Drizzle ORM 版本为 `1.0.0-rc.6`。原项目仍直接使用 Bun.SQL，待更新 `db.ts` 后验收。临时副本已用同版本验证示例，连续查询两次均返回 200，缺少密码时数据库接口返回 503，原接口保持 200。

完成后再定义 `users` 表的 Schema，学习如何用 Drizzle Kit 生成迁移、审阅 SQL 和应用迁移。
