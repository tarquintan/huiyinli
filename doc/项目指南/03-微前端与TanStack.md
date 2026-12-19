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
