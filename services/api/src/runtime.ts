import { checkDatabase, closeDatabase, getDatabase, type AppDb } from "@huiyinli/db"; // 引入数据库检查函数

import { createNotificationModule } from "./modules/notifications";
import { createAuthRoutes } from "./routes/auth"; // 引入认证路由模块
import { createUserRoutes } from "./routes/users"; // 引入用户路由模块

export function createApiRuntime() {
  // 传函数，让校验失败或命中 Redis 的请求可以直接返回
  return {
    checkDatabase,
    authRoutes: createAuthRoutes(getDatabase),
    userRoutes: createUserRoutes(getDatabase),
  };
}

export async function createConsumerRuntime() {
  // 消费每条消息都需要写库，先探测一次，失败时不订阅
  if (!(await checkDatabase())) throw new Error("消费者数据库检查失败");
  const db = getDatabase(); // 复用探测时的 Drizzle 实例
  return { notifications: createNotificationModule(db) };
}

export async function runDatabaseScript(task: (db: AppDb) => Promise<void>) {
  try {
    const db = getDatabase();
    await task(db);
  } finally {
    await closeDatabase(); // 只关闭本次脚本进程的连接池
  }
}
