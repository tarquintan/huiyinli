# 04-13 回音里｜Redis 访问控制与环境变量

[项目目录](README.md) · [上一课，连接复用](04-12-Redis连接复用.md) · [Redis 容器](02-02-Docker-Compose与Redis.md) · [V1 进度](08-V1开发与验收.md)

> 本页保留首次启用密码的配置和示意图。当前项目还需要[会话权限](04-14-Redis会话.md)和[资料缓存权限](04-15-用户公开资料缓存.md)，请勿用本课的简化配置覆盖现有文件。

```text
回音里社区/
├── infra/
│   ├── .env              # 修改，配置 Redis 端口和独立密码
│   └── compose.yaml      # 修改，配置 Redis ACL 和带认证的健康检查
└── services/
    └── api/
        └── src/
            └── lib/
                └── redis.ts  # 修改，读取环境变量，建立认证连接
```

**2026-12-23 · 已完成**　项目 Redis 已验证认证与权限。PostgreSQL 健康检查已恢复，[ISSUE-028](10-开发问题记录.md) 已关闭。下一课[将 Map 会话迁移到 Redis](04-14-Redis会话.md)。

## 1. 先看三个结果

| 情况                          | 结果     | 含义                               |
| ----------------------------- | -------- | ---------------------------------- |
| 不提供密码执行 `PING`         | `NOAUTH` | 服务端要求认证                     |
| 密码正确后执行 `PING`         | `PONG`   | 认证成功，有权执行健康检查         |
| 密码正确后执行 `GET demo:ttl` | `NOPERM` | 已认证，但没有读取这个练习键的权限 |

本课最初只向 `default` 用户开放 PING，后来又按键名授予会话和资料缓存权限。当前规则见[项目 Compose 配置](../../infra/compose.yaml)。复验时保留 `session:*` 和 `user:*` 的权限，使用本课的认证检查命令即可。详见 [Redis ACL](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/)。

![Compose 健康检查和 Hono 分别认证，演示匿名请求、权限不足和密码错误](图解/04-13-Redis访问控制.png)

[时序图源码](图解/源码/04-13-Redis访问控制.mmd)

## 2. 在本地追加两个变量

在 [infra 目录](../../infra/) 的本机 `.env` 中核对下方两个变量，保留已有的数据库和 RabbitMQ 设置。文件由 Git 忽略。修改配置后按第 5 节更新 Redis 并重启 API。当前版本把会话保存在 Redis，单独重启 API 不会删除有效会话。

```dotenv
REDIS_PORT=6379
REDIS_PASSWORD=
```

**保存前填好第二行。** 用密码管理器在本机生成独立的随机密码，建议 32 位以上随机字母和数字，填到等号后面。不要复用 PostgreSQL 密码或用户登录密码。不要把密码、完整连接地址、展开后的 Compose 配置或 `.env` 截图发出来。

