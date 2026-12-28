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

    return drizzle({ client }); // Drizzle 复用这个 Postgres.js 客户端
  } catch {
    console.error("数据库初始化失败，请检查开发脚本和 infra/.env");
    return null; // 缺少密码时保留原来的健康检查
  }
}

// 在模块里创建一次客户端，让多个请求复用连接池
export const db = createDatabase(); // 供健康检查、业务模块和独立脚本导入
