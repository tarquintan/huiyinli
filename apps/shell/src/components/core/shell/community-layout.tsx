import { Link, Outlet } from "@tanstack/react-router";

import { ThemeSwitcher } from "@/components/core/actions/theme-switcher"; // 新增主题切换组件
import { CommunityNav } from "@/components/core/navigation/community-nav";

export function CommunityLayout() {
  return (
    <>
      <header className="community-header flex-wrap gap-3">
        <strong>回音里社区</strong>

        {/* 顶栏右侧操作区域，窄屏时允许换行 */}
        <div className="flex flex-wrap items-center gap-3">
          <ThemeSwitcher /> {/* 主题切换入口 */}
          <Link to="/login">登录</Link>
        </div>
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
