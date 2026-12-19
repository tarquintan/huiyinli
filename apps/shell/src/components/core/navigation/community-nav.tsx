import { Link } from "@tanstack/react-router";

export function CommunityNav() {
  return (
    <nav className="community-nav" aria-label="主导航">
      <Link to="/" activeOptions={{ exact: true }}>
        首页
      </Link>
      <Link to="/health">服务状态</Link>
      <Link to="/settings">设置</Link>
    </nav>
  );
}
