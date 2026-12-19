import { createRootRoute, Link, Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";

export const Route = createRootRoute({
  component: RootLayout, // 指定所有页面共用的根布局组件
});

function RootLayout() {
  return (
    <>
      <header>
        <h2>回音里社区</h2>

        <nav aria-label="主导航">
          {/* 使用 Link 进行客户端路由跳转 */}
          <Link
            to="/"
            activeOptions={{ exact: true }} // 仅在首页时激活
            activeProps={{ style: { fontWeight: "bold" } }}
          >
            首页
          </Link>

          {" | "}

          <Link to="/health" activeProps={{ style: { fontWeight: "bold" } }}>
            服务状态
          </Link>

          {" | "}

          <Link to="/settings" activeProps={{ style: { fontWeight: "bold" } }}>
            设置
          </Link>
        </nav>
      </header>
      <hr />
      <Outlet /> {/* 当前匹配的子路由页面在这里渲染 */}
      {/* 仅在开发环境显示路由调试工具 */}
      {import.meta.env.DEV && <TanStackRouterDevtools />}
    </>
  );
}
