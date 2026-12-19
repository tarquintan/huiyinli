import { Link, Outlet } from "@tanstack/react-router";

import { CommunityNav } from "@/components/core/navigation/community-nav";

export function CommunityLayout() {
  return (
    <>
      <header className="community-header">
        <strong>回音里社区</strong>
        <Link to="/login">登录</Link>
      </header>
      <div className="community-body">
        <CommunityNav />
        <div className="community-content">
          <Outlet /> {/* 社区内切换页面时，导航保持挂载 */}
        </div>
      </div>
    </>
  );
}
