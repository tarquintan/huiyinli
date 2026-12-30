# 04 回音里｜业务接口、数据库和 Redis

## 先验证数据库连接

完成[容器内查库](02-01-Docker-Compose与PostgreSQL.md)后，可回顾[第一次连接](04-01-Hono与PostgreSQL.md)和[早期的 Bun.SQL 客户端](04-02-Drizzle与BunSQL.md)。当前项目通过 [04-26 Runtime 与数据库注入](04-26-Runtime与数据库注入.md) 复用同一进程内的 Drizzle 实例和 Postgres.js 连接池。Shell 继续使用 `GET /api/health`，`GET /api/health/db` 单独验证数据库。

第一张业务表从 [users 用户表设计](04-03-users用户表.md) 开始。登录名唯一，社区昵称可以重复。公开资料只选择用户 ID、昵称、头像和简介。密码哈希仅用于后端校验，不能进入响应或 Redis 公开资料缓存。

项目已完成[第一份 Drizzle Kit 迁移](04-04-Drizzle迁移.md)、[新增与查询用户](04-05-新增与查询用户.md)和[按 ID 修改与删除](04-06-修改与删除用户.md)。独立脚本在事务中处理临时记录，保留「小明」供后续 Hono 公开资料查询练习使用。

第一个业务接口 [GET /api/users/:id](04-07-用户公开资料.md) 已通过验收。先用 Zod 校验 UUID，再用 Drizzle 按主键读取四个公开字段。[计时中间件、统一响应和全局异常处理](04-08-Hono中间件与响应.md) 已接入，健康检查保留顶层字段。[POST /api/auth/register](04-09-用户注册.md) 已实现，创建成功后可用返回的 ID 查询公开资料。两个请求争用同一登录名时，见[并发注册时序图](图解/04-09-并发注册.png)。

[登录与会话](04-10-登录与会话.md)已接入并验收。`POST /api/auth/login` 验证密码后写入 HttpOnly Cookie，`GET /api/users/me` 读取当前用户，`POST /api/auth/logout` 撤销当前客户端的会话。[会话模块](../../services/api/src/lib/session.ts) 已改用 Redis 保存会话，固定有效期一小时，API 重启后可以继续使用原会话。下方的服务拆分仍为目标设计。

[Redis 容器与键过期实验](02-02-Docker-Compose与Redis.md)、[Hono 连接 Redis](04-11-Hono与Redis.md)和[连接复用与断线恢复](04-12-Redis连接复用.md)已通过。`GET /api/health/redis` 复用当前进程的可用连接，每次仍执行 PING。旧连接报关闭时，健康检查和公开资料读取都允许重试一次。资料回填失败时不重试。

[Redis 访问控制](04-13-Redis访问控制.md)已启用。[Compose 配置](../../infra/compose.yaml) 保留 PING 权限，为 `session:*` 开放 GET、SET、DEL 和 TTL，为 `user:*` 单独开放 HMGET、HSETEX、HTTL 和 DEL。浏览器 Cookie 中的 `sessionId` 经摘要处理生成 `sessionKey`，Redis 保存对应的 `userId`。详见 [Redis 会话](04-14-Redis会话.md)。

## 数据库访问与连接释放

早期的 [04-18 包名导入](04-18-数据库工厂与getDb.md)和 [04-19 首次查询](04-19-数据库包首次查询.md) 用导出的工厂练习创建实例。后续把工厂收回包内，保留在各进程内复用实例的做法。

[04-20](04-20-Hono数据库健康检查.md) 先单独接入数据库健康检查。[04-21](04-21-数据库包拆分.md) 拆出 `createDatabase()` 和 `checkDatabase(db)`，[04-22](04-22-Hono复用数据库健康检查.md) 让 Hono 的无参检查函数调用包内实现。

