# 02-02 回音里｜用 Docker Compose 启动 Redis

[项目目录](README.md) · [上一课，登录与会话](04-10-登录与会话.md) · [PostgreSQL 容器](02-01-Docker-Compose与PostgreSQL.md) · [V1 进度](08-V1开发与验收.md)

```text
infra/
└── compose.yaml  # 修改，保留 PostgreSQL，加入 Redis 服务和独立数据卷
```

**2026-12-22 · 已完成**　项目 PostgreSQL 和 Redis 容器均为健康状态。Redis 8.12.2 已通过容器内连接与键过期验证。当时会话还在 Hono 的 Map 中。自 [04-14](04-14-Redis会话.md) 起，项目改用 Redis 保存会话。

**本课目标**　在容器里收到 `PONG`，再亲眼看到一个练习键从能读到值变成过期。练习键使用 `demo:ttl`，值为 `hello`。本次不使用任何真实登录数据。

**当前配置**　下面的无认证示例仅供回顾。已有项目保留[完整 Compose 文件](../../infra/compose.yaml)，不要用本页片段覆盖。匿名 PING 会返回 `NOAUTH`，认证后访问 `demo:ttl` 仍会被拒绝。请按 [04-13](04-13-Redis访问控制.md) 验证认证，按 [04-14](04-14-Redis会话.md) 和 [04-15](04-15-用户公开资料缓存.md) 验证当前允许的键。

## 1. 修改现有 Compose 文件

打开 [infra/compose.yaml](../../infra/compose.yaml)。这是项目已有的手写配置。将 `redis` 放在 `services` 下，和 `postgres` 同级。将 `redis_data` 放在文件底部的 `volumes` 下，和 `postgres_data` 同级。保留原来的 `infra/.env` 和数据库配置，不再创建另一份 Compose 文件。

```yaml
name: huiyinli # Compose 项目名称，区分不同项目的容器和数据卷

services: # 定义当前项目需要的服务
  postgres: # PostgreSQL 服务名称
    image: postgres:17-alpine # 使用 PostgreSQL 17 Alpine 镜像

    environment: # 传入容器的环境变量
      POSTGRES_USER: huiyinli # 初始化数据库管理员
      POSTGRES_DB: huiyinli # 初始化数据库名称
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?请先在 infra/.env 中填写数据库密码}

    ports: # 端口映射
      - "127.0.0.1:5434:5432" # 本机地址:本机端口:容器端口

    volumes: # 数据持久化
      - postgres_data:/var/lib/postgresql/data

    healthcheck: # 容器健康检查
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s # 每隔 5 秒检查一次
      timeout: 3s # 单次检查超时时间
      retries: 10 # 连续失败 10 次后标记为不健康

  redis: # 与 postgres 同级，单独运行 Redis
    image: redis:8-alpine # 使用 Redis 8 官方 Alpine 镜像

    ports:
      - "127.0.0.1:6379:6379" # 供后续在 Mac 上运行的 Hono 连接

    volumes:
      - redis_data:/data # 单独保存 Redis 写入磁盘的数据文件

    healthcheck:
      test: ["CMD-SHELL", 'test "$$(redis-cli PING)" = "PONG"'] # 收到 PONG 才算健康
      interval: 5s
      timeout: 3s
      retries: 10

volumes: # 声明项目使用的命名数据卷
  postgres_data:
  redis_data: # 新增 Redis 的命名卷
```

