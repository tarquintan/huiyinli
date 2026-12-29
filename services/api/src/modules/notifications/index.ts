export { createNotificationModule, type SaveNotification } from "./module"; // 其他模块只通过这里调用通知业务
export { createNotificationRoutes } from "./route"; // 供 app.ts 统一注册通知路由
