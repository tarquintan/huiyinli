# 03-01 回音里｜用文件路由切换首页和服务状态

[项目目录](README.md) · [前端架构](03-微前端与TanStack.md) · [开发进度](08-V1开发与验收.md)

**本课目标**　首页 `/` 和状态页 `/health` 共用导航，切换页面时保留 QueryClient。下图是最初只有两个页面的练习。当前状态页使用 [HealthPage](../../apps/shell/src/components/health/health-page.tsx)，路由入口为 [_community/health/index.tsx](../../apps/shell/src/routes/_community/health/index.tsx)。请保留[现有的六页路由树](03-微前端与TanStack.md#当前-shell-与路径别名)。

![文件路由、公共布局和健康查询](图解/03-文件路由.png)

[流程图源码](图解/源码/03-文件路由.mmd)

## 1. 在 apps/shell 安装依赖

使用 [TanStack Router 手动安装指南](https://tanstack.com/router/latest/docs/framework/react/installation/manual) 的 Bun 命令。在已有 Vite 项目中操作，不用重新运行脚手架。

```bash
bun add @tanstack/react-router @tanstack/react-router-devtools
bun add -d @tanstack/router-plugin
```

第一条添加路由和调试面板，第二条添加开发时使用的路由生成插件。下文路径都相对于 apps/shell。

## 2. 先写路由文件

手动新建 src/routes 目录和以下三个文件。每个文件都导出名为 Route 的常量，插件会据此生成路由树。生成之前编辑器可能暂时提示路径类型错误。

### src/routes/__root.tsx

```tsx
import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

export const Route = createRootRoute({ component: RootLayout }); // 两个下划线，根布局始终匹配

function RootLayout() {
  return (
    <>
      <nav aria-label="主导航">
        <Link to="/" activeOptions={{ exact: true }}>
          首页
        </Link>{" "}
        <Link to="/health">服务状态</Link>
      </nav>
      <Outlet /> {/* 当前匹配的页面显示在这里 */}
      {import.meta.env.DEV && <TanStackRouterDevtools />}
    </>
  );
}
```

### src/routes/index.tsx

```tsx
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  component: HomePage, // 与根布局同时匹配，填入 Outlet
});

function HomePage() {
  return (
    <main>
      <h1>回音里社区</h1>
      <p>欢迎来到首页。</p>
    </main>
  );
}
```

### src/routes/health.tsx

```tsx
import { createFileRoute } from "@tanstack/react-router";

import App from "../App"; // 沿用已有的健康检查组件

export const Route = createFileRoute("/health")({
  component: App, // 页面地址是 /health，数据接口仍是 /api/health
});
```

## 3. 修改已有 vite.config.ts

保留 React 插件和原来的 /api 代理。按照 [Vite 集成指南](https://tanstack.com/router/latest/docs/framework/react/installation/with-vite) 把路由插件放到 react() 前面。

```ts
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }), // 生成路由树，按路由拆包
    react(),
  ],
  server: {
    proxy: { "/api": "http://127.0.0.1:3000" }, // 保留后端接口路径
  },
});
```

在 apps/shell 运行 `bun run dev`，已运行时重启。确认自动生成 src/routeTree.gen.ts，文件内包含两个页面。不要手写、留空或手动编辑生成文件。项目根目录的 Oxlint 和 Oxfmt 已忽略它。当前 build 脚本先做类型检查，首次构建前先完成生成。

## 4. 修改已有 src/main.tsx

保留 StrictMode、样式和原 QueryClient。移除直接导入 App 的语句，改由路由挂载它。

```tsx
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import { routeTree } from "./routeTree.gen"; // 自动生成的路由树

const queryClient = new QueryClient(); // 切换路由时保留同一份缓存
const router = createRouter({ routeTree }); // 只在模块顶层创建一次

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router; // 让 Link 等 API 知道项目有哪些合法路径
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
);
```

## 5. 验收

- [x] Hono 在 3000 运行，浏览器打开 Vite 首页，看到导航和欢迎内容。
- [x] 点击「服务状态」后 URL 变为 /health，导航保留，能查看和刷新服务器时间。
- [x] 使用浏览器后退返回首页，再前进到状态页。直接刷新 /health 也能显示内容。
- [x] 首次健康请求成功后清空 Network，用 Link 在 30 秒内往返一次。没有手动刷新或其他失效操作时，应复用新鲜缓存。整页刷新会重建 QueryClient。
- [x] 在 apps/shell 执行 `bun run build`，确认类型检查和打包通过。

只有导航时先查 Outlet。找不到 routeTree.gen 时先查插件顺序、路由文件路径和 Vite 终端日志。页面能打开但接口 502 时先按《10》ISSUE-004 检查后端。

2026-12-19 验收通过。浏览器前进、后退、直达刷新均正常，导航保留同一 DOM 节点。30 秒内通过 Link 往返新增 0 次请求，手动刷新新增 1 次。下一课见 [嵌套路由与布局](03-02-嵌套路由与布局.md)。
