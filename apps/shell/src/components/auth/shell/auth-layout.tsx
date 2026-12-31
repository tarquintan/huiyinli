import { Link, Outlet } from "@tanstack/react-router";

export function AuthLayout() {
  return (
    <main className="auth-layout max-w-full">
      <Link to="/">← 返回首页</Link>
      <Outlet /> {/* 登录、注册共用此布局 */}
    </main>
  );
}
