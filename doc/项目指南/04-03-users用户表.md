# 04-03 回音里｜设计第一张表 users

[项目目录](README.md) · [上一课，Drizzle 与 Bun.SQL](04-02-Drizzle与BunSQL.md) · [业务接口与缓存](04-业务接口与Redis.md) · [V1 进度](08-V1开发与验收.md)

**本课进度**　已完成。表定义和类型已验证，目录已更正为 `schema`，见 [ISSUE-022](10-开发问题记录.md)。

```text
packages/db/src/
└── schema/
    └── users.ts  # 新增，定义用户表、查询类型和写入类型
```

**本课目标**　用 TypeScript 描述用户表，能判断注册时后端必须提供哪些字段，哪些字段可以省略，哪些字段能公开。保存 `users.ts` 只会定义结构。后续课程才会生成并执行建表迁移。

## 1. 从一次注册理解 Schema

小明用 `xiaoming` 注册，社区昵称叫「小明」。另一个人可以用 `xiaoming_2` 注册，昵称也叫「小明」。登录靠唯一的 `username` 区分账号，动态、点赞和通知用稳定的 `id` 关联用户。昵称以后可以修改。

本课的 [Drizzle Schema](https://orm.drizzle.team/docs/sql-schema-declaration) 用 TypeScript 声明表名、列、约束和默认值。[client.ts](../../packages/db/src/client.ts) 管理连接，[users.ts](../../packages/db/src/schema/users.ts) 只导出表和类型。定义表无需创建连接。

![users 表的八个字段按必填、可选和默认值分组，登录检查和公开资料分别读取所需的列](图解/04-03-users用户表.png)

[Mermaid 源码](图解/源码/04-03-users用户表.mmd)

## 2. 完整文件 packages/db/src/schema/users.ts

[04-25](04-25-Schema子路径导出.md) 已将本表迁入数据库包。当前从 `@huiyinli/db/schema` 导入 `users`。本项目采用 TypeScript 驼峰属性和 PostgreSQL 下划线列名，例如 `avatarUrl` 对应 `avatar_url`。

```ts
import { pgTable, text, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(), // 主键，插入时由 PostgreSQL 生成 UUID

  username: varchar("username", { length: 32 }).notNull().unique(), // 登录名，必填且唯一
  passwordHash: text("password_hash").notNull(), // 只保存服务端算出的密码哈希

  nickname: varchar("nickname", { length: 32 }).notNull(), // 社区昵称，允许重名
  avatarUrl: text("avatar_url"), // 头像地址，可以为空
  bio: varchar("bio", { length: 200 }), // 个人简介，最多 200 个字符，可以为空

  // 注册时默认使用数据库当前时间
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),

  // 注册时同样有默认值，后续修改资料时需要显式更新
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type UserRow = typeof users.$inferSelect; // 查询整行的类型，包含密码哈希
export type NewUser = typeof users.$inferInsert; // 插入一行时可以传入的字段类型
```

本课用 UUID 作为用户主键。用户名和昵称的 32 字符、简介的 200 字符是练习项目的设计选择，后续做表单和注册接口时再共用校验规则。字段定义参见 [Drizzle PostgreSQL 列类型](https://orm.drizzle.team/docs/column-types/pg) 和 [主键与唯一约束](https://orm.drizzle.team/docs/indexes-constraints)。

## 3. 注册时谁填写这些值

| 写入时的来源       | TypeScript 字段                        | 原因                              |
| ------------------ | -------------------------------------- | --------------------------------- |
| 后端必须提供       | `username`、`passwordHash`、`nickname` | 非空且没有默认值                  |
| 可以暂时不填       | `avatarUrl`、`bio`                     | 允许为 `NULL`，以后编辑资料时补充 |
| 省略时由数据库生成 | `id`、`createdAt`、`updatedAt`         | 有默认值，注册时不需要前端指定    |

注册表单提交密码后，由后端按[密码存储建议](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html)计算哈希，再写入 `passwordHash`。声明 `text("password_hash")` 本身不会计算哈希，`NewUser` 也不适合直接用作前端注册表单类型。

**两个容易混淆的地方**

- `.notNull()` 限制 `NULL`。空字符串仍需要在接口层校验。`.unique()` 约束存入数据库的值，用户名的大小写和首尾空格处理留给注册逻辑。
- `.defaultNow()` 在插入时为省略的时间字段提供默认值。以后更新昵称时，要在更新语句中同时写入新的 `updatedAt`，保留原 `createdAt`。

## 4. 检查读写类型

保存文件后，在编辑器里把鼠标悬停到文件末尾的两个类型上，比较 [Drizzle 推导的类型](https://orm.drizzle.team/docs/goodies)。

1. 看 `NewUser`。只有 `username`、`passwordHash`、`nickname` 必填。想一想为什么 `id` 是主键，插入时却可以省略。
2. 看 `UserRow`。查整行时有八个字段，`id` 是字符串，`avatarUrl` 和 `bio` 的值可能为 `null`。时间字段是 `Date`。
3. 对照[用户资料缓存](04-业务接口与Redis.md)。读取公开资料时只查询 `id`、`nickname`、`avatarUrl`、`bio`。用 `id` 拼出 Redis 键，值里存公开资料。不要把包含 `passwordHash` 的整行返回给浏览器或放进公开资料缓存。仅改 TypeScript 类型不会自动删掉运行时对象的字段。

## 5. 验收记录

**2026-12-22 · 已完成**　原项目的 `users.ts` 已通过 API 类型检查、lint 和格式检查。已核对表定义和生成的 SQL，确认八列、主键、登录名唯一约束和默认值。

- [x] 原项目已创建并导出 `users`、`UserRow`、`NewUser`，文件无类型错误。
- [x] 通过类型断言核对了三项必填字段和两项可空字段。
- [x] 已将 `shema` 更名为 `schema`，Kit 已找到原文件并生成迁移。

当前的 `GET /api/health/db` 只执行 `SELECT 1 AS ok`，它不会读取 `users`。接下来按[第一份 Drizzle Kit 迁移](04-04-Drizzle迁移.md)生成并审阅 SQL，再将表结构应用到 Docker 内的 PostgreSQL。
