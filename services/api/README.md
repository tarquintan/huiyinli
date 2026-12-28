# 回音里社区 · Hono API

先按[本机环境说明](../../doc/项目指南/README.md#运行当前仓库)准备 `infra/.env`，在仓库根目录同步工作区依赖。

```sh
bun install
```

在本目录运行 API。

```sh
bun run dev
```

打开[基础健康检查](http://127.0.0.1:3000/api/health)验证 Hono。容器启动后可检查 [PostgreSQL](http://127.0.0.1:3000/api/health/db) 和 [Redis](http://127.0.0.1:3000/api/health/redis)。

[Drizzle Kit 与迁移](../../doc/项目指南/04-25-Schema子路径导出.md)在 [packages/db](../../packages/db/) 管理。[RabbitMQ 发布与消费脚本](../../doc/项目指南/05-07-真实用户与通知入库.md)仍在本目录单独运行。
