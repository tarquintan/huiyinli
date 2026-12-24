# 02-03 回音里｜用 Docker Compose 启动 RabbitMQ

[项目目录](README.md) · [上一课，修改本人资料](04-16-修改本人资料与缓存失效.md) · [RabbitMQ 消息生产与消费](05-RabbitMQ事件.md) · [V1 进度](08-V1开发与验收.md)

```text
infra/
├── .env          # 修改，追加本机 RabbitMQ 初始化账号
└── compose.yaml  # 修改，增加 RabbitMQ 服务和独立数据卷
```

**2026-12-24 · 已完成**　项目已启动 RabbitMQ 4.4.2，三个容器均为 healthy，已确认管理页登录成功。下面保留搭建步骤。已搭好的环境可直接进入 [05-01 管理界面收发点赞消息](05-01-管理界面收发点赞消息.md)。

## 1. 两个端口各做什么

以小红点赞为例，后续后端会把点赞事件发往 RabbitMQ，消费者再取出事件保存通知。本课先把 RabbitMQ 启动起来，用管理界面观察它。

| Mac 上的入口                                     | 谁使用                                    | 本课验收                               |
| ------------------------------------------------ | ----------------------------------------- | -------------------------------------- |
| [http://127.0.0.1:15672](http://127.0.0.1:15672) | 浏览器，通过 HTTP 使用管理界面            | 登录并进入 Overview                    |
| `127.0.0.1:5672`                                 | 后续的 Bun 生产者和消费者，通过 AMQP 连接 | 从容器内确认监听，实际收发放在后续课程 |

[管理插件](https://www.rabbitmq.com/docs/management)和 [AMQP 监听](https://www.rabbitmq.com/docs/networking)使用不同的协议。用浏览器打开 15672。能登录管理页只说明管理入口可用，应用能否通过 5672 发消息还需要实际连接验证。

![从 Compose 健康检查到浏览器登录，后续再从 Bun 连接 AMQP](图解/02-03-RabbitMQ.png)

[时序图源码](图解/源码/02-03-RabbitMQ.mmd)

## 2. 先填本机账号

手动打开本机已有的 [infra/.env](../../infra/.env)，在末尾追加两行。保留原来的数据库与 Redis 变量。这个文件由 Git 忽略，其他人克隆仓库后需要自己在 [infra 目录](../../infra/) 创建并填写。

```dotenv
RABBITMQ_DEFAULT_USER=huiyinli
RABBITMQ_DEFAULT_PASS=
```

第二行的等号后留空是为了让你自己填入独立的本地密码。建议用密码管理器生成一串随机字母和数字，避免与已有服务共用密码。若使用特殊字符，留意 [Compose 的 .env 引号与插值规则](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/)。不要把填好后的文件或完整环境变量输出贴进聊天和文档。

这两个变量是 [RabbitMQ 提供的开发环境初始化设置](https://www.rabbitmq.com/docs/configure)。本课沿用 [Docker 官方镜像的变量名](https://hub.docker.com/_/rabbitmq)。练习用户名建议用 `huiyinli`。登录时使用这里填的账号，和前面注册的社区账号相互独立。

## 3. 修改现有 Compose 文件

打开 [infra/compose.yaml](../../infra/compose.yaml)。手动合并两处。第一处在 `services` 下加入 `rabbitmq`，与 `postgres`、`redis` 同级。第二处在顶层 `volumes` 下声明 `rabbitmq_data`。下面保留了原有配置和注释。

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
        # 取文件的 SHA-256 摘要，保留 PING，分别限制会话与公开资料的读写权限
        hash=$$(sha256sum /run/secrets/redis_password | cut -d ' ' -f 1)
        exec docker-entrypoint.sh redis-server --user default reset on "#$$hash" +ping +get +set +del +ttl '~session:*' \
          '(+hmget +hsetex +httl +del ~user:*)'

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

  rabbitmq: # 和 postgres、redis 同级
    image: rabbitmq:4-management # RabbitMQ 4，包含管理插件
    hostname: huiyinli-rabbitmq # 固定主机名，让重建后的节点沿用原来的名称

    environment: # 首次启动空节点时创建本地练习账号
      RABBITMQ_DEFAULT_USER: ${RABBITMQ_DEFAULT_USER:?请在 infra/.env 填写 RabbitMQ 用户名}
      RABBITMQ_DEFAULT_PASS: ${RABBITMQ_DEFAULT_PASS:?请在 infra/.env 填写 RabbitMQ 密码}

    ports:
      - "127.0.0.1:5672:5672" # AMQP，供后续 Bun 程序收发消息
      - "127.0.0.1:15672:15672" # HTTP，供本机浏览器打开管理界面

    volumes:
      - rabbitmq_data:/var/lib/rabbitmq # 单独保存 RabbitMQ 节点数据

    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "check_running"] # 检查 RabbitMQ 应用是否运行
      start_period: 30s # 容器初始化期间给节点预留启动时间
      interval: 15s # 两次检查的间隔
      timeout: 10s # 单次检查超时时间
      retries: 6 # 连续失败 6 次后标记为不健康

volumes: # 声明项目使用的命名数据卷
  postgres_data:
  redis_data: # Redis 的命名卷
  rabbitmq_data: # RabbitMQ 独立的命名卷

secrets:
  redis_password:
    environment: REDIS_PASSWORD # 从 infra/.env 获取，按文件提供给容器
```

- [RabbitMQ 官方快速启动](https://www.rabbitmq.com/docs/download)使用 `rabbitmq:4-management`，镜像自带管理插件。这里将同一镜像加入已有 Compose 项目，不再另外运行一份容器。
- [官方镜像说明](https://github.com/docker-library/docs/blob/master/rabbitmq/README.md)建议固定主机名。RabbitMQ 默认节点名与主机名有关。将固定的 `hostname` 和[独立命名卷](https://docs.docker.com/reference/compose-file/volumes/)配合使用，重建容器时可以继续找到原节点数据。不同服务不共享数据目录。
- [端口映射](https://docs.docker.com/engine/network/port-publishing/)只绑定本机回环地址。写法依次为本机地址、本机端口和容器端口。若本机端口被占用，只改中间的数字，本机的访问地址也要跟着改。
- `${变量名:?提示}` 要求变量存在且非空。这里是本项目的检查规则。即使只想运行其他服务，Compose 解析整份文件时也会检查这些变量，因此先填写 `.env`。
- [健康检查](https://www.rabbitmq.com/docs/monitoring)在容器内执行 `rabbitmq-diagnostics check_running`。它检查 RabbitMQ 应用是否在运行。启动宽限、间隔、超时、重试次数是本课为本地开发选择的 [Compose 参数](https://docs.docker.com/reference/compose-file/services/#healthcheck)。

## 4. 在 infra 目录启动

以下命令都在 [infra 目录](../../infra/) 执行。若终端已经在项目根目录，先进入一次。

```bash
cd infra
```

先运行 [docker compose config](https://docs.docker.com/reference/cli/docker/compose/config/)。`--quiet` 只校验配置，不打印解析后的账号和密码。成功时通常没有输出。有错误先修复，再执行下一条。

```bash
docker compose config --quiet
```

使用 [docker compose up](https://docs.docker.com/reference/cli/docker/compose/up/) 启动 `rabbitmq` 服务。本机 Compose 支持 `--wait`，它会等待健康状态。第一次可能需要拉取镜像。当前服务没有声明对另外两个容器的启动依赖。

```bash
docker compose up --wait rabbitmq
```

使用 [docker compose ps](https://docs.docker.com/reference/cli/docker/compose/ps/) 查看状态，确认 RabbitMQ 为 `healthy`，并检查 5672、15672 的本机映射。

```bash
docker compose ps
```

在 [容器内执行命令](https://docs.docker.com/reference/cli/docker/compose/exec/)，无需在 Mac 另装 RabbitMQ。第一条复查应用，第二条列出[节点实际监听的端口](https://www.rabbitmq.com/docs/man/rabbitmq-diagnostics.8)。

```bash
docker compose exec rabbitmq rabbitmq-diagnostics check_running
docker compose exec rabbitmq rabbitmq-diagnostics listeners
```

预期第一条成功，第二条可以找到 AMQP 的 5672 和 HTTP 的 15672。可能还有其他容器内部端口，本课只核对这两个。容器监听状态与宿主机访问情况需要分别验证。

## 5. 登录管理界面

打开 [RabbitMQ 管理页](http://127.0.0.1:15672/)，填写第 2 节的用户名和密码。登录后按下面的顺序看一遍。

| 页面               | 观察什么                                       |
| ------------------ | ---------------------------------------------- |
| Overview           | 节点运行状态和消息统计                         |
| Connections        | 后续应用建立的消息连接，本课可以为空           |
| Exchanges          | 已有的内置交换机，暂时不需要创建业务交换机     |
| Queues and Streams | 可以暂时没有业务队列，后续用它观察待消费的消息 |

新节点通常有默认虚拟主机 `/`。将它理解成这一套交换机和队列所在的独立空间即可。详见 [RabbitMQ 默认虚拟主机与用户](https://www.rabbitmq.com/docs/access-control)。

## 6. 遇到问题时先分清哪一步失败

| 现象                       | 先检查什么                                                                   |
| -------------------------- | ---------------------------------------------------------------------------- |
| 找不到 Compose 配置        | 确认在 `infra/`，文件名是 `compose.yaml`，见 [ISSUE-020](10-开发问题记录.md) |
| 校验时提示缺少用户名或密码 | 核对 `.env` 所在目录、变量名与等号后的内容。密码变量结尾是 `PASS`            |
| 镜像还没拉取成功           | 先看启动命令返回的镜像名称和网络报错，容器未创建时可能还没有服务日志         |
| 容器一直不健康             | 查看容器日志，确认应用能启动，再检查 listeners                               |
| 浏览器打不开登录页         | 检查本机映射和 15672，确认使用带管理插件的镜像及 HTTP 地址                   |
| 登录页能打开但登录失败     | 先核对首次创建该数据卷时使用的 RabbitMQ 账号和密码                           |

需要时在 `infra/` 使用 [docker compose logs](https://docs.docker.com/reference/cli/docker/compose/logs/) 查看该服务日志，分享前先脱敏。

```bash
docker compose logs rabbitmq
```

**注意已有数据卷**　默认账号在[空节点初始化](https://www.rabbitmq.com/docs/access-control)时建立。已有数据卷后只修改 `.env` 不会自动更改已创建用户的密码。遇到登录问题时保留数据卷，避免同时清空 PostgreSQL、Redis 和 RabbitMQ 的数据。

## 7. 进度和验收

**2026-12-23 · 方案校验**　本机 Docker Compose v2.38.2-desktop.1，Docker Engine 28.3.2，Linux ARM64。项目原配置通过校验，现有两个容器均健康。示例使用临时变量和标准输入单独校验，原 PostgreSQL、Redis、已有数据卷及 secrets 解析结果保持一致。两项新增变量缺失或留空的四种情况均按预期被拒绝。已核对官方镜像的 ARM64 清单。未修改项目配置，未拉取镜像或启动 RabbitMQ。

**2026-12-24 · 项目验收**

- [x] `docker compose config --quiet` 成功，配置中已有三个服务。
- [x] `docker compose ps` 显示 RabbitMQ、PostgreSQL 和 Redis 均为 healthy。
- [x] `check_running` 确认节点已启动，`listeners` 包含 AMQP 5672 和 HTTP 15672。两者都只映射到本机回环地址。
- [x] 浏览器已进入登录后的 Overview，显示 RabbitMQ 4.4.2，默认虚拟主机为 `/`，初始有 8 个内置交换机、0 个队列和 0 个消费者。

下一步按 [05-01](05-01-管理界面收发点赞消息.md) 在管理界面练习路由与确认。Bun 通过 AMQP 收发消息另行验收。
