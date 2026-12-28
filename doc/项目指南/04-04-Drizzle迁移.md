# 04-04 回音里｜用 Drizzle Kit 创建第一张表

[项目目录](README.md) · [上一课，users 表定义](04-03-users用户表.md) · [本地 PostgreSQL](02-01-Docker-Compose与PostgreSQL.md) · [V1 进度](08-V1开发与验收.md)

> **运行当前仓库**　[迁移目录](../../packages/db/drizzle/) 已有 [users](../../packages/db/drizzle/20261222053930_flippant_reaper/migration.sql) 和 [notifications](../../packages/db/drizzle/20261228024833_lucky_frank_castle/migration.sql) 两份迁移。在 `packages/db` 运行 [check](https://orm.drizzle.team/docs/drizzle-kit-check) 可检查历史。空白库先审阅两份 SQL，再按第 5 节应用已有迁移。已有项目库先按第 6 节查记录。第 2 节和第 4 节保留首次安装、首次生成的学习过程，复习时无需重装工具或重建快照。

**本课目标**　让 PostgreSQL 的 `public` 下出现一张有八列的 `users` 表，能在迁移记录里查到这次变更。下列步骤已在项目中完成。

```text
回音里社区/
├── bun.lock                     # 修改，由 Bun 同步工作区依赖
└── packages/
    └── db/
        ├── package.json         # 修改，记录迁移工具开发依赖
        ├── drizzle.config.ts    # 新增，手动配置迁移工具
        └── drizzle/
            └── <时间戳>_<名称>/ # 新增，由 generate 自动命名
                ├── migration.sql # 新增，待审阅的 SQL
                └── snapshot.json # 新增，表结构快照
```

**当前进度**　[第一份迁移 SQL](../../packages/db/drizzle/20261222053930_flippant_reaper/migration.sql) 已在项目库应用，目录和依赖问题均已解决。无需重新安装或迁移，下一课学习[新增与查询用户](04-05-新增与查询用户.md)。

## 1. 先理解生成和执行的区别

![从 users.ts 生成迁移，检查建表 SQL 后再应用到 PostgreSQL](图解/04-04-Drizzle迁移.png)

[Mermaid 源码](图解/源码/04-04-Drizzle迁移.mmd)

- **Drizzle ORM** 由 [数据库包](../../packages/db/src/client.ts) 创建实例，供 Hono 执行查询。
- **Drizzle Kit** 是开发时的命令行工具。`generate` 比较当前表定义和上次快照，把差异写成文件。`migrate` 连接数据库，检查迁移记录并执行尚未应用的 SQL。两步之间可以先看清楚数据库将发生什么变化。

## 2. 安装开发依赖

本课第 2～5 节均在 **`packages/db/`** 目录操作。项目已有 `drizzle-orm` 和 `@types/bun`。最初接入时使用 [Drizzle 官方 Bun SQL 页面](https://orm.drizzle.team/docs/connect-bun-sql) 的 Bun 选项卡中安装工具的命令。

```bash
bun add -D drizzle-kit@rc
```

`-D` 将工具加入 `devDependencies`。`@rc` 指向候选版，版本可能随时间变化。本课迁移已在 Drizzle Kit 和 ORM 同为 `1.0.0-rc.6` 的副本中验证。检查实际版本时一并核对锁文件和安装包。

## 3. 查看 [packages/db/drizzle.config.ts](../../packages/db/drizzle.config.ts)

配置文件与数据库包的 `package.json` 同级。当前项目已配置并核对，无需重新创建，也无需改 Hono 路由或 Docker 端口映射。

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

- [配置说明](https://orm.drizzle.team/docs/drizzle-config-file#schema) 中的 `schema` 指向表定义文件。项目改用 [Schema 入口](../../packages/db/src/schema/index.ts) 后，新增的表要从该文件导出。
- `out` 是生成文件的位置。本项目采用 `./drizzle`。保留迁移 SQL 和快照，后续连同表定义一起纳入版本管理。不要手建空的迁移文件。
- Hono 的开发脚本会加载 `infra/.env`。单独执行 Kit 时不会运行该脚本。[bunx](https://bun.com/docs/pm/bunx) 默认尊重工具的启动声明。这一版 Kit 使用 Node，本机 Node 24.8.0 可直接调用 [loadEnvFile](https://nodejs.org/docs/latest-v24.x/api/process.html#processloadenvfilepath) 读取现有文件，无需复制密码或额外安装 dotenv。
- 生成迁移本身无需连接数据库。本例共用一份配置，文件加载时就检查密码，所以两条命令都需要能读取环境变量。`dbCredentials` 用于执行迁移，端口为 Mac 上的 5434。当前配置只适用于这套本机练习环境。

## 4. 生成迁移，打开 SQL 检查

执行 [Drizzle Kit 的生成命令](https://orm.drizzle.team/docs/kit-overview)。

```bash
bunx drizzle-kit generate
```

[generate](https://orm.drizzle.team/docs/drizzle-kit-generate) 运行成功后，查看终端打印的文件路径。目录名包含时间戳和生成的名称，每次可能不同。首次生成应看到两个文件。

| 文件            | 作用                               |
| --------------- | ---------------------------------- |
| `migration.sql` | 这次要执行的 SQL，先打开审阅       |
| `snapshot.json` | 本次完整结构快照，供下次生成时比较 |

下面是用本项目的 `users.ts` 在独立副本生成的 SQL，仅供核对，**不要再粘贴到 psql 执行**。

```sql
CREATE TABLE "users" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "username" varchar(32) NOT NULL UNIQUE,
  "password_hash" text NOT NULL,
  "nickname" varchar(32) NOT NULL,
  "avatar_url" text,
  "bio" varchar(200),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
```

核对目标为 `users`，总共八列，`id` 是主键，`username` 具有唯一约束，`avatar_url`、`bio` 可为空。首次只期望建这一张表。若看见意外的删表、删列或其他表变更，先检查表定义和已有快照，再决定是否执行。

## 5. 应用迁移

如果终端还显示 `huiyinli=#`，先单独输入 `\q` 退出 psql。在 `infra/` 的终端执行 `cd ../packages/db` 进入数据库包目录。

本次 [ISSUE-023](10-开发问题记录.md) 中，Kit 是 `1.0.0-rc.6`，实际 ORM 却为 `1.0.0-rc.5-ab785fc`。复查时该版本缺少所需的 PostgreSQL 驱动依赖。用 [Bun 的指定版本与精确锁定选项](https://bun.com/docs/pm/cli/add#exact) 将 ORM 固定到已验证的版本。已固定版本的项目可跳过此命令。

```bash
bun add drizzle-orm@1.0.0-rc.6 --exact
```

这会更新所在工作区的依赖声明和仓库根目录的锁文件。表结构没有变化，复用已生成的 `migration.sql` 和 `snapshot.json`，无需再次生成或手动运行 SQL。

确认目标是本机 `127.0.0.1:5434` 的 `huiyinli` 数据库、SQL 符合预期后，继续在 **`packages/db/`** 运行 [migrate](https://orm.drizzle.team/docs/drizzle-kit-migrate)。

```bash
bunx drizzle-kit migrate
```

**这一步会写入数据库。** 工具按顺序应用待执行的迁移并记入 `drizzle.__drizzle_migrations`。使用本课版本时，终端可能显示 `drizzle-orm/postgres` 驱动。Kit 在自己的进程连接数据库，Hono 通过 `@huiyinli/db` 复用自己的实例。

## 6. 用 Docker 内的 psql 验收

切到仓库下的 **`infra/`** 目录，沿用[容器内查库的方式](02-01-Docker-Compose与PostgreSQL.md)。

```bash
docker compose exec postgres psql -U huiyinli -d huiyinli
```

进入 `huiyinli=#` 后，逐行执行。前两条是 [psql 元命令](https://www.postgresql.org/docs/17/app-psql.html)，末尾不加分号。

```sql
\dt public.users
\d public.users
SELECT count(*) AS applied FROM drizzle.__drizzle_migrations;
```

- [x] `\dt public.users` 显示 `public.users`。
- [x] `\d public.users` 显示八列，主键为 `id`，`username` 有唯一约束。
- [x] 最初只有用户表的一份迁移时，`applied` 为 1。当前仓库在空白库执行完两份迁移后应为 2，表中仍可以没有数据。详见[当前验收结果](04-25-Schema子路径导出.md#4-如何确认没有改变表结构)。

输入 `\q` 退出。原健康接口只查询常量 1，无法证明 `users` 已建好。迁移验收通过后，再开始插入和查询第一位练习用户。

## 7. 如果遇到问题

| 现象                                              | 先检查什么                                                                                      |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `No schema files found`                           | 检查当前工作目录和 `schema` 的拼写，确认文件存在且有导出的表定义                                |
| `No schema changes, nothing to migrate`           | 查看 `drizzle/` 是否已有快照。未修改表定义时再次生成不会创建新文件。数据库是否已应用要看第 6 节 |
| `Did not find any relation named "public.users".` | 核对数据库名与 schema。已生成文件但库中没有表和迁移记录时，检查第 5 节是否执行成功              |
| `No Postgres driver was found`                    | 核对实际安装版本，参考 [ISSUE-023](10-开发问题记录.md)。保留已生成的 SQL 和数据卷               |
| 读不到密码                                        | 确认从 `packages/db/` 运行，检查 `infra/.env` 的变量名和是否非空，避免分享密码                  |
| `relation "users" already exists`                 | 先核对数据库、已有表和迁移记录。保留现场，不要直接删表、迁移目录或数据卷                        |

**2026-12-22 · 已完成**　项目已将 Drizzle ORM 固定为 `1.0.0-rc.6`。在 Docker 内核实 `public.users` 的八列和两项约束，迁移记录只有一条，名称与 `20261222053930_flippant_reaper` 一致。验收时用户表为空。[ISSUE-023](10-开发问题记录.md) 已关闭。
