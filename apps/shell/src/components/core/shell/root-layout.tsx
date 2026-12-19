import { Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

export function RootLayout() {
  return (
    <>
      <Outlet /> {/* 根据路由切换社区布局和账号布局 */}
      {import.meta.env.DEV && <TanStackRouterDevtools />}
    </>
  );
}