- `REDIS_PORT` 是 Mac 侧的端口，可省略，默认 6379。容器内部始终使用 6379。
- `REDIS_PASSWORD` 必填。[Compose](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) 读取 `infra/.env`，[API 开发脚本](../../services/api/package.json) 通过 [Bun 的 --env-file](https://bun.com/docs/runtime/environment-variables) 读取同一文件。检查终端中是否另设了同名变量，避免覆盖文件的值。
- 本地文件保存的是明文，请只允许自己的系统账号读取。保持端口只绑定回环地址。本课没有配置 TLS，限本机环境使用。

## 3. 在 Compose 中设置密码和权限

打开 [infra/compose.yaml](../../infra/compose.yaml)。保留项目名、PostgreSQL 服务和两个命名卷。这里完整展示合并后的文件。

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

    secrets:
      - redis_password # 只给 Redis 容器挂载这份密码

    command: # 读取密码文件，为 default 用户设置 ACL
      - sh
      - -ec
      - |
        # 密码文件缺失或为空时退出，避免匿名启动
        test -s /run/secrets/redis_password
        # 取文件的 SHA-256 摘要，ACL 只放行 PING
        hash=$$(sha256sum /run/secrets/redis_password | cut -d ' ' -f 1)
        exec docker-entrypoint.sh redis-server --user default reset on "#$$hash" +ping

    ports:
      - "127.0.0.1:${REDIS_PORT:-6379}:6379" # 供后续在 Mac 上运行的 Hono 连接

    volumes:
      - redis_data:/data # 单独保存 Redis 写入磁盘的数据文件

    healthcheck:
      test: # 只给健康检查进程设置 redis-cli 使用的密码
        - CMD-SHELL
        - |
          export REDISCLI_AUTH="$$(cat /run/secrets/redis_password)"
          test "$$(redis-cli PING)" = "PONG" # 收到 PONG 才算健康
      interval: 5s
      timeout: 3s
      retries: 10

volumes: # 声明项目使用的命名数据卷
  postgres_data:
  redis_data: # 新增 Redis 的命名卷

secrets:
  redis_password:
    environment: REDIS_PASSWORD # 从 infra/.env 获取，按文件提供给容器
```

| 位置                  | 作用                                                                                                     |
| --------------------- | -------------------------------------------------------------------------------------------------------- |
| 顶层 `secrets`        | 声明从 `REDIS_PASSWORD` 读取密码                                                                         |
| 服务内的 `secrets`    | 挂载成 `/run/secrets/redis_password`，只给 Redis 服务使用                                                |
| `sh -ec` 与 `test -s` | 容器执行启动脚本，密码文件不存在或为空时退出                                                             |
| `sha256sum` 与 `cut`  | 计算密码文件的 SHA-256 摘要，只取第一列。明文密码不进入 Redis 启动参数                                   |
| `default reset on`    | 清空默认用户的原有密码与权限，再启用这个用户                                                             |
| `"#$$hash" +ping`     | 把摘要按 Redis ACL 的 `#` 格式交给服务端，放行 PING。Compose 将 `$$` 还原为容器 shell 使用的一个美元符号 |
| `REDISCLI_AUTH`       | 只在健康检查进程中读取密码并交给 redis-cli，普通终端仍需主动认证                                         |

密码文件由 [Compose secrets](https://docs.docker.com/reference/compose-file/secrets/) 提供，无需手动创建 `/run/secrets` 目录。命令块沿用镜像的 `docker-entrypoint.sh`，让镜像正常处理服务端的启动和用户切换。写法依据 [Redis 命令行配置规则](https://redis.io/docs/latest/operate/oss_and_stack/management/config/)、[ACL 的密码哈希语法](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/)、[Compose 插值](https://docs.docker.com/reference/compose-file/interpolation/) 和本机 `redis:8-alpine` 镜像的入口脚本。该 SHA-256 摘要仅用于 Redis ACL，社区账号密码继续沿用 Argon2id。

## 4. 让 Bun 使用同一份凭据

打开 [services/api/src/lib/redis.ts](../../services/api/src/lib/redis.ts)。使用 [Bun RedisClient](https://bun.com/docs/runtime/redis) 支持的认证地址。通过 [URL.password](https://developer.mozilla.org/en-US/docs/Web/API/URL/password) 填入原始密码，不要把计算出的摘要当成登录密码，也不要打印 URL。

```ts
import { RedisClient } from "bun"; // Bun 内置的 Redis 客户端

let sharedRedis: RedisClient | undefined; // 同一个 API 进程内复用

function getRedis(): RedisClient | undefined {
  if (sharedRedis) return sharedRedis; // 已有客户端，直接复用

  // 04-12 连接复用：上一课每次检查都新建连接，本课按需创建，地址对应 Docker 发布到 Mac 的端口
  const password = process.env.REDIS_PASSWORD; // 由开发脚本加载 infra/.env
  const port = process.env.REDIS_PORT || "6379"; // 和 Compose 的本机端口保持一致

  if (!password || !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    console.error("请检查 infra/.env 中的 REDIS_PASSWORD 和 REDIS_PORT");
    return undefined; // 缺少密码时不尝试匿名连接
  }

  const url = new URL(`redis://127.0.0.1:${port}`);
  url.username = "default"; // 对应 Redis ACL 中的用户
  url.password = password; // 交给 URL 处理，不打印包含密码的地址

  const redis = new RedisClient(url.toString(), {
    connectionTimeout: 2000, // 建立连接的超时时间，单位为毫秒
    idleTimeout: 2000, // 连接后长时间收不到数据就断开
    autoReconnect: false, // 本次检查失败后不在后台反复重连
  });

  redis.onconnect = () => {
    console.info("Redis 连接已建立"); // 练习时观察实际建连次数
  };

  redis.onclose = () => {
    if (sharedRedis === redis) sharedRedis = undefined; // 旧连接关闭时不能清掉新客户端
  };

  sharedRedis = redis; // 在第一个 await 之前保存，并发请求也能复用
  return redis;
}

export function checkRedis(): Promise<boolean> {
  return pingRedis(true); // 本次健康检查最多额外尝试一次
}

async function pingRedis(canRetry: boolean): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false; // 当前 Redis 配置不可用，健康接口返回 503

  const wasConnected = redis.connected; // 记录检查前的状态，实际是否可用仍由 PING 判断

  try {
    const reply = await redis.ping(); // 第一条命令自动建立连接
    return reply === "PONG"; // 收到预期回复才算健康
  } catch (error) {
    if (sharedRedis === redis) {
      sharedRedis = undefined; // 先移除失败的客户端，下次请求会重新创建
      redis.close(); // 只释放失败的连接，正常返回时保留连接
    }

    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";

    if (canRetry && wasConnected && code === "ERR_REDIS_CONNECTION_CLOSED") {
      return pingRedis(false); // 旧连接断开，只给本次 PING 一次重试机会
    }

    console.error("Redis 健康检查失败", code); // 只在后端记录错误码
    return false;
  }
}
```

在本课最初的健康检查版本中，缺配置时 Redis 探测返回 503。当前 [runRedis](../../services/api/src/lib/redis.ts) 还服务于会话和资料缓存。各调用方分别决定是否允许重试，相关处理见 [04-14](04-14-Redis会话.md) 和 [04-15](04-15-用户公开资料缓存.md)。

## 5. 先验证 Redis，再启动 API

在 [infra/](../../infra/) 终端逐条执行。

```bash
docker compose config --quiet
docker compose up --wait redis
docker compose ps
```

[config --quiet](https://docs.docker.com/reference/cli/docker/compose/config/) 只校验配置结构，实测空密码也可能通过。首次合并后，[up --wait redis](https://docs.docker.com/reference/cli/docker/compose/up/) 会依据变更重建 Redis 容器并等待健康检查，不要求删除数据卷。[ps](https://docs.docker.com/reference/cli/docker/compose/ps/) 中两个容器都应为 healthy。

再依次执行这三条命令。第一条不输入密码，后两条出现提示时输入相同的 Redis 密码。使用 [redis-cli 的 --askpass](https://redis.io/docs/latest/develop/tools/cli/) 隐藏输入，避免明文出现在命令历史里。[Compose exec](https://docs.docker.com/reference/cli/docker/compose/exec/) 中的服务名为 `redis`。

```bash
docker compose exec redis redis-cli PING
docker compose exec redis redis-cli --askpass PING
docker compose exec redis redis-cli --askpass GET demo:ttl
```

预期顺序是 `NOAUTH`、`PONG`、`NOPERM`。其中最后一项说明访问控制生效。若出现 `WRONGPASS`，先检查密码是否与容器启动时读取的一致。修改密码后，若只变更了 secret 内容，可在 `infra/` 执行 `docker compose up --force-recreate --wait redis`，然后重启 API。此命令会重建 Redis 容器，保留命名卷。

在 [services/api/](../../services/api/) 执行 [Hono 的 Bun 开发命令](https://hono.dev/docs/getting-started/bun)。

```bash
bun run dev
```

验证 [应用](http://127.0.0.1:3000/api/health)、[PostgreSQL](http://127.0.0.1:3000/api/health/db) 和 [Redis](http://127.0.0.1:3000/api/health/redis) 三个接口都返回 200。若 Redis 容器健康但接口 503，检查 API 是否重新加载了环境变量，端口是否正确。健康检查和 Hono 各自认证，前者成功不能证明后者也已读到正确密码。

## 6. 验证记录

2026-12-23，在独立端口和独立卷上使用 Docker Compose 2.38.2、Redis 8.12.2、Bun 1.3.14 与 Hono 5.0.3 验证。匿名 PING、带密码的 PING 和 GET 分别得到 NOAUTH、PONG、NOPERM。正确配置下四个并发请求和空闲后的检查均返回 200，错误密码、缺少密码、无效端口的 Redis 检查均返回 503，普通健康接口仍返回 200。独立容器更换密码并重建后再次验证成功。

2026-12-23，项目容器内上述三项 ACL 检查均符合预期，应用和 Redis 接口均为 200。若只有数据库接口为 503，先按 [PostgreSQL 密码排查](04-01-Hono与PostgreSQL.md)检查原有变量，保留已生效的 Redis 配置。联调进度见 [08](08-V1开发与验收.md)。
