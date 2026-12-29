# 04-18 回音里｜从 API 导入数据库工厂

[项目目录](README.md) · [拆包总览](04-17-数据库访问与连接池管理.md) · [V1 进度](08-V1开发与验收.md) · [问题记录](10-开发问题记录.md)

**2026-12-28 · 已完成。** 本课记录首次验证时的结果。在 `services/api` 按包名导入 `@huiyinli/db`，`typeof createDatabase` 返回 `function`，实际解析到 [packages/db/src/index.ts](../../packages/db/src/index.ts)。本步只验证导入，保留原有 Hono 数据库连接方式。

> [04-24](04-24-数据库包的公共入口.md) 将工厂收回包内。[04-26](04-26-Runtime与数据库注入.md) 再将取库操作统一为 `getDatabase()`，复习时无需重新导出 `createDatabase`。

## 1. 这一步需要改哪里

```text
回音里社区/
├── packages/
│   └── db/
│       └── src/
│           └── index.ts    # 修改，公开已有的 createDatabase
└── bun.lock                # 修改，由 Bun 同步 API 的工作区依赖
```

[包清单](../../packages/db/package.json) 中的 `exports["."]` 指定了包名对应的入口文件。它能让 Bun 找到 `src/index.ts`。入口导出工厂，导入本身不会打开连接。

### 第一步　从公共入口导出工厂

[packages/db/src/index.ts](../../packages/db/src/index.ts) 是统一入口。在 [04-19](04-19-数据库包首次查询.md) 的单文件阶段，它直接定义工厂。[04-21](04-21-数据库包拆分.md) 将实现移至 [client.ts](../../packages/db/src/client.ts) 后，原有导入路径仍可使用。

### 第二步　同步 API 依赖

[services/api/package.json](../../services/api/package.json) 已声明 `"@huiyinli/db": "workspace:*"`。同步前，[bun.lock](../../bun.lock) 中已经登记新包，但 `services/api` 的依赖列表缺少该项。本次已在**项目根目录**按 [Bun 安装文档](https://bun.com/docs/pm/cli/install) 执行以下命令。

```bash
bun install
```

Bun 自动更新锁文件与工作区链接。保留现有依赖声明，无需手改锁文件。见 [Bun Workspaces](https://bun.com/docs/pm/workspaces)。

### 第三步　对照当时和现在的导出

当前版本在 [services/api](../../services/api/) 中直接检查[根入口](../../packages/db/src/index.ts)和 [Schema 入口](../../packages/db/src/schema/index.ts)即可。根入口提供 `getDatabase()`、`checkDatabase()`、`closeDatabase()` 和 `DatabaseNotConfiguredError`，Schema 入口的运行时导出为 `users` 与 `notifications`。类型只在编译时使用。

下面的 [Bun 导入命令](https://bun.com/docs/runtime)和结果表记录首次接入工厂时的情况。在当前版本执行会得到 `undefined`，因为工厂已改为内部函数，属于预期结果。

```bash
bun --print 'typeof (await import("@huiyinli/db")).createDatabase'
```

| 输出                   | 说明                                                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------------------------------- |
| `function`             | 04-18 当时的入口公开工厂，导入验证通过                                                                         |
| `undefined`            | 04-24 之后的正常结果。检查包名时请看上面的现行导出。                                                           |
| `ERR_MODULE_NOT_FOUND` | 先核对目录、包名、依赖链接和入口路径，见 [ISSUE-037](10-开发问题记录.md#issue-037api-无法按包名导入数据库工厂) |

首次只读查询的过程见 [04-19](04-19-数据库包首次查询.md)。当前调用关系见 [04-26 Runtime 与数据库注入](04-26-Runtime与数据库注入.md)。

## 2. 从导入到查询（04-18 历史版本）

- **导入。** Bun 根据包清单找到 [index.ts](../../packages/db/src/index.ts)。此时即使没有密码，也能读取函数。
- **调用。** `createDatabase()` 在调用时读取 `POSTGRES_PASSWORD`。缺少密码时立即报错，配置齐全时创建一个 Postgres.js 客户端并把它交给 Drizzle。
- **查询。** 拿到 `db` 后，首次查询时才建立实际连接。需要连续查询时，复用同一个 `db`。每次重新调用工厂都会新建客户端。
- **结束。** 一次性检查在 `finally` 中等待 `db.$client.end()`。常驻服务应在退出时关闭连接池。

![导入、调用、首次查询与关闭连接的顺序](图解/04-18-数据库工厂与取库.png)

[时序图源码](图解/源码/04-18-数据库工厂与取库.mmd) · [工作区链接问题记录](10-开发问题记录.md#issue-037api-无法按包名导入数据库工厂)
