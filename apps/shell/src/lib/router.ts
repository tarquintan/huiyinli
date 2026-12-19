import { createRouter } from "@tanstack/react-router";

import { routeTree } from "@/routeTree.gen";

export const router = createRouter({
  routeTree, // 根据路由树创建路由实例
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router; // 注册路由类型，让 Link 等 API 获得类型提示
  }
}
