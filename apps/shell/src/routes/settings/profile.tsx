import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/settings/profile")({
  component: ProfilePage,
});

function ProfilePage() {
  return (
    <section>
      <h2>个人资料</h2>
      <p>用户名：小明</p>
      <p>个人简介：正在学习 React 全栈开发。</p>
    </section>
  );
}
