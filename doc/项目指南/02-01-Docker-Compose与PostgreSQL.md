# 02-01 回音里｜用 Docker Compose 启动 PostgreSQL

[项目目录](README.md) · [工程与工具](02-工程与工具.md) · [数据库与业务接口](04-业务接口与Redis.md) · [V1 进度](08-V1开发与验收.md)

> **复习已有项目**　以下是只启动 PostgreSQL 时的第一版配置。[当前 compose.yaml](../../infra/compose.yaml) 还包含 Redis 和 RabbitMQ。新克隆的仓库先按[变量清单](README.md#运行当前仓库)填写 `infra/.env`，保留完整 Compose 配置，从第 3 节开始验证。

```text
回音里社区/
└── infra/
    ├── .env           # 新增，本机密码，Git 已忽略
    └── compose.yaml   # 新增，定义数据库服务、端口、健康检查和数据卷
```

**本课目标**　在 Docker 容器里用自带的 `psql` 连接回音里的数据库，执行 `SELECT 1;` 并得到 1。Mac 只需要运行 Docker 和 Compose，无需另装 PostgreSQL。

**状态**　2026-12-22，已完成容器启动和容器内查询。下一课学习 [Hono 连接 PostgreSQL](04-01-Hono与PostgreSQL.md)，验证本机应用经 `127.0.0.1:5434` 连接数据库并执行 SQL。

## 1. 先看清本机和容器

![本课在容器内通过套接字查库，下一课由本机 Hono 经过 5434 端口连接同一数据库](图解/02-01-PostgreSQL.png)

[Mermaid 源码](图解/源码/02-01-PostgreSQL.mmd)

PostgreSQL 采用[客户端与服务端架构](https://www.postgresql.org/docs/17/tutorial-arch.html)。服务端程序 `postgres` 负责执行 SQL、读写数据。命令行客户端 `psql` 负责发送 SQL、显示结果。`postgres:17-alpine` 镜像同时提供这两个程序。容器运行服务端，命名卷保存数据库文件。

这台 Mac 的 Homebrew 也装有 PostgreSQL 15.17，检查时本机服务未运行。直接在 Mac 终端执行 `psql --version` 显示的是本机客户端版本。要知道连上的服务端版本，在连接后执行 `SHOW server_version;`。本项目的容器内实测为 17.10。

检查时本机 `5432` 和 `5433` 已有其他 PostgreSQL 容器，`5434` 空闲。端口映射写成 `127.0.0.1:5434:5432`，三个部分依次为本机回环地址、本机端口和容器端口。只向本机发布该端口，保留现有容器。参见 [Docker 端口发布](https://docs.docker.com/engine/network/port-publishing/) 和 [Compose 网络](https://docs.docker.com/compose/how-tos/networking/)。

| 谁发起连接                          | 连接方式                                             |
| ----------------------------------- | ---------------------------------------------------- |
| 本课，容器内的 `psql`               | 容器内的 Unix 套接字，无需使用 Mac 端口              |
| 下一课，本机 Hono                   | TCP 连接 `127.0.0.1:5434`，由 Docker 转到容器的 5432 |
| 将来，同一 Compose 网络内的其他服务 | TCP 连接 `postgres:5432`                             |

## 2. 手动创建两个文件

在仓库根目录用编辑器新建 `infra/`，再创建下面两个文件。它们都由你手写。以下是结合本机环境的项目配置，本课不需要 Dockerfile。

### infra/.env

将单引号中间填入你自己生成的本地开发密码。使用不含单引号的随机值，避免复用其他服务的密码。不要把密码发到聊天或提交到 Git。

```dotenv
POSTGRES_PASSWORD=''
```

根目录的 `.gitignore` 已覆盖 `infra/.env`。本例用 [Compose 插值](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/) 把密码传给容器。变量缺失或为空时，`:` 和 `?` 组成的必填检查会终止解析。终端若已导出同名变量，其值会优先于文件。

### infra/compose.yaml

使用空格缩进。以下内容可以整体复制，保留 `$` 和 `$$` 的区别。

```yaml
name: huiyinli # 固定项目名，把容器、网络和卷与其他项目分开

services:
  postgres: # Compose 服务名
    image: postgres:17-alpine # 使用本机已有的 PostgreSQL 17 镜像
    environment:
      POSTGRES_USER: huiyinli # 首次初始化时创建的本地管理员
      POSTGRES_DB: huiyinli # 首次初始化时创建的数据库
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?请先在 infra/.env 中填写数据库密码}
    ports:
      - "127.0.0.1:5434:5432" # 本机地址:本机端口:容器端口
    volumes:
      - postgres_data:/var/lib/postgresql/data # PostgreSQL 17 的数据目录
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U $${POSTGRES_USER} -d $${POSTGRES_DB}"]
      interval: 5s # 每隔 5 秒检查一次
      timeout: 3s # 单次检查的超时
      retries: 10 # 连续失败 10 次后标记为不健康

volumes:
  postgres_data: # 声明上面引用的命名卷
```

- [顶层 name](https://docs.docker.com/reference/compose-file/version-and-name/) 固定 Compose 项目名。运行目录叫 `infra`，用 `huiyinli` 更容易区分本机的多个项目。无需写旧的 `version` 字段。
- [PostgreSQL 官方镜像](https://hub.docker.com/_/postgres) 在空数据目录首次启动时创建管理员和数据库。这里用同一个名字方便本地练习。该角色有超级用户权限，只用于本地练习。已经初始化的卷不会因为修改 `.env` 而自动重设密码。
- [命名卷](https://docs.docker.com/reference/compose-file/volumes/) 在底部声明，在服务中挂载。这里采用 PostgreSQL 17 对应的 `/var/lib/postgresql/data`。如果以后换到 18 或更高版本，先核对官方镜像的数据目录与升级说明。
- [健康检查](https://docs.docker.com/compose/how-tos/startup-order/) 中的 `$$` 让 Compose 保留美元符号，容器里的 shell 再读取用户名和库名。[`pg_isready`](https://www.postgresql.org/docs/17/app-pg-isready.html) 检查服务能否接受连接，后续还要从 Mac 端验证端口和登录。

## 3. 校验、启动、查看状态

**以下终端命令都在 `infra/` 目录执行**。可以在编辑器里对该目录打开终端。逐条执行，前一步失败时先查看报错。

```bash
docker compose config --quiet
docker compose up --wait
docker compose ps
```

1. [config --quiet](https://docs.docker.com/reference/cli/docker/compose/config/) 只校验配置，成功时通常没有输出。普通 `config` 会展开变量，避免分享可能含密码的输出。
2. [up --wait](https://docs.docker.com/reference/cli/docker/compose/up/) 创建或启动服务，等待健康检查通过后返回，容器继续运行。
3. [ps](https://docs.docker.com/reference/cli/docker/compose/ps/) 中查找服务 `postgres`，状态应包含 `healthy`，端口应显示 `127.0.0.1:5434->5432/tcp`。

## 4. 在容器里执行第一条查询

在 Mac 终端的 `infra/` 目录执行这一行。命令从 Mac 发出，[docker compose exec](https://docs.docker.com/reference/cli/docker/compose/exec/) 会在已运行的服务容器中启动 [psql](https://www.postgresql.org/docs/17/app-psql.html)。

```bash
docker compose exec postgres psql -U huiyinli -d huiyinli
```

`postgres` 对应 `compose.yaml` 中的服务名。`-U` 指定数据库用户，`-d` 指定数据库名。本项目把两者都设为 `huiyinli`。

看到 `huiyinli=#` 后，先输入 `\conninfo` 并回车。输出中的 `via socket` 表示这次通过容器内的 Unix 套接字连接。接着逐条执行下面的 SQL。

```sql
SELECT 1; -- 返回 1，验证能执行查询
SELECT current_database(), current_user; -- 核对连接目标，两个值都应为 huiyinli
SHOW server_version; -- 查看正在执行 SQL 的服务端版本
SHOW port; -- 查看数据库配置的端口，本项目为 5432
```

输入 `\q` 回车退出客户端，数据库仍在后台运行。第 4 节无需在 Mac 上启动数据库，也不依赖本机的 `psql`。

**为什么之前的端口查询会显示空值？**　[`inet_server_port()`](https://www.postgresql.org/docs/17/functions-info.html) 返回本次连接使用的服务端 IP 端口。通过 Unix 套接字连接时，它返回 `NULL`，psql 默认将其显示为空白。[`SHOW port;`](https://www.postgresql.org/docs/17/sql-show.html) 读取数据库的端口配置，两种连接方式下都能使用。

**本课验证到哪里？**　容器内查询成功说明数据库可以执行 SQL。这条连接没有经过 Mac 的 `5434`，也没有验证外部连接所需的密码。下一课用本机 Hono 通过 TCP 验证这两项。如果自行使用 Mac 上已有的客户端，连接同一个 `127.0.0.1:5434` 即可。

## 5. 停止与排查

- 继续学习 Hono 时可以让数据库保持运行。需要暂停时，在 `infra/` 执行 [docker compose stop](https://docs.docker.com/reference/cli/docker/compose/stop/)，下次执行 `docker compose up --wait`。普通 [docker compose down](https://docs.docker.com/reference/cli/docker/compose/down/) 会移除项目容器和网络，默认保留命名卷。不要加删除卷的选项，避免丢失数据。
- 报 `no configuration file provided: not found` 时，先在终端用 `pwd` 和 `ls -a` 核对目录和文件名。未指定文件时，Compose 会从当前目录向上查找[约定名称的配置文件](https://docs.docker.com/reference/cli/docker/compose/)。本项目使用 `infra/compose.yaml`。如果手误写成 `composr.yaml`，只需更正文件名，再在 `infra/` 执行 `docker compose config --quiet`。
- 报缺少密码时，检查文件名 `.env`、变量名和引号中间是否有值。只分享脱敏报错。
- 报端口占用时，保留其他容器。换一个空闲的本机端口，并同步修改本机应用的连接地址。容器端口仍为 5432。
- 容器内能查库但本机应用登录失败时，先核对访问的是 5434，再核对首次初始化时的密码以及终端是否覆盖了同名变量。不要为排查密码问题直接删卷。

## 6. 验收记录

- 2026-12-21，已在临时目录核对配置。缺失和空密码均会被拒绝。提供临时值后校验通过，端口与命名卷解析符合预期。Docker 只做了启动预演，未创建项目容器或卷。
- [x] 2026-12-22，项目文件更名为 `infra/compose.yaml` 后，`docker compose config --quiet` 静默返回 0。已核对端口映射、数据卷和健康检查配置，[ISSUE-020](10-开发问题记录.md) 已关闭。
- [x] 2026-12-22，项目的 `docker compose ps` 显示 `huiyinli-postgres-1` 为 `healthy`，端口为 `127.0.0.1:5434->5432/tcp`。
- [x] 2026-12-22，容器内 `psql` 通过 Unix 套接字连接成功。`SELECT 1;` 返回 1，库名和用户均为 `huiyinli`，服务端为 17.10，配置端口为 5432。
- [x] 2026-12-22，[本机 Hono 经映射端口连接并查询](04-01-Hono与PostgreSQL.md)已通过。`/api/health/db` 返回 200 和 `healthy`，原来的 `/api/health` 仍只报告接口状态。