[04-23 统一数据库连接](04-23-统一数据库连接.md) 移除旧驱动和 `healthDb`。[04-24 数据库包的公共入口](04-24-数据库包的公共入口.md) 删除 API 的 `lib/db.ts`，当时业务直接从包里导入 `db`。可对照[当时的依赖关系](图解/04-24-数据库包的公共入口.png)和[消费中途停止](图解/04-23-消费中途停止.png)。

[04-25 Schema 子路径导出](04-25-Schema子路径导出.md) 已将两张表和四个读写类型集中到 [packages/db/src/schema](../../packages/db/src/schema/index.ts)。单独导入 `@huiyinli/db/schema` 不会创建数据库客户端。[Drizzle Kit 配置](../../packages/db/drizzle.config.ts)和[迁移历史](../../packages/db/drizzle/)也已迁入数据库包。迁移命令在 `packages/db` 运行，API 开发命令仍在 `services/api` 运行。

[04-26 Runtime 与数据库注入](04-26-Runtime与数据库注入.md) 将实例判空集中到 [getDatabase()](../../packages/db/src/client.ts)。[runtime.ts](../../services/api/src/runtime.ts) 提供取库函数，由 [app.ts](../../services/api/src/app.ts) 传给认证、用户和通知路由，公开资料命中 Redis 时可以直接返回。消费者在订阅前先检查数据库，再向通知模块传入实例。四个短脚本在任务结束后释放各自的连接池。

## 当前 HTTP 接口与路由分组

