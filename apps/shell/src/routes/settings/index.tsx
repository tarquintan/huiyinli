import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/settings/")({
  component: SettingsOverview, // 精确访问 /settings 时显示默认子页面
});

function SettingsOverview() {
  return (
    <section>
      <h2>设置概览</h2>
      <p>试着点击计数器，再切换到个人资料，看看计数有没有变化。</p>
    </section>
  );
}