- [Redis 官方镜像](https://hub.docker.com/_/redis)提供 `redis-server` 和命令行客户端 `redis-cli`。这里沿用项目的 Alpine 镜像习惯，选择 Redis 8 大版本。初次启动时若本机没有此镜像，Compose 会尝试拉取。
- `127.0.0.1:6379:6379` 将容器的 6379 端口发布到 Mac 的回环地址。**这一行仅供后续本机 Hono 连接**。本课的 `redis-cli` 在容器内部连接 Redis，哪怕未发布端口，也能完成本课的过期实验。参见 [Docker 端口发布](https://docs.docker.com/engine/network/port-publishing/)。
- 这份示例只用于受信任的个人开发环境，未配置 Redis 密码。本机其他进程及同网络的容器也可能访问它。请保留回环地址，避免把无认证服务暴露到局域网或公网。接入真实会话前应先确认访问控制和凭据管理。[官方镜像安全说明](https://hub.docker.com/_/redis)
- `redis_data` 给 Redis 的 `/data` 提供[独立命名卷](https://docs.docker.com/reference/compose-file/volumes/)，仅保存 Redis 实际写到磁盘上的文件。是否每次写入都能在 Redis 重启后恢复，取决于[持久化配置](https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/)。本课不改动 PostgreSQL 的卷。
- [健康检查](https://docs.docker.com/compose/how-tos/startup-order/)每 5 秒在容器中执行一次。`CMD-SHELL` 使用容器的 shell，[双美元符号](https://docs.docker.com/reference/compose-file/interpolation/)让 Compose 把一个美元符号交给它。shell 执行 `redis-cli PING`，并用 `test` 核对返回值是否等于 `PONG`。

## 2. 在 infra 目录启动

打开 [infra/](../../infra/) 的终端，按顺序执行。Docker 的 [up 语法](https://docs.docker.com/reference/cli/docker/compose/up/)允许在选项后指定服务，本项目服务名为 `redis`。原有 PostgreSQL 已经健康，本次只指定 Redis。

```bash
docker compose config --quiet
docker compose up --wait redis
docker compose ps
```

[config --quiet](https://docs.docker.com/reference/cli/docker/compose/config/) 成功时通常没有输出。若出现 `no such service: redis`，先确认保存的是本项目的 `infra/compose.yaml`，并检查缩进。[ps](https://docs.docker.com/reference/cli/docker/compose/ps/) 中观察两个服务。

| 服务     | 预期状态 | 预期端口                   |
| -------- | -------- | -------------------------- |
| postgres | healthy  | `127.0.0.1:5434->5432/tcp` |
| redis    | healthy  | `127.0.0.1:6379->6379/tcp` |

## 3. 在容器里验证过期

在同一个 Mac 终端执行以下命令。按 [Compose exec](https://docs.docker.com/reference/cli/docker/compose/exec/) 的 `SERVICE COMMAND` 用法，`redis` 是服务名，`redis-cli` 是[容器中运行的客户端](https://redis.io/docs/latest/operate/oss_and_stack/install/install-stack/docker/)。Mac 不需要单独安装 Redis。

```bash
docker compose exec redis redis-cli
```

看到 `127.0.0.1:6379>` 后，逐条输入下面四行。写入后尽快读取，以便在到期前看到结果。

```redis
PING
SET demo:ttl hello EX 30
GET demo:ttl
TTL demo:ttl
```

| 输入                                                | 预期      | 观察重点                         |
| --------------------------------------------------- | --------- | -------------------------------- |
| [PING](https://redis.io/docs/latest/commands/ping/) | `PONG`    | 容器内的 Redis 能响应命令        |
| [SET](https://redis.io/docs/latest/commands/set/)   | `OK`      | 一条命令写入值并设置 30 秒有效期 |
| [GET](https://redis.io/docs/latest/commands/get/)   | `"hello"` | 读取仍然有效的值                 |
| [TTL](https://redis.io/docs/latest/commands/ttl/)   | 剩余秒数  | 越接近过期，数字越小             |

从 `SET` 成功起等超过 30 秒，只重复下面两行。重新执行 `SET` 会重新计时。

```redis
GET demo:ttl
TTL demo:ttl
```

预期依次看到 `(nil)` 和 `(integer) -2`。如果看到 `-1`，表示键存在但没有设置有效期。使用 `exit` 退出客户端，Redis 容器继续运行。

![在 Redis 容器内写入 30 秒练习键，随后观察 GET 和 TTL 的变化](图解/02-02-Redis.png)

[时序图源码](图解/源码/02-02-Redis.mmd)

## 4. 和登录会话有什么关系？

早期 Map 会话用 `Date.now()` 判断过期。[当前 session.ts](../../services/api/src/lib/session.ts) 在登录时用 `EXAT` 设置固定一小时的到期时间。读取不续期，退出时删除会话键，重启 API 不会清空 Redis 中仍有效的会话。

**本课验收**　项目通过 `docker compose config --quiet`，Redis 已发布到 `127.0.0.1:6379`，命名卷挂载到 `/data`。在项目容器内执行 `PING` 返回 `PONG`。用独立临时键验证，写入后立即读到 `hello` 和 30 秒，31 秒后已读不到值且 `TTL` 为 `-2`。下一课[让本机 Hono 连接 Redis](04-11-Hono与Redis.md)，独立验证端口映射，之后再迁移会话。
