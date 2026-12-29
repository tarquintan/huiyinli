# 04-25 回音里｜把两张表移到数据库包

[项目目录](README.md) · [上一课，数据库包的公共入口](04-24-数据库包的公共入口.md) · [数据与接口](04-业务接口与Redis.md) · [V1 进度](08-V1开发与验收.md)

**2026-12-28 · 已完成。** 表定义、外键和注释原样移到 `packages/db/src/schema/`。业务代码通过 `@huiyinli/db/schema` 导入表和类型。Drizzle Kit、配置、两份迁移和快照也已迁入 `packages/db`。数据库没有发生结构变更。

以下保留本课迁移时的目录。后续[通知模块分层](05-07-真实用户与通知入库.md#41-通知模块如何保存一条通知)将通知写入逻辑移到 [insert-notification.ts](../../services/api/src/modules/notifications/adapters/persistence/insert-notification.ts)。

```text
回音里社区/
├── bun.lock                               # 修改，Bun 同步开发依赖归属
├── packages/
│   └── db/
│       ├── package.json                   # 修改，声明 ./schema 和 Kit 开发依赖
│       ├── tsconfig.json                  # 修改，检查迁移配置
│       ├── drizzle.config.ts              # 新增，从 API 迁入，改用包内路径
│       ├── drizzle/                       # 新增，原样迁入两份 SQL 和快照
│       └── src/
│           └── schema/
│               ├── index.ts               # 新增，统一导出表与读写类型
│               ├── users.ts               # 新增，从 API 原样迁入
│               └── notifications.ts       # 新增，从 API 原样迁入
└── services/
    └── api/
        ├── package.json                   # 修改，移出 Kit 开发依赖
        ├── drizzle.config.ts              # 删除，已迁至数据库包
        ├── drizzle/                       # 删除，原有迁移已原样迁出
        └── src/
            ├── db/
            │   └── schema/
            │       ├── users.ts           # 删除，已迁入数据库包
            │       └── notifications.ts   # 删除，已迁入数据库包
            ├── lib/
            │   └── notifications/
            │       └── save-notification.ts # 修改，导入通知表
            ├── routes/
            │   ├── auth.ts                # 修改，导入用户表
            │   └── users.ts               # 修改，导入用户表
            └── scripts/
                ├── helpers/
                │   └── get-demo-user-ids.ts # 修改，导入用户表
                ├── create-demo-user.ts    # 修改，导入用户表和 NewUser
                └── update-delete-demo-user.ts # 修改，导入用户表
```

## 1. 读懂两个入口

![API 使用数据库包的根入口和 Schema 子路径，Drizzle Kit 读取同一个表定义入口](图解/04-25-Schema子路径导出.png)

[架构图源码](图解/源码/04-25-Schema子路径导出.mmd) · 图中保留迁移当时的根入口导出。实线表示导入或读取文件的方向，虚线表示通知表引用用户表的主键。[04-26 Runtime 与数据库注入](04-26-Runtime与数据库注入.md) 更新了根入口的取库方式，Schema 子路径保持不变。

| 业务需要什么             | 从哪里导入            | 入口文件                                                     |
| ------------------------ | --------------------- | ------------------------------------------------------------ |
| 取库、健康检查与连接释放 | `@huiyinli/db`        | [src/index.ts](../../packages/db/src/index.ts)               |
| 表对象和读写类型         | `@huiyinli/db/schema` | [src/schema/index.ts](../../packages/db/src/schema/index.ts) |

[创建练习用户](../../services/api/src/scripts/create-demo-user.ts)从 Schema 子路径导入用户表，由 [runtime.ts](../../services/api/src/runtime.ts) 提供数据库实例。只使用类型时写 `import type { UserRow } from "@huiyinli/db/schema"`，运行时无需加载它。单独导入表对象也不会加载 [client.ts](../../packages/db/src/client.ts)。

## 2. package.json 如何找到文件

在现有 [packages/db/package.json](../../packages/db/package.json) 中保留 `"."`，增加 `"./schema"`。按照 [Node.js 子路径导出规则](https://nodejs.org/api/packages.html#subpath-exports)，映射右侧的文件路径相对数据库包目录解析。API 已声明工作区依赖，无需增设路径别名或安装新包。

```json
{
  "name": "@huiyinli/db",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    ".": "./src/index.ts",
    "./schema": "./src/schema/index.ts"
  },
  "scripts": {
    "typecheck": "tsc"
  },
  "dependencies": {
    "drizzle-orm": "1.0.0-rc.6",
    "postgres": "3.4.9"
  },
  "devDependencies": {
    "@types/bun": "1.5.0",
    "drizzle-kit": "^1.0.0-rc.6",
    "typescript": "7.0.2"
  }
}
```

手写 [src/schema/index.ts](../../packages/db/src/schema/index.ts)，显式导出两个表对象和四个类型。省略此文件会使子路径找不到目标。空文件也无法提供表定义。

```ts
// 只导出表和读写类型，单独导入 Schema 时无需初始化数据库连接
export { users, type UserRow, type NewUser } from "./users";
export { notifications, type NotificationRow, type NewNotification } from "./notifications";
```

[users.ts](../../packages/db/src/schema/users.ts) 和 [notifications.ts](../../packages/db/src/schema/notifications.ts) 仍在同一目录。通知表继续通过 `./users` 引用用户表，两个外键均指向 `users.id`。表文件的完整代码见[用户表](04-03-users用户表.md)和[通知表](05-05-准备用户与通知表.md)。

| 表              | 查询整行          | 新增数据          | 使用位置                                                                                                                                                                                                                                                                                                              |
| --------------- | ----------------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `users`         | `UserRow`         | `NewUser`         | [认证](../../services/api/src/routes/auth.ts)、[用户资料](../../services/api/src/routes/users.ts)、[创建用户](../../services/api/src/scripts/create-demo-user.ts)、[事务练习](../../services/api/src/scripts/update-delete-demo-user.ts)、[查询互动双方](../../services/api/src/scripts/helpers/get-demo-user-ids.ts) |
| `notifications` | `NotificationRow` | `NewNotification` | [保存通知](../../services/api/src/modules/notifications/adapters/persistence/insert-notification.ts)                                                                                                                                                                                                                  |

## 3. 为什么还要改 Drizzle Kit

`exports` 决定业务代码如何按包名导入。[Drizzle Kit 的 schema 配置](https://orm.drizzle.team/docs/drizzle-config-file#schema) 指向磁盘上的表定义。[packages/db/drizzle.config.ts](../../packages/db/drizzle.config.ts) 直接读取同包的 `./src/schema/index.ts`。以后新增表，需要在这个入口补上导出。

```ts
import { loadEnvFile } from "node:process"; // 使用本机 Node 自带的环境变量加载器

import { defineConfig } from "drizzle-kit"; // 为迁移配置提供类型提示

loadEnvFile("../../infra/.env"); // 从 packages/db/ 读取已有的数据库密码

const password = process.env.POSTGRES_PASSWORD;

if (!password) {
  throw new Error("请检查 infra/.env 中的 POSTGRES_PASSWORD"); // 缺少密码时停止执行
}

export default defineConfig({
  dialect: "postgresql", // 按 PostgreSQL 语法生成 SQL
  schema: "./src/schema/index.ts", // 读取这个目录下导出的表定义
  out: "./drizzle", // 存放迁移 SQL 和结构快照

  dbCredentials: {
    host: "127.0.0.1", // Drizzle Kit 运行在 Mac 上
    port: 5434, // Docker 映射到 Mac 的端口
    user: "huiyinli", // 对应 POSTGRES_USER
    password, // 复用现有密码
    database: "huiyinli", // 对应 POSTGRES_DB
  },
});
```

现在从 [packages/db](../../packages/db/) 运行 Drizzle Kit。配置文件随表定义一起迁移，三个相对路径各有用途。

| 配置          | 当前路径                | 作用                                                                                             |
| ------------- | ----------------------- | ------------------------------------------------------------------------------------------------ |
| `loadEnvFile` | `../../infra/.env`      | 新旧目录都距仓库根目录两级，继续复用一份环境文件。                                               |
| `schema`      | `./src/schema/index.ts` | 从 [Schema 入口](../../packages/db/src/schema/index.ts) 读取两张表，无需加载业务连接。           |
| `out`         | `./drizzle`             | 读取[已有两份迁移和快照](../../packages/db/drizzle/)。保留原目录名和内容，以便继续对照已有快照。 |

[API 清单](../../services/api/package.json) 保留业务查询使用的 `drizzle-orm`。迁移工具 `drizzle-kit` 从 API 的开发依赖移到数据库包，仍为 1.0.0-rc.6。[数据库包的 tsconfig.json](../../packages/db/tsconfig.json) 将 `drizzle.config.ts` 纳入类型检查。根目录执行 [bun install](https://bun.com/docs/pm/workspaces) 后，[锁文件](../../bun.lock) 仅变更工作区中的依赖归属。

<details>
<summary>对照两个工作区的配置</summary>

[packages/db/tsconfig.json](../../packages/db/tsconfig.json) 显式包含位于 `src` 目录外的迁移配置。

```json
{
  "extends": "../../tsconfig.json",
  "include": ["src", "drizzle.config.ts"]
}
```

[services/api/package.json](../../services/api/package.json) 仍依赖 `@huiyinli/db`，业务代码还从 `drizzle-orm` 导入 `eq`、`sql` 和 `inArray`。

```json
{
  "name": "api",
  "scripts": {
    "dev": "bun --env-file=../../infra/.env run --hot src/index.ts"
  },
  "dependencies": {
    "@huiyinli/db": "workspace:*",
    "amqplib": "^2.4.4",
    "drizzle-orm": "1.0.0-rc.6",
    "hono": "^5.0.0",
    "zod": "^4.6.7"
  },
  "devDependencies": {
    "@hono/cli": "^1.0.0",
    "@types/bun": "latest"
  }
}
```

</details>

## 4. 如何确认没有改变表结构

本次从 [packages/db](../../packages/db/) 依次运行 [check](https://orm.drizzle.team/docs/drizzle-kit-check) 和 [generate](https://orm.drizzle.team/docs/drizzle-kit-generate)，检查迁移历史并比较当前表定义与上一份快照。

```bash
bunx drizzle-kit check
bunx drizzle-kit generate
```

- 两张表文件逐字节一致。Kit 返回 `No schema changes, nothing to migrate`，两份 SQL 和两份快照均未变化，项目库只读核对到两条已应用记录，未对项目库执行 `migrate` 或 `push`。
- 在临时副本中只替换数据库端口，并使用独立凭据连接空白 PostgreSQL 17 容器。连续两次运行 `bunx drizzle-kit migrate`，首次建成两张表和两条迁移记录，再次执行时仍为两条，两个外键均在。临时副本和容器已删除。
- 在 API 工作区单独导入子路径，导出两个表对象，创建数据库客户端 0 次。TypeScript 验证四个类型分别与表的 `$inferSelect`、`$inferInsert` 一致。
- 用户表 8 列，通知表 10 列。通过容器内的 PostgreSQL 查询确认两个外键及 `UNIQUE (receiver_id, event_id)`。核对约束列时比较所属表和列名，见 [ISSUE-039](10-开发问题记录.md#issue-039联合唯一约束检查误报)。
- 项目库只读回归通过，三次并发健康检查和一次资料查询共用同一客户端。临时容器验证注册、资料缓存、脚本、事务回滚、点赞和评论入库、重投去重通过。临时容器已清理。
- [数据库包](../../packages/db/tsconfig.json) 的常规检查包括 Drizzle Kit 配置，已通过。API 源码、lint 和格式检查通过。若开启第三方声明检查，API 有三条 ORM 诊断，数据库包会复现同三条 ORM 诊断并多一条 Kit 诊断。见 [ISSUE-036](10-开发问题记录.md#issue-036api-完整类型检查遇到-drizzle-声明错误)。

**下一步。** 回到 [05-08 消息重投与消费幂等](05-08-消息重投与消费幂等.md)。隔离容器的验证结果已单独记录，项目队列练习进行中。
