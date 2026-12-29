import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

function createDatabase() {
  try {
    const password = process.env.POSTGRES_PASSWORD; // 从入口加载的环境变量读取
    if (!password) throw new Error("未读取到 POSTGRES_PASSWORD");

    const client = postgres({
      host: "127.0.0.1", // Bun 运行在本机
      port: 5434, // Docker 映射到本机的端口
      database: "huiyinli", // 对应 POSTGRES_DB
      user: "huiyinli", // 对应 POSTGRES_USER
      password, // 由入口传入，不拼接连接字符串
    });

    const db = drizzle({ client }); // Drizzle 复用这个 Postgres.js 客户端
    return { client, db }; // client 管理连接池，db 执行业务查询
  } catch {
    console.error("数据库初始化失败，请检查开发脚本和 infra/.env");
    return null; // 缺少密码时保留原来的健康检查
  }
}

// 在模块里创建一次客户端，让多个请求复用连接池
const runtimeConnection = createDatabase();

export class DatabaseNotConfiguredError extends Error {}

// 供健康检查、业务模块和独立脚本导入，取库时统一排除 null
export function getDatabase() {
  if (!runtimeConnection) throw new DatabaseNotConfiguredError("数据库未配置");
  return runtimeConnection.db; // 复用本进程的实例，不额外执行 SQL
}

export type AppDb = ReturnType<typeof getDatabase>;

export async function closeDatabase() {
  await runtimeConnection?.client.end(); // 启动失败时可能没有实例，清理不再调用 getDatabase()
}
