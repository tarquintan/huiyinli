import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import { routeTree } from "./routeTree.gen"; // 导入自动生成的路由树

const queryClient = new QueryClient(); // 全局查询客户端，切换页面时保留缓存

const router = createRouter({
  routeTree, // 根据路由树创建路由实例
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router; // 注册路由类型，让 Link 等 API 获得类型提示
  }
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} /> {/* 由 Router 接管页面渲染 */}
    </QueryClientProvider>
  </StrictMode>,
);
