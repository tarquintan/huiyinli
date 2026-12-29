import { checkDatabase, closeDatabase, getDatabase, type AppDb } from "@huiyinli/db"; // 引入数据库检查函数

import { checkRedis } from "./lib/redis"; // 引入 Redis 检查函数
import { createNotificationModule } from "./modules/notifications";

export function createApiRuntime() {
  // 传函数，让校验失败或命中 Redis 的请求可以直接返回
  return { getDatabase, checkDatabase, checkRedis };
}

export type ApiRuntime = ReturnType<typeof createApiRuntime>;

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