[当前 14 个接口](04-27-Hono路由统一注册.md#4-接口清单)包括根路径、三个健康检查、三个认证接口、三个用户接口、三个通知接口和一个 SSE 接口。[app.ts](../../services/api/src/app.ts) 先注册 `/health`、`/auth`、`/users`、`/notifications` 和 `/events`，再统一挂载 `/api`。健康检查路径、响应结构和会话 Cookie 作用域保持不变。

[06-04 SSE 实时消息推送](06-04-SSE实时消息推送.md) 已挂载 `GET /api/events`。建连时校验会话，未登录返回 401，会话服务不可用时返回 503。登录成功后返回 `text/event-stream`，先发 `ready`，之后约每 3 秒发送 `heartbeat`。[06-05 用户连接管理](06-05-SSE用户连接管理.md) 已在每次心跳和已读推送前复查建连时的 Redis 会话，无需查询 PostgreSQL。会话失效或无法验证时，发送 `session.end`，只关闭对应的流。

[06-06 RabbitMQ、Redis Pub/Sub 与 SSE 联动](06-06-RabbitMQ与Redis及SSE联动.md) 已通过[专用的 Redis 订阅连接](../../services/api/src/lib/sse/notification-channel.ts)接收互动提醒，独立于会话及缓存连接。项目容器只放行 `huiyinli.notifications` 频道，见 [ISSUE-044](10-开发问题记录.md#issue-044redis-拒绝订阅通知频道)。

## 服务边界（拆分目标）

[06-01 查询我的通知](06-01-查询我的通知.md) 已接入 `GET /api/notifications`，按会话查询本人最近 20 条通知。[06-02 查询未读通知数量](06-02-查询未读通知数量.md) 已接入 `GET /api/notifications/unread`，统计本人全部未读。[06-03 批量标记通知为已读](06-03-批量标记通知为已读.md) 已接入 `PATCH /api/notifications/read`，只更新本人选中的未读通知并返回本次更新条数。下表列出各服务的目标接口。

| 服务 | 接口示例                                                                | 表与约束                                                   |
| ---- | ----------------------------------------------------------------------- | ---------------------------------------------------------- |
| 用户 | POST /api/auth/register、/login、/logout，GET 或 PATCH /api/users/me    | users，用户名唯一，只存密码哈希                            |
| 动态 | GET 或 POST /api/posts，GET 或 DELETE /api/posts/:id                    | posts，按作者与发布时间索引                                |
| 互动 | POST 或 DELETE /api/posts/:id/like，GET 或 POST /api/posts/:id/comments | likes 唯一键 (user_id, post_id)，comments 按动态与时间索引 |
| 通知 | GET /api/notifications，PATCH /api/notifications/read                   | notifications 唯一键 (receiver_id, event_id)               |
| 聊天 | GET /api/chat/messages，WS /ws/chat                                     | chat_messages，按房间和消息顺序查询                        |

登录后用同源 HttpOnly Cookie 维护会话。用户身份从已验证的会话读取。修改资料、删除动态、通知批量已读时，服务端检查资源归属。通知列表按接收者过滤。

会话与公开资料缓存各有用途。会话说明请求属于谁，找不到有效记录时要重新登录。公开资料缓存用于加快查询，缓存未命中时可以按用户 ID 回源 PostgreSQL。退出登录时撤销当前会话，保留公开资料。

## 用户资料缓存

![缓存未命中时的时序](图解/04.png)

[时序图源码](图解/源码/04.mmd)

**当前实现**　[用户公开资料旁路缓存](04-15-用户公开资料缓存.md) 已接入 [GET /api/users/:id](../../services/api/src/routes/users.ts)。[缓存模块](../../services/api/src/lib/user-profile-cache.ts) 用 Hash 保存昵称、头像和简介，`HMGET` 读取，`HSETEX` 写入并设置一小时的字段有效期，`HTTL` 查看剩余秒数。通过响应头 `X-Profile-Cache` 区分命中（HIT）、未命中（MISS）和缓存读写失败（BYPASS）。见[公开资料查询时序图](图解/04-15-用户公开资料缓存.png)。

Redis 暂不可用时，公开资料可回源到数据库。`GET /api/users/me` 仍需先验证会话，再查 PostgreSQL 确认账号存在。直接用 SQL 更新或删除账号会绕过接口的缓存清理，公开接口可能暂时读到旧值。

**当前实现**　[修改本人资料与缓存失效](04-16-修改本人资料与缓存失效.md) 已接入 [PATCH /api/users/me](../../services/api/src/routes/users.ts)。用会话中的用户 ID 更新昵称、头像或简介，等待 PostgreSQL 提交，再删除该用户的资料键。响应头 `X-Profile-Invalidation` 的 `OK` 表示 Redis 已确认删除操作，`UNKNOWN` 表示数据库已保存但删除结果无法确认。见[修改与回填时序](图解/04-16-修改本人资料与缓存失效.png)和[旧查询延迟回填](图解/04-16-旧资料回填.png)。

| Redis Key       | 结构   | 写入和过期策略（含后续规划）                    |
| --------------- | ------ | ----------------------------------------------- |
| user:{userId}   | Hash   | 昵称、头像与简介各缓存 1 小时，PATCH 提交后删除 |
| post:{id}       | String | 热门动态详情 JSON，30 分钟，修改或删除后失效    |
| hot:{date}      | ZSet   | member 为动态 ID，按日计分，保留 2 天           |
| users:online    | ZSet   | 成员为用户 ID，分值为最近活跃时间，清理过期成员 |
| unread:{userId} | String | 可选，通知变动时删除，未命中时按数据库重算      |
| chat:recent     | List   | 可选，保留最近 100 条，完整历史从数据库查       |

## 每日热榜（未开始）

约定一天按项目配置的统一时区切分。浏览 +1，首次点赞 +5，评论 +10。取消当天点的赞减 5，取消历史点赞不影响今天。V1 将浏览分视作近似统计。数据库中成功新增点赞记录后才计分和发事件。

```ts
const key = `hot:${date}`;
await redis.multi().zincrby(key, 5, postId).expire(key, 172800).exec();
const top = await redis.zrevrange(key, 0, 9, "WITHSCORES");
```

GET /api/hot 先查 Top 10 的 ID 和分数，再批量加载动态详情，按原有排名组装。删除动态时移除榜单成员，读取时跳过已删除内容。

**验收**：连续提交两次相同点赞，只增加 5 分且只产生一条通知。修改昵称后重新获取资料，能看到新昵称。清除一条测试动态的详情缓存后，再访问能够回填。
