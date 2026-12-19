import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { useState } from "react";

export const Route = createFileRoute("/settings")({
  component: SettingsLayout, // 设置页共享这一层布局
});

function SettingsLayout() {
  const [count, setCount] = useState(0); // 切换子页面时保留，离开设置后重置

  return (
    <main>
      <h1>设置中心</h1>
      <nav aria-label="设置导航">
        <Link
          to="/settings"
          activeOptions={{ exact: true }} // 只在概览页激活
          activeProps={{ style: { fontWeight: "bold" } }}
        >
          设置概览
        </Link>
        {" | "}
        <Link to="/settings/profile" activeProps={{ style: { fontWeight: "bold" } }}>
          个人资料
        </Link>
      </nav>
      <p>
        <button type="button" onClick={() => setCount((prev) => prev + 1)}>
          布局计数：{count}
        </button>
      </p>
      <Outlet /> {/* 第二层出口，显示概览或个人资料 */}
    </main>
  );
}
