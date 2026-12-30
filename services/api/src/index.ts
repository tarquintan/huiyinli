import { createApiApp } from "./app";
import { subscribeNotifications } from "./lib/sse/notification-channel";
import { createApiRuntime } from "./runtime";

const runtime = createApiRuntime();
const app = createApiApp(runtime);

await subscribeNotifications(); // API 启动时订阅一次，所有 SSE 连接共用

export default app;
