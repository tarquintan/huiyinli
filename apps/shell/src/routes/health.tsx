import { createFileRoute } from "@tanstack/react-router";

import App from "../App"; // 复用之前的健康检查页面

export const Route = createFileRoute("/health")({
  component: App, // 用户访问 /health 时显示该组件
});
