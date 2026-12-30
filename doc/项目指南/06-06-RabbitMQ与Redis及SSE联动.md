# 06-06 回音里｜RabbitMQ、Redis Pub/Sub 与 SSE 联动

[项目目录](README.md) · [上一课，用户连接管理](06-05-SSE用户连接管理.md) · [重投与幂等](05-08-消息重投与消费幂等.md) · [V1 进度](08-V1开发与验收.md#当前进度)

**2026-12-30 · 已完成。** 消费者在通知首次入库后向 Redis 发布提醒，API 转发给收到通知的用户。项目 Redis 已应用频道权限。复验可从[启动 API](#22-在入口启动一次)和[浏览器联调](#4-两个标签页验证全链路)开始。React 暂未接入。问题记录见 [ISSUE-044](10-开发问题记录.md#issue-044redis-拒绝订阅通知频道) 和 [ISSUE-046](10-开发问题记录.md#issue-046bun-热更新导致重复订阅)。

```text
回音里社区/
├── infra/
│   └── compose.yaml                    # 修改，放行一个通知频道
└── services/
    └── api/
        └── src/
            ├── lib/
            │   ├── session.ts          # 修改，对齐会话检查的缩进
            │   └── sse/
            │       └── notification-channel.ts  # 新增，发布和订阅通知提醒
            ├── scripts/
            │   └── consume-likes.ts    # 修改，只在首次入库后发布
            └── index.ts               # 修改，API 启动时订阅一次
```

## 这次要解决什么问题

上一课在 Hono 内执行 PATCH，同一进程里的 [sendToUser](../../services/api/src/lib/sse/connections.ts) 能找到小明的连接。今天由另一个 Bun 进程执行[消费脚本](../../services/api/src/scripts/consume-likes.ts)。即使两个进程导入同一个文件，它们也各有一张 Map，消费者自己的表里没有浏览器连接。

小红用练习脚本点赞时，小明打开的两个标签页各收到一次 `post.liked`，小红收不到这条提醒。两个页面重新查询同一份未读数，都从 N 变为 N + 1。

![首次入库、重复投递、发布失败与浏览器重新查询](图解/06-06-互动通知跨进程推送.png)

[时序图源码](图解/源码/06-06-互动通知跨进程推送.mmd)

| 环节                           | 这一步能确认什么                                                            |
| ------------------------------ | --------------------------------------------------------------------------- |
| 生产者收到 RabbitMQ 的发布确认 | Broker 已确认发布。当前脚本还会检查消息是否被退回                           |
| 消费者拿到 notificationId      | PostgreSQL 刚插入一条新通知。返回 null 表示重复                             |
| Redis PUBLISH 返回 1           | 本机有一条匹配的 Redis 订阅连接收到了消息。它可以对应零个或多个浏览器标签页 |
| 消费者发送 ACK                 | 本次消费处理结束。浏览器收没收到，ACK 无法证明                              |
| 浏览器收到 SSE                 | 有了刷新线索，重新请求通知列表或未读总数                                    |

## 1. 先让两个终端互相发消息

### 1.1 只开放通知频道

[infra/compose.yaml](../../infra/compose.yaml) 中的 `~user:*` 那行以反斜杠续行，下一行是通知选择器。反斜杠后不要再跟空格。以下是本课完整文件。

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
        # 新增通知频道权限，保留会话与资料缓存原有的键权限
        exec docker-entrypoint.sh redis-server --user default reset on "#$$hash" +ping +get +set +del +ttl '~session:*' \
          '(+hmget +hsetex +httl +del ~user:*)' \
          '(+publish +subscribe +unsubscribe &huiyinli.notifications)'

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

`~session:*` 和 `~user:*` 限定可读写的键。`&huiyinli.notifications` 限定可访问的频道。括号把发布、订阅和取消订阅权限限定到这个频道，单引号让容器里的 shell 把括号和 `&` 原样传给 Redis。保留原来的认证、健康检查与键权限。见 [Redis ACL](https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/)。

已应用配置时可跳过重建。首次配置或修改 Redis 启动参数时，进入 [infra 目录](../../infra/) 执行下面的命令。先结束之前的浏览器练习连接，重建 Redis 会中断现有连接，准备好重新登录。

```bash
docker compose config --quiet
docker compose up --detach redis
docker compose ps
```

第一条校验配置，成功时通常没有输出。第二条按照新配置重建 Redis 并复用原数据卷，单独执行 restart 不会应用新的启动参数。等待 Redis 健康后再开始。[Compose 配置校验](https://docs.docker.com/reference/cli/docker/compose/config) · [应用服务配置](https://docs.docker.com/reference/cli/docker/compose/up)

### 1.2 终端 A 订阅

单独实验时先停止本地 API 和其他订阅者，以便观察 1 和 0。两个终端都在 `infra` 下。先运行下面的第一行进入容器，再在容器内输入余下两行。通过现有 secret 读取密码，无需复制密码到命令行。

```bash
docker compose exec redis sh
export REDISCLI_AUTH="$(cat /run/secrets/redis_password)"
redis-cli SUBSCRIBE huiyinli.notifications
```

看到 `subscribe`、频道名和 `1` 后保留终端。此处的 1 表示 A 当前订阅了一个频道。等待消息时不返回命令提示符，属于正常现象。

### 1.3 终端 B 发布

```bash
docker compose exec redis sh
export REDISCLI_AUTH="$(cat /run/secrets/redis_password)"
redis-cli PUBLISH huiyinli.notifications hello
```

如果只有 A 在订阅，B 返回 1，A 收到 `message`、频道名和 `hello`。在 A 按 Ctrl+C 结束订阅，在 B 再执行最后一行。没有其他订阅连接时会返回 0。重新订阅也收不到上次的 `hello`。在两个容器 shell 中用 `exit` 返回本机。这里尚未调用 PostgreSQL、RabbitMQ 或浏览器。

**第一轮在这里停一下。** 能解释为什么第一次返回 1、第二次返回 0，再继续第 2 节。如果有额外的订阅终端或 API，返回值会随之增加。测试完关闭订阅终端，后续 API 只处理符合约定的 JSON。

[Compose exec](https://docs.docker.com/reference/cli/docker/compose/exec) · [Redis CLI](https://redis.io/docs/latest/develop/tools/cli/) · [PUBLISH 返回值](https://redis.io/docs/latest/commands/publish/) · [Redis Pub/Sub 的投递语义](https://redis.io/docs/latest/develop/pubsub/)

## 2. 让 Hono 订阅频道

### 2.1 定义通知消息

[notification-channel.ts](../../services/api/src/lib/sse/notification-channel.ts) 是本课唯一新增的业务文件。先看订阅函数，再看第 3 节如何在消费者里调用发布函数。沿用当前 Bun、Zod 和 [runRedis](../../services/api/src/lib/redis.ts)，不安装新包。

```ts
import { z } from "zod";

import { runRedis } from "../redis";
import { sendToUser } from "./connections";

const channel = "huiyinli.notifications"; // 消费者和 API 约定使用同一个 Redis 频道

const notificationSchema = z.strictObject({
  receiverId: z.uuid(), // 仅用于在 API 进程内查找接收者
  notificationId: z.uuid(), // PostgreSQL 新增通知的 ID
  type: z.enum(["post.liked", "post.commented"]),
});

export async function publishNotification(notification: z.infer<typeof notificationSchema>) {
  const count = await runRedis((redis) => redis.publish(channel, JSON.stringify(notification)));
  if (count === undefined) {
    console.warn("通知已入库，实时提醒发布失败");
  } else {
    console.log("收到提醒的 Redis 订阅连接数", count); // 0 也表示发布命令成功
  }
}

export async function subscribeNotifications() {
  const subscriber = await runRedis((redis) => redis.duplicate()); // 订阅独占连接，原连接继续查会话
  if (!subscriber) {
    console.warn("通知订阅不可用，请检查 Redis 后重启 API");
    return;
  }

  try {
    await subscriber.subscribe(channel, (message) => {
      try {
        const { receiverId, notificationId, type } = notificationSchema.parse(JSON.parse(message));
        sendToUser(receiverId, { event: type, data: JSON.stringify({ notificationId }) });
      } catch {
        console.warn("已忽略无效的通知提醒"); // 不打印原始消息
      }
    });

    subscriber.onclose = () => {
      console.warn("通知订阅已断开，请检查 Redis 后重启 API");
    };
    console.log("已订阅通知频道", channel);
  } catch {
    subscriber.close();
    console.warn("订阅失败，请检查 Redis 服务和频道权限后重启 API");
  }
}
```

- API 进程只需要一个订阅者。用 `duplicate()` 建立独立的订阅连接，原有 Redis 客户端继续查会话和访问缓存。见 [Bun Redis](https://bun.com/docs/runtime/redis)。
- `receiverId` 指定哪位用户收到提醒。`notificationId` 识别新插入的通知。发送给浏览器的数据只保留通知 ID，SSE 事件名取自已经校验的 `type`。
- [06-05 的连接表](../../services/api/src/lib/sse/connections.ts) 仍由 API 进程维护。每条连接的发送函数会[复查原会话](../../services/api/src/routes/events.ts)。这里无需重建 Map 或为每个标签页订阅 Redis。

### 2.2 在入口启动一次

[services/api/src/index.ts](../../services/api/src/index.ts) 先完成订阅尝试，再将 Hono 应用交给 Bun。不要在 `GET /api/events` 内部重复订阅。

```ts
import { createApiApp } from "./app";
import { subscribeNotifications } from "./lib/sse/notification-channel";
import { createApiRuntime } from "./runtime";

const runtime = createApiRuntime();
const app = createApiApp(runtime);

await subscribeNotifications(); // API 启动时订阅一次，所有 SSE 连接共用

export default app;
```

从这里开始，下面的终端都在 [services/api 目录](../../services/api/) 执行。终端 A 如已运行当前 API 且已订阅成功，直接继续第 3 节。否则从这里启动 API。

```bash
bun run dev
```

等到 `已订阅通知频道 huiyinli.notifications`。当前 [API 开发脚本](../../services/api/package.json) 使用 `--watch`。如果仍在运行切换前的 `--hot` 进程，先停掉旧进程，再执行原来的 `bun run dev`。

### 2.3 保存源码后，旧标签页还能收到消息吗

![热更新与重启模式下的 SSE 连接](图解/06-06-SSE开发重载.png)

[时序图源码](图解/源码/06-06-SSE开发重载.mmd) · [Bun 监听模式](https://bun.com/docs/runtime/watch-mode) · [EventSource 的重连行为](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events#closing_event_streams)

[ISSUE-046](10-开发问题记录.md#issue-046bun-热更新导致重复订阅) 处理了 Redis 重复订阅。旧模式只保留了订阅客户端，模块级的[用户连接表](../../services/api/src/lib/sse/connections.ts) 会重新创建。旧标签页还在接收旧闭包发出的心跳，但新的 Redis 回调和已读路由找不到旧连接，见 [ISSUE-047](10-开发问题记录.md#issue-047热更新后旧标签页有心跳却收不到通知)。

切换到 `--watch` 后，旧进程退出时会释放 Redis 连接，新进程只在 [API 入口](../../services/api/src/index.ts) 订阅一次。[通知频道](../../services/api/src/lib/sse/notification-channel.ts) 无须再缓存上一次订阅。保留 `duplicate()` 创建独立连接、订阅失败时的关闭操作和意外断开告警。

| 启动方式       | 保存 API 导入的文件后，原来的标签页会怎样                                                 |
| -------------- | ----------------------------------------------------------------------------------------- |
| 原 `--hot`     | 实测心跳继续，没有收到下一次点赞和已读提示。新开的页面正常                                |
| 当前 `--watch` | 进程重启，旧流短暂断开。Chrome 自动重连后收到 ready，重新查到未读总数，随后能收到两类提示 |
| 不监听文件     | 进程和连接继续工作，源码修改需手动重启才生效。适合连续演示                                |

**复验时保留原标签页。** 按第 4 节建立连接后，给已导入的后端文件加一行注释并保存。等待同一页面再次输出 `ready`，再触发一次点赞或已读。只看心跳、Redis 订阅数或新页面都不足以判断旧页面是否正常。手动刷新页面会清除控制台注册的监听器，需要重新执行第 4 节的片段。

日常仍使用 `bun run dev`。需要无监听演示时，可直接在 `services/api` 下用 `bun --env-file=../../infra/.env src/index.ts` 运行同一入口，项目未增加其他脚本。切换模式时先停掉占用同一端口的进程。

Redis Pub/Sub 不重放断线期间的提醒。重连后用 `ready` 重新查询，不能依靠客户端逐条累加。普通断线交给 EventSource 重连，收到 `session.end` 时仍主动关闭。单独重启 Redis 不会触发文件监听，若订阅断开，需要重启 API 恢复订阅。

## 3. 通知首次入库后才发布

[scripts/consume-likes.ts](../../services/api/src/scripts/consume-likes.ts) 负责把保存和发布串在一起。[统一消费者](../../services/api/src/lib/rabbitmq/consumers/interaction.ts) 已经等待传入的函数执行完成，再处理 ACK。这里在原保存函数外多做一步，保持返回值和原有错误处理。

```ts
import { closeDatabase } from "@huiyinli/db";

import { consumeInteractions } from "../lib/rabbitmq/consumers/interaction";
import { publishNotification } from "../lib/sse/notification-channel";
import { createConsumerRuntime } from "../runtime";

try {
  const { notifications } = await createConsumerRuntime();
  const { stop, closed } = await consumeInteractions(async (event) => {
    const notificationId = await notifications.saveNotification(event); // 写库异常交给原消费者处理
    if (notificationId) {
      await publishNotification({
        receiverId: event.data.receiverId,
        notificationId,
        type: event.type,
      });
    }
    return notificationId; // 重投命中唯一约束时返回 null，原消费者照常 ACK
  }); // 保留原脚本入口，同时消费点赞和评论
  console.log("等待点赞和评论消息，按 Ctrl+C 停止");
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  await closed; // 订阅成功后保持运行，等待连接关闭和在途写入结束
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
} catch {
  console.error("消费启动失败，请检查 infra/.env、数据库、RabbitMQ 服务及路由配置");
  process.exitCode = 1;
} finally {
  // 该消费者独立运行，连接结束时再关闭本进程的数据库连接池
  await closeDatabase().catch(() => {
    process.exitCode = 1;
  });
}
```

| 执行结果                | 本次实时提醒                      | 正常消费时如何确认                         |
| ----------------------- | --------------------------------- | ------------------------------------------ |
| 新增成功                | 等待一次发布尝试                  | 返回通知 ID，原消费者 ACK                  |
| 重投命中唯一约束        | 不再发布                          | 返回 null，原消费者 ACK                    |
| 数据库抛错              | 不发布                            | 异常交给原消费者，关闭连接，未确认消息回队 |
| 新增后 Redis 没有订阅者 | 发布返回 0                        | 通知已保存，原消费者 ACK                   |
| 新增后 Redis 命令失败   | runRedis 返回 undefined，记录警告 | 通知已保存，原消费者 ACK                   |

本课选择让 PostgreSQL 保存通知，Redis 负责在线提示。通知已插入但消费者在发布前退出时，即使 RabbitMQ 重投，数据库也会将该消息识别为重复。丢失的提示需要通过重新查询补齐。Redis Pub/Sub 不重放，不能保证页面立即收到。浏览器保持在线时漏掉提示，须主动刷新或重新连接。不要为弥补这次提示反复插入同一条通知。见 [RabbitMQ 确认机制](https://www.rabbitmq.com/docs/confirms)。

## 4. 两个标签页验证全链路

1. 保持终端 A 的 API 运行。确认旧消费者已停止，它也可能取走同一队列里的消息。终端 B 不设置 `DEMO_PAUSE_BEFORE_ACK`，启动新消费者。

```bash
bun --env-file=../../infra/.env src/scripts/consume-likes.ts
```

2. 用 Chrome 打开[本机健康页](http://localhost:3000/api/health)，按 [06-04 登录练习](06-04-SSE实时消息推送.md#51-检查浏览器会话)登录小明。同一个浏览器再开一个同站点标签页，第二页无需重复登录。在两页控制台各执行一次下面的代码。可用独立的无痕窗口登录小红作为对照。

```javascript
window.demoEvents?.close();

(() => {
  const source = new EventSource("/api/events");
  window.demoEvents = source;

  async function refresh(event) {
    const response = await fetch("/api/notifications/unread");
    if (!response.ok) return console.log("查询失败", response.status);
    const result = await response.json();
    if (source.readyState === EventSource.OPEN) {
      console.log(event.type, "未读数", result.data.unreadCount);
    }
  }

  source.addEventListener("ready", refresh); // 首次连接和重连都重新查询
  source.addEventListener("post.liked", refresh);
  source.addEventListener("post.commented", refresh);
  source.addEventListener("notifications.read", refresh); // 保留已读同步
  source.addEventListener("session.end", () => source.close());
})();
```

3. 记下小明两页的初始未读数 N。等消费者打印等待消息的提示后，在终端 C 执行一次点赞。**这一步会在项目库真实新增一条通知**。每次重新运行生产者都会生成新的事件 ID。

```bash
bun --env-file=../../infra/.env src/scripts/publish-like.ts
```

4. 等两个标签页都显示 `post.liked` 和 N + 1 后，再发一次评论。

```bash
bun --env-file=../../infra/.env src/scripts/publish-comment.ts
```

5. 预期小明两页各显示一次 `post.commented` 和 N + 2，小红没有这两条提示。小明某页执行 `window.demoEvents.close()` 只关当前连接。可用 [06-01 通知列表](06-01-查询我的通知.md)核对通知 ID 和类型。完成后清理测试页的连接。

**如何定位问题**

| 现象                              | 先检查哪里                                                                            |
| --------------------------------- | ------------------------------------------------------------------------------------- |
| PING 成功但 SUBSCRIBE 返回 NOPERM | 核对第 1 节的频道选择器，以及 Redis 容器是否按新命令重建                              |
| 发布已确认，通知表没有变化        | 检查队列的消费者数、Ready 和 Unacked。发布确认只对应 RabbitMQ                         |
| 通知入库，订阅连接数为 0          | API 是否打印订阅成功，两个进程是否使用同一份环境配置和同一频道                        |
| 订阅数大于 0，页面没提示          | 关闭遗留的 redis-cli 订阅，核对浏览器登录的是接收者、小明的连接仍有效并已注册对应事件 |
| 断线重连后错过历史事件            | 检查 ready 是否重新查询未读数。历史内容用通知列表查询                                 |

## 5. 验证记录

**2026-12-30 · 已完成。** 项目 Redis 按新配置重建，沿用原数据卷。容器内实际订阅收到 hello，退出后发布返回 0，其他频道仍返回 NOPERM。当前开发 API 订阅后，发布探针返回 1。三个基础服务健康，项目队列没有待处理或未确认消息。项目库在检查前后均为 5 条通知、3 条未读。

使用工作区实际入口和脚本，在测试进程内将 PostgreSQL 和 RabbitMQ 的固定端口改指隔离容器。Redis 通过环境变量切换。使用 Bun 1.3.14、PostgreSQL 17、Redis 8、RabbitMQ 4、Chrome 验证，不在项目账号上发布互动或标记已读。

- 小明两个页面的未读数均为 0 → 1 → 2 → 1，依次对应连接、点赞、评论和已读。小红保持 0。关闭小明两页后再点赞，重新连接通过 ready 查到未读 2。SSE 载荷只包含匹配数据库记录的通知 ID，非法频道消息被忽略。
- ACK 前停止消费，首次出现一条未确认消息。重投后事件 ID 和通知 ID 均不变，计数 0 → 1 → 1，未再次发布，队列归零。
- 临时模拟数据库拒绝写入，消息回到 Ready，未发布提醒。恢复写入后该事件只新增一条通知。没有 API 订阅者、消费端缺 Redis 配置、Redis 服务中途停止三种情况下，已写入通知均正常 ACK。
- API 启动时 Redis 已停止，基础健康接口返回 200，Redis 健康接口返回 503。Redis 恢复后重新启动 API 才会恢复订阅。移除旧热更新逻辑后，隔离复验中重启前后发布都返回 1。Chrome 原页面自动重连并重新查询，随后新旧页面都收到一次点赞和一次已读提示。
- 原有 14 个接口和未知路径的基础请求对照通过，忽略动态时间戳。源码类型检查、Oxlint 和 Oxfmt 通过。完整类型检查仍有 [ISSUE-036](10-开发问题记录.md#issue-036api-完整类型检查遇到-drizzle-声明错误) 记录的三条第三方声明错误。

下一步学习 [06-07 TanStack Query 与统一请求](06-07-Query与统一请求.md)，先在健康检查上分清 HTTP 请求和查询缓存，再接入登录会话与未读数。
