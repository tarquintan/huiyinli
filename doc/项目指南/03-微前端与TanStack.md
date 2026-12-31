# 03 回音里｜微前端与 TanStack 分工

> **当前实现**　[Shell](../../apps/shell/package.json) 已接入 Router、Query、Form、Jotai 和共享 UI。[06-08 TanStack Form 登录表单与 useMutation](06-08-登录表单与Mutation.md) 已完成，注册页仍为占位页。Table 和远程子应用留待后续。下方的 App 与 queries 示例记录初学时的步骤。已有项目请看[当前文件和请求流程](#当前-shell-与路径别名)。

## 把每个库用在合适的页面

| 工具    | npm 包                  | 第一项练习                           |
| ------- | ----------------------- | ------------------------------------ |
| Router  | @tanstack/react-router  | 登录守卫、动态 ID、通知筛选参数      |
| Query   | @tanstack/react-query   | 分页获取动态、提交点赞后刷新详情     |
| Form    | @tanstack/react-form    | 登录、注册、发帖、评论、资料编辑     |
| Table   | @tanstack/react-table   | 通知中心的列、行选择、排序和分页     |
| Virtual | @tanstack/react-virtual | V2 聊天记录变长后，按可视范围渲染    |
| Jotai   | jotai                   | 主题、侧栏、SSE 连接状态、新动态提示 |
| Zod     | zod                     | 表单字段、URL 参数、接口与消息校验   |

React + Vite 作为基础，Tailwind CSS 和 shadcn/ui 负责外观。Table 提供表格逻辑，表头、行、复选框等由 UI 组件渲染。

## 第一次练习：把健康检查迁移到 TanStack Query

Shell 当前已安装此依赖。继续学习 [06-07 TanStack Query 与统一请求](06-07-Query与统一请求.md) 时跳过安装。首次搭建才需要在 apps/shell 内按 [官方安装指南](https://tanstack.com/query/latest/docs/framework/react/installation) 执行。依赖归 Shell 管理。

```bash
bun add @tanstack/react-query
```

第一次练习在 `main.tsx` 顶层创建 QueryClient，并在 `src/api/health.ts` 定义请求。当前实例位于 [lib/query-client.ts](../../apps/shell/src/lib/query-client.ts)，[records.ts](../../apps/shell/src/request/health/records.ts) 调用 [api-client.ts](../../apps/shell/src/lib/api-client.ts)，再验证健康数据。

## 第二次练习：两个组件共用一次健康检查

第二次练习曾将查询逻辑集中到 `queries/health.ts`。现已分为 [query-keys.ts](../../apps/shell/src/request/health/query-keys.ts)、[查询选项](../../apps/shell/src/request/health/index.ts)和 [use-health.ts](../../apps/shell/src/hooks/use-health.ts)。

```ts
import { queryOptions, useQuery } from "@tanstack/react-query";

import { getHealth } from "../api/health";

const healthKey = ["health"] as const; // 保持原缓存键不变

export function healthOptions() {
  return queryOptions({
    queryKey: healthKey,
    queryFn: ({ signal }) => getHealth(signal), // 将取消信号传给 fetch
    staleTime: 30_000, // 30 秒内保持新鲜
    gcTime: 300_000, // 无订阅者后保留 5 分钟
    retry: false, // 便于观察手动重连
  });
}

export function useHealth() {
  return useQuery(healthOptions()); // 让组件订阅同一条缓存
}
```

App.tsx 只导入 useHealth，保留加载、失败和刷新逻辑。

```tsx
import { useHealth } from "./queries/health"; // 文件顶部

// 放在 App 组件内，替换原来的 useQuery 配置块
const { data, error, isPending, isFetching, refetch } = useHealth();
```

App.tsx 顶层的 ServerTime 独立订阅查询，App 在 main 中渲染 `<ServerTime />`，无需传入时间戳。

```tsx
function ServerTime() {
  const { data } = useHealth(); // 与 App 使用相同的 QueryClient 和查询键
  if (!data) return null;
  return <p>服务器时间：{new Date(data.timestamp).toLocaleString()}</p>;
}
```

2026-12-19 浏览器实测：点一次刷新只发送一个新请求，ServerTime 随响应更新时间。模拟 502 时保留旧时间并提示刷新失败，恢复后可再次刷新。首次加载失败后也能重新连接。

验收时先确认 3000 和 5173 的 /api/health 都返回 200。页面稳定后清空 Network，点一次刷新，检查只有一次新的健康请求，且 ServerTime 同步更新时间。开发版整页刷新会重新挂载应用，与按钮触发的 refetch 分开观察。网络恢复后，若首次请求失败，点「重新连接」。

### 为什么开发环境有两条 health 记录？

本项目开启 [StrictMode](https://react.dev/reference/react/StrictMode)。开发版首次挂载会额外清理、重建订阅。getHealth 经 requestJson 将 [查询取消信号](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation) 传给 fetch，最后一个订阅消失时，未完成的请求被取消，重新订阅后再次发起请求。首次加载时 App 还在显示等待提示，ServerTime 尚未挂载。

实测浏览器首次打开和整页刷新均为一次 net::ERR_ABORTED 加一次 200。页面稳定后点一次「刷新数据」只有一次 200，生产构建预览首屏也只有一次请求。若两条都返回 200，需另查触发来源。浏览器取消不代表服务端一定未收到请求。

参考 [Query Options](https://tanstack.com/query/latest/docs/framework/react/guides/query-options) · [Query Keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys)

## Router 第一课

[文件路由与公共布局](03-01-TanStack-Router入门.md) 先在 Shell 练习 / 和 /health。下表记录后续微前端的页面归属。

[第二课：嵌套路由与布局](03-02-嵌套路由与布局.md) 练习 /settings 及其个人资料子页面，观察不同层级的布局状态。

[第三课：无路径布局与组件分层](03-03-无路径布局与组件分层.md) 已将页面、布局和可复用组件移出路由目录。社区导航由 CommunityLayout 持有，账号页由 AuthLayout 提供独立布局。

## 目录约定

组件文件用 kebab-case，导出组件用 PascalCase。目录式 routes/ 只承载路由声明、参数、数据预加载和守卫。组件放在路由树外，不在 routes/ 下另建 -components、-hooks 或 -schemas。

### 当前 Shell 与路径别名

[业务组件](../../apps/shell/src/components/) 分为 auth、core、health、home、settings 和 providers。[AppProviders](../../apps/shell/src/components/providers/app-providers.tsx) 组合全局 Provider。原来的 pages、layouts、api、queries 已移除，路由仍有六个页面。

![健康检查的目录与调用关系](图解/03-健康检查调用.png)

[流程图源码](图解/源码/03-健康检查调用.mmd) · [06-07 健康查询与统一 JSON 请求时序图](06-07-Query与统一请求.md#4-看懂成功失败与取消)

在 apps/shell 下，Vite 的 resolve.alias 用 fileURLToPath 和 import.meta.url 解析 src 的绝对路径。tsconfig.app.json 与 tsconfig.json 用 paths 将 `@/*` 映射到 `./src/*`。导入本应用模块时写成：

```ts
import { useHealth } from "@/hooks/use-health"; // 健康检查 Hook
import { healthOptions } from "@/request/health"; // 复用查询配置
```

`@/` 只解析 Shell 内部文件。共享组件通过 [@huiyinli/ui](../../packages/ui/package.json) 的子路径导入。插件生成的 [routeTree.gen.ts](../../apps/shell/src/routeTree.gen.ts) 保留相对导入。

参考 [Vite resolve.alias](https://vite.dev/config/shared-options#resolve-alias) · [TypeScript paths](https://www.typescriptlang.org/tsconfig/paths.html)

### 按功能组织 Shell（包含后续规划）

以下展示现有模块和未来扩展。未实现的模块按需创建。

```text
apps/shell/src/
├── assets/
│   ├── fonts/
│   ├── icons/
│   └── images/
├── atoms/
│   ├── chat/
│   │   └── active-room.ts
│   ├── feed/
│   │   └── new-post-count.ts
│   ├── notification/
│   │   └── connection.ts
│   ├── app-header.ts
│   ├── media-query.ts
│   ├── session.ts
│   └── theme.ts
├── components/
│   ├── auth/
│   │   ├── fields/
│   │   ├── login/
│   │   │   └── login-page.tsx
│   │   ├── register/
│   │   │   └── register-page.tsx
│   │   ├── password/
│   │   └── shell/
│   │       └── auth-layout.tsx
│   ├── core/
│   │   ├── actions/
│   │   │   └── theme-switcher.tsx
│   │   ├── content/
│   │   ├── data-table/
│   │   ├── data-visualization/
│   │   ├── feedback/
│   │   ├── filters/
│   │   ├── forms/
│   │   ├── icons/
│   │   ├── navigation/
│   │   │   └── community-nav.tsx
│   │   ├── overlays/
│   │   └── shell/
│   │       ├── community-layout.tsx
│   │       └── root-layout.tsx
│   ├── chat/
│   │   ├── composer/
│   │   ├── message/
│   │   └── room/
│   ├── feed/
│   │   ├── comment/
│   │   │   ├── editor/
│   │   │   └── list/
│   │   ├── post/
│   │   │   ├── actions/
│   │   │   ├── card/
│   │   │   ├── detail/
│   │   │   └── editor/
│   │   ├── ranking/
│   │   └── timeline/
│   ├── health/
│   │   ├── status/
│   │   │   └── server-time.tsx
│   │   └── health-page.tsx
│   ├── home/
│   │   ├── widgets/
│   │   └── home-page.tsx
│   ├── providers/
│   │   ├── app-providers.tsx
│   │   └── theme-provider.tsx
│   ├── notification/
│   │   ├── center/
│   │   ├── dropdown/
│   │   └── inbox/
│   ├── settings/
│   │   ├── overview/
│   │   │   └── settings-overview.tsx
│   │   ├── preferences/
│   │   ├── profile/
│   │   │   └── profile-page.tsx
│   │   ├── security/
│   │   └── shell/
│   │       └── settings-layout.tsx
│   └── shared/
│       ├── avatar/
│       ├── time/
│       └── user/
├── constants/
│   ├── route.ts
│   └── route-visibility.ts
├── hooks/
│   ├── auth/
│   │   ├── use-login.ts
│   │   └── use-register.ts
│   ├── chat/
│   │   └── use-chat-socket.ts
│   ├── feed/
│   │   ├── comments/
│   │   │   └── use-comments.ts
│   │   └── posts/
│   │       ├── use-posts.ts
│   │       └── use-publish-post.ts
│   ├── notification/
│   │   └── use-notification-stream.ts
│   ├── use-health.ts
│   ├── use-media-query.ts
│   ├── use-theme.ts
│   └── use-websocket.ts
├── lib/
│   ├── auth/
│   ├── navigation/
│   ├── realtime/
│   ├── api-client.ts
│   ├── api-error.ts
│   ├── date-time.ts
│   ├── query-client.ts
│   └── router.ts
├── request/
│   ├── auth/
│   │   ├── index.ts
│   │   ├── query-keys.ts
│   │   └── records.ts
│   ├── chat/
│   │   └── messages/
│   │       ├── index.ts
│   │       ├── query-keys.ts
│   │       └── records.ts
│   ├── feed/
│   │   ├── comments/
│   │   │   ├── index.ts
│   │   │   ├── query-keys.ts
│   │   │   └── records.ts
│   │   └── posts/
│   │       ├── index.ts
│   │       ├── query-keys.ts
│   │       └── records.ts
│   ├── health/
│   │   ├── index.ts
│   │   ├── query-keys.ts
│   │   └── records.ts
│   ├── notification/
│   │   ├── index.ts
│   │   ├── query-keys.ts
│   │   └── records.ts
│   └── user/
│       ├── index.ts
│       ├── query-keys.ts
│       └── records.ts
├── routes/
│   ├── __root.tsx
│   ├── _auth/
│   │   ├── route.tsx
│   │   ├── login/
│   │   │   └── index.tsx
│   │   └── register/
│   │       └── index.tsx
│   └── _community/
│       ├── route.tsx
│       ├── index.tsx
│       ├── health/
│       │   └── index.tsx
│       ├── posts/
│       │   ├── index.tsx
│       │   └── $postId/
│       │       ├── index.tsx
│       │       └── edit.tsx
│       ├── settings/
│       │   ├── route.tsx
│       │   ├── index.tsx
│       │   └── profile/
│       │       └── index.tsx
│       ├── chat/
│       │   └── index.tsx
│       ├── notifications/
│       │   └── index.tsx
│       └── users/
│           └── $userId/
│               └── index.tsx
├── main.tsx
└── routeTree.gen.ts
```

#### 归属和命名

- 组件按业务和子功能归档，应用框架放 core/shell，shadcn/ui 基础控件放 packages/ui，应用层组合控件按能力放 core，跨业务展示放 shared，上下文组合放 providers。
- 自定义 Hook 统一放 hooks/，文件名用 use- 开头的 kebab-case，例如 use-health.ts 导出 useHealth。通用 Hook 直接放根层，复杂业务再按功能细分。
- 原 api/ 与 queries/ 的请求和查询配置合并到 request/。每个模块的 records.ts 放接口函数，query-keys.ts 放缓存键，index.ts 组织查询选项和导出。useHealth 从 queries/health.ts 分离到 hooks/use-health.ts。
- [主题偏好](03-06-Jotai主题切换.md)可选 light、dark 或 system。当前[派生主题](03-07-Jotai派生Atom与媒体查询.md)由 atoms/theme.ts 按需读取 atoms/media-query.ts。顶栏用 useTheme 读写偏好，ThemeProvider 用 useResolvedTheme 获取 light 或 dark，统一更新 html.dark 与 color-scheme。
- 第一批只迁移现有功能，保留 6 个 URL 和原查询键。后续增加动态详情等路由时继续使用目录式路由。

#### 独立 UI 工作区（先验证跨包引用，再接入 shadcn）

先做[跨包按钮练习](03-04-第一个共享UI包.md)。根工作区已匹配 packages/*。当前 packages/ui 已导出基础 Button 和异步按钮 ButtonAsync。[Tailwind v4 与 shadcn/ui](03-05-Tailwind与shadcn.md) 已完成接入。Shell 通过 @/index.css 引入应用样式。以下为目标布局。当前已按官网示例使用 styles/globals.css 与 lib/utils.ts，接入时沿用已有路径。

```text
packages/ui/
├── components.json
├── package.json              @huiyinli/ui
├── tsconfig.json
└── src/
    ├── components/
    │   ├── button.tsx
    │   ├── button-async.tsx
    │   ├── dialog.tsx
    │   └── input.tsx
    ├── lib/
    │   └── utils.ts
    ├── styles/
    │   └── globals.css
    └── theme/
        ├── status.css        # 共享状态色
        ├── surface.css       # 页面与内容容器
        ├── control.css       # 控件与交互
        ├── chart.css         # 图表系列
        └── sidebar.css       # 侧栏
```

- 共享基础组件和通用扩展放在同一目录。扩展按「基础组件名-特定功能」命名，例如 `button.tsx` 对应 `Button`，`button-async.tsx` 对应 `ButtonAsync`，属性类型为 `ButtonAsyncProps`。
- UI 包只依赖通用展示能力，不引用应用的路由、登录会话、请求或业务状态。Shell、Feed、Message 通过工作区包名使用组件。应用中不再维护另一套 shared/ui。
- 业务组合留在应用中。例如 UI 包提供 Button、Input，Shell 的 auth 模块组合登录表单并处理提交。Shell 的 shared 仅放应用内多处复用的业务展示。
- styles/globals.css 维护共享的 Tailwind 入口与主题映射，并从 theme/status.css 导入[共享状态色](03-08-语义化颜色与light-dark.md)。Shell 管理 Jotai 偏好与当前外观。独立运行的应用也需要加载样式，并验证各自的 Tailwind 类被扫描。
- [共享主题颜色](03-09-共享主题颜色拆分.md)的 31 个基础变量按用途存放在 surface.css、control.css、chart.css 和 sidebar.css。每个文件同时定义明暗两套取值，统一由 styles/globals.css 导入。共享入口、`@theme inline` 映射和组件类名保持不变。
- apps/shell 和 packages/ui 已各自配置 components.json。Shell 的 aliases.components 指向 @/components/blocks，接收 CLI 生成的应用组件。两份配置保持 style、iconLibrary 和 baseColor 一致。两者的 tailwind.css 分别指向 ../../packages/ui/src/styles/globals.css 和 src/styles/globals.css。aliases.ui 指向 @huiyinli/ui/components，aliases.utils 指向 @huiyinli/ui/lib/utils，并通过包 exports 暴露对应路径及样式入口。
- ButtonAsync 复用 Button。Shell 通过 status 传入 idle、pending、success 或 error，负责发起请求、重试和重置。UI 组件只处理展示与禁用。

参考 [shadcn Monorepo](https://ui.shadcn.com/docs/monorepo) · [主题](https://ui.shadcn.com/docs/theming)

## 页面归属（拆分计划）

| 路由                         | 应用    | 页面                 |
| ---------------------------- | ------- | -------------------- |
| /login、/register、/settings | Shell   | 身份与资料表单       |
| /、/posts/$postId、/hot      | Feed    | 动态卡片、详情和榜单 |
| /notifications               | Message | 通知表格             |
| /chat                        | Message | 公共聊天室           |

**Shell 只创建一套路由树。** 用文件路由加载远程页面，子应用通过 Module Federation 暴露组件。动态详情通过 props 接收 postId，通知页通过 onOpenPost 请求主应用跳转。子应用独立开发时，用本地入口提供相同的参数和回调。

Shell 提供同一份 QueryClient 和 Jotai Store。React、React DOM、Jotai、共享 Atom 包与 Query 相关上下文需保持实例一致。远程模块加载失败时显示重试入口，导航与其他页面仍可用。

## 练习 A · 用 Form 发动态

1. 定义 content 字段，示例规则为去除首尾空白后 1 至 500 字，提交前由 Zod 校验。后端复用同一份字段规则。
2. Form 管草稿、字段提示和提交状态。提交时等待 Query 的 mutation 完成，期间禁用发布按钮。
3. 成功后清空草稿并刷新动态列表。失败时保留原文和错误提示，允许重试。

## 练习 B · 用 Table 做通知中心

| 选择 | 类型 | 来自 | 关联动态            | 时间  | 状态 |
| ---- | ---- | ---- | ------------------- | ----- | ---- |
| ☑    | 评论 | 小红 | 今天开始学 RabbitMQ | 14:21 | 未读 |
| □    | 点赞 | 小林 | 今天开始学 RabbitMQ | 14:18 | 已读 |

- Router 保存可分享的视图，例如 `/notifications?kind=comment&unread=true&page=1`。
- Query 使用同样的筛选、排序、页码生成查询键，请求服务端分页数据。
- Table 使用手动分页、筛选和排序。用通知 ID 作为 rowId，批量操作只处理本页选中项，换页清空选择。
- 点击「标为已读」后刷新列表与未读数。如果最后一页变空且页码大于 1，返回上一页。
- 收到 SSE 时只刷新未读数并显示「有新通知」，用户主动刷新表格，避免选中行发生跳动。

**验收**：刷新页面后筛选条件仍在。选中两条通知时再收到第三条，原来的选择不变。提交后实际标记的仍是原来两条。

参考 [Router](https://tanstack.com/router) · [Query](https://tanstack.com/query) · [Form](https://tanstack.com/form) · [Table](https://tanstack.com/table) · [Virtual](https://tanstack.com/virtual)
