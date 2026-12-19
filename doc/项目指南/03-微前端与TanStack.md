# 03 回音里｜微前端与 TanStack 分工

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

在 apps/shell 内按 [官方安装指南](https://tanstack.com/query/latest/docs/framework/react/installation) 执行。依赖归 Shell 管理。

```bash
bun add @tanstack/react-query
```

在 main.tsx 顶层创建 QueryClient 实例，用 QueryClientProvider 包住 App。项目已将 HealthResponse 和 getHealth 放在 src/api/health.ts。App.tsx 和 ServerTime 通过 useHealth 读取同一份健康状态。

## 第二次练习：两个组件共用一次健康检查

已在 apps/shell/src/queries/health.ts 集中管理查询键、选项和 Hook，未新增依赖。后续有带参数的接口时，才需要把参数也放入键中。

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

本项目开启 [StrictMode](https://react.dev/reference/react/StrictMode)。开发版首次挂载会额外清理、重建订阅。getHealth 将 [查询取消信号](https://tanstack.com/query/latest/docs/framework/react/guides/query-cancellation) 传给 fetch，最后一个订阅消失时，未完成的请求被取消，重新订阅后再次发起请求。首次加载时 App 还在显示等待提示，ServerTime 尚未挂载。

实测浏览器首次打开和整页刷新均为一次 net::ERR_ABORTED 加一次 200。页面稳定后点一次「刷新数据」只有一次 200，生产构建预览首屏也只有一次请求。若两条都返回 200，需另查触发来源。浏览器取消不代表服务端一定未收到请求。

参考 [Query Options](https://tanstack.com/query/latest/docs/framework/react/guides/query-options) · [Query Keys](https://tanstack.com/query/latest/docs/framework/react/guides/query-keys)

## Router 第一课

[文件路由与公共布局](03-01-TanStack-Router入门.md) 先在 Shell 练习 / 和 /health。下表记录后续微前端的页面归属。

[第二课：嵌套路由与布局](03-02-嵌套路由与布局.md) 练习 /settings 及其个人资料子页面，观察不同层级的布局状态。

## 页面归属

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
