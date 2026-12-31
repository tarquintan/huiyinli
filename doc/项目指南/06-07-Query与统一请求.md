# 06-07 回音里｜TanStack Query 接入与统一请求封装

[项目目录](README.md) · [上一课，实时通知联动](06-06-RabbitMQ与Redis及SSE联动.md) · [Shell 与 TanStack](03-微前端与TanStack.md#当前-shell-与路径别名) · [V1 进度](08-V1开发与验收.md#当前进度)

**2026-12-30 · 已完成。** [Shell](../../apps/shell/package.json) 已使用 `@tanstack/react-query` 5.108.9。健康检查通过 [api-client.ts](../../apps/shell/src/lib/api-client.ts) 请求 JSON。原来的 QueryClient、Provider 和缓存策略保持不变。复验时可以直接看[第 5 节](#5-自己验收)。

```text
apps/shell/src/
├── lib/
│   └── api-client.ts        # 新增，统一发起请求、检查 HTTP 状态、解析 JSON
└── request/
    └── health/
        └── records.ts       # 修改，用公共请求函数获取并校验健康数据
```

## 1. 先观察两次调用为什么只用一份数据

在[服务状态页](http://localhost:5173/health)打开浏览器 Network 面板，筛选 `/api/health`。页面稳定后清空记录，点击一次「刷新数据」。观察请求数量和服务器时间。如果本地服务还没启动，在 [services/api](../../services/api/) 和 [apps/shell](../../apps/shell/) 的两个终端分别执行项目已有的 `bun run dev`。这个接口只检查 Hono 本身，无需为了本课启动消费者。

[HealthPage](../../apps/shell/src/components/health/health-page.tsx) 调用 `useHealth()` 以显示服务状态。有数据时才挂载 [ServerTime](../../apps/shell/src/components/health/status/server-time.tsx)，后者再次调用同一个 Hook 读取时间。两次调用在同一个 QueryClient 中订阅同一条 `["health"]` 缓存。第二个组件挂载时，刚查到的数据仍然新鲜。点击一次刷新，两处都能拿到同一份新结果。

| 按顺序打开                                                                                                                    | 这一层负责什么                                                               |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| [query-client.ts](../../apps/shell/src/lib/query-client.ts)                                                                   | 模块中创建一次 QueryClient，路由切换时复用缓存                               |
| [app-providers.tsx](../../apps/shell/src/components/providers/app-providers.tsx) 和 [main.tsx](../../apps/shell/src/main.tsx) | 将同一个客户端提供给路由中的组件，保留现有 Jotai 和主题 Provider             |
| [use-health.ts](../../apps/shell/src/hooks/use-health.ts)                                                                     | 用 `useQuery(healthOptions())` 订阅数据、加载状态、错误和刷新方法            |
| [query-keys.ts](../../apps/shell/src/request/health/query-keys.ts)                                                            | 定义缓存键，Query 用键识别一份数据                                           |
| [request/health/index.ts](../../apps/shell/src/request/health/index.ts)                                                       | 用 `queryOptions` 组织缓存键、查询函数和刷新规则。调用配置函数本身不会发请求 |
| [records.ts](../../apps/shell/src/request/health/records.ts)                                                                  | 使用公共函数获取健康响应，校验服务状态、名称和时间戳                         |

公共请求层见 [api-client.ts](../../apps/shell/src/lib/api-client.ts)，负责把选项传给 fetch、检查 HTTP 状态和解析 JSON。

### 缓存和刷新

- `staleTime: 30_000` 让成功结果在 30 秒内保持新鲜。通过站内导航切换到「首页」，再点击「服务状态」回来，通常直接读缓存。用浏览器整页刷新会重新创建内存缓存。
- 30 秒到了只会把这份数据视为过期。再次挂载、窗口重新获得焦点等条件可以触发后台请求。这里没有配置每 30 秒轮询。点击「刷新数据」会直接执行 `refetch()`。
- `gcTime: 300_000` 从最后一个订阅者离开后开始计时。5 分钟内无人再次使用，缓存才会被回收。
- `retry: false` 只针对这一条健康检查，便于一次点击观察一次结果。请求失败后仍可手动重试。

[Query Options](https://tanstack.com/query/v5/docs/framework/react/guides/query-options) · [缓存示例](https://tanstack.com/query/latest/docs/framework/react/guides/caching) · [默认刷新行为](https://tanstack.com/query/latest/docs/framework/react/guides/important-defaults)

## 2. 抽出公共 JSON 请求

> 本节保留 06-07 的首次实现。当前错误处理见 [06-08 的请求封装](06-08-登录表单与Mutation.md#21-让页面读到后端提示)，复习时请保留新版代码。

[api-client.ts](../../apps/shell/src/lib/api-client.ts) 使用浏览器自带的 fetch，沿用 [Vite 的 /api 代理](../../apps/shell/vite.config.ts)。

```ts
export async function requestJson<T>(
  path: string, // 例如 /api/health
  options?: RequestInit, // 透传 fetch 的选项，包括 signal
): Promise<T> {
  const response = await fetch(path, options);

  if (!response.ok) {
    throw new Error(`请求失败：${response.status}`); // HTTP 状态异常
  }

  return response.json(); // 解析 JSON 响应，保留接口返回的完整结构
}
```

`RequestInit` 是浏览器为 fetch 第二个参数提供的类型。当前调用方只传 `signal`，让 Query 取消查询时能够中止网络请求。HTTP 失败先抛错，因此代理返回 502 和 HTML 时，页面仍能显示状态码。网络错误、请求取消以及成功响应中的 JSON 解析错误都会继续传递给调用者。

`T` 告诉 TypeScript 预期的返回类型。它不会检查服务端实际发来的数据。这个函数只用于成功时有 JSON 正文的请求。SSE 继续用 EventSource。

[查询函数的错误处理](https://tanstack.com/query/v5/docs/framework/react/guides/query-functions) · [Query 取消请求](https://tanstack.com/query/v5/docs/framework/react/guides/query-cancellation) · [MDN Fetch](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch)

## 3. 让健康检查使用公共函数

[request/health/records.ts](../../apps/shell/src/request/health/records.ts) 保持 `getHealth(signal)` 和返回类型不变。原先的两条 HTTP 注释随逻辑移动到了公共函数。

```ts
import { requestJson } from "@/lib/api-client";

export interface HealthResponse {
  success: boolean; // 请求是否成功
  name: string; // 服务名称
  status: string; // 服务运行状态
  timestamp: number; // 服务器时间戳
}

export async function getHealth(
  signal?: AbortSignal, // 接收 TanStack Query 提供的取消信号
): Promise<HealthResponse> {
  const result = await requestJson<HealthResponse>("/api/health", {
    signal, // 请求取消时，Fetch 也会停止
  });

  if (
    result?.success !== true ||
    result.status !== "healthy" ||
    typeof result.name !== "string" ||
    !Number.isFinite(result.timestamp)
  ) {
    throw new Error("服务状态异常"); // 业务状态异常
  }

  return result; // 返回数据，由 TanStack Query 接管缓存
}
```

这里保留了 `success`、`status` 判断，同时检查名称和时间戳。比如响应是 200 且状态正常，但时间戳是字符串，页面应该显示错误提示，避免用错误的结果覆盖缓存。

**为什么保留完整响应？** [健康接口](../../services/api/src/routes/health.ts) 的字段在最外层。[业务接口的 ok 函数](../../services/api/src/lib/response.ts) 把结果放进 `data`。如果公共函数一律返回 `result.data`，健康检查就会得到 undefined。

| 请求                            | 应该从哪里读取数据                                |
| ------------------------------- | ------------------------------------------------- |
| `GET /api/health`               | `result.name`、`result.timestamp`                 |
| `GET /api/notifications/unread` | `result.data.unreadCount`，后续接入               |
| `GET /api/events`               | 浏览器持续监听事件，事件流不交给 requestJson 解析 |

还有两种容易混淆的 data。业务响应里的 `data` 是 Hono 规定的字段。组件从 `useHealth()` 解构的 `data` 是 Query 保存的查询函数返回值，也就是整个 HealthResponse。06-07 阶段 HTTP 错误只显示状态码。06-08 起优先展示后端返回的非空 message，解析不到提示时继续使用状态码。

## 4. 看懂成功、失败与取消

![健康页共享查询与统一 JSON 请求的时序图](图解/06-07-健康查询与请求封装.png)

[时序图源码](图解/源码/06-07-健康查询与请求封装.mmd)

| 页面现象                   | 现有代码如何处理                                                             |
| -------------------------- | ---------------------------------------------------------------------------- |
| 首次查询，尚无缓存         | `isPending` 为真，显示「正在连接服务...」                                    |
| 首次失败                   | `error` 存在但没有 `data`，显示错误和「重新连接」                            |
| 带着旧数据手动刷新         | `isFetching` 为真，旧内容保留，按钮显示「刷新中...」                         |
| 后台刷新失败               | `error` 和上一次的 `data` 可以同时存在，显示「刷新失败，当前为上次数据」     |
| 查询期间最后一个订阅者离开 | `queryFn` 的 signal 经 getHealth、requestJson 传到 fetch，可中止未完成的请求 |

开发环境有 [StrictMode](../../apps/shell/src/main.tsx)。首次挂载可能产生一条取消记录和一条成功记录。先等页面稳定，再单击一次刷新来观察共享查询，详见[首次出现两条 health 记录的原因](03-微前端与TanStack.md#为什么开发环境有两条-health-记录)。

## 5. 自己验收

- [x] 进入 `/health`，能够显示「回音里社区」、在线状态和可读的服务器时间。
- [x] 清空 Network 记录，点击一次刷新，只新增一次健康请求，服务器时间更新。
- [x] 在 30 秒内通过站内链接去首页再回来，确认没有因为第二次挂载又发一次请求。
- [x] 可选练习。对健康请求启用浏览器的请求阻止，保留当前页面并点击刷新。应保留旧时间并出现失败提示。解除阻止，再点击「重试刷新」。不要用全局离线模拟这个分支，Query 可能暂停发送。
- [x] 可选练习。模拟慢网，点击刷新后立即切换回首页。观察未完成请求是否被取消，练习结束后恢复网络设置。

**2026-12-30 · 项目验收已完成。** 使用工作区源码执行 Shell 构建、Oxlint 和 Oxfmt，均通过。未改动依赖或服务端接口。

- Chrome 通过 Vite 代理连接项目 Hono 健康接口，两端都使用临时本机端口。开发模式首屏出现一次取消、一次 200，单击刷新只增加一次请求。阻止刷新请求时仍显示上次的时间，解除阻止后重试成功。
- Shell 生产构建使用 Hono 响应样本和可控的本机响应。首次进入后在 30 秒内切回页面，总计只发一次请求。首次收到 502 HTML 时显示 HTTP 状态，刷新失败时保留旧数据。200 但状态异常或时间戳类型错误时，显示「服务状态异常」。慢请求中切回首页后，最后一位订阅者离开，网络请求被取消。
- 26 次内存模拟调用验证了请求选项、取消信号、顶层与嵌套 JSON、错误状态和解析失败。没有向仓库加入测试脚本。

下一课 [06-08 TanStack Form 登录表单与 useMutation](06-08-登录表单与Mutation.md) 已在登录时提交 JSON，并保留后端允许公开的错误提示。
