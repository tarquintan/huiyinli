# 回音里社区

从[项目指南](doc/项目指南/README.md)查看启动步骤、课程和架构图。[V1 进度](doc/项目指南/08-V1开发与验收.md)记录已验收的功能和下一步。

首次使用在仓库根目录同步 [Bun 工作区](https://bun.com/docs/pm/workspaces)。

```bash
bun install
```

按[本机环境配置](doc/项目指南/README.md#运行当前仓库)准备 `infra/.env`。分别在两个终端运行开发服务。

| 目录                          | 命令          | 查看结果                                                         |
| ----------------------------- | ------------- | ---------------------------------------------------------------- |
| [services/api](services/api/) | `bun run dev` | [Hono 健康检查](http://127.0.0.1:3000/api/health)                |
| [apps/shell](apps/shell/)     | `bun run dev` | [服务状态页](http://localhost:5173/health)，端口以 Vite 终端为准 |

根目录的 [index.ts](index.ts) 仅输出 Bun 示例文本。数据库表定义、Drizzle Kit 配置与迁移历史在 [packages/db](packages/db/)，参见 [04-25](doc/项目指南/04-25-Schema子路径导出.md)。
