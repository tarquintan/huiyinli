import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

// 让其他工作区可以通过包名导入工厂
export function createDatabase() {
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
}
