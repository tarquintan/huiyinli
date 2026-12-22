import { loadEnvFile } from "node:process"; // 使用本机 Node 自带的环境变量加载器

import { defineConfig } from "drizzle-kit"; // 为迁移配置提供类型提示

loadEnvFile("../../infra/.env"); // 从 services/api/ 读取已有的数据库密码

const password = process.env.POSTGRES_PASSWORD;

if (!password) {
  throw new Error("请检查 infra/.env 中的 POSTGRES_PASSWORD"); // 缺少密码时停止执行
}

export default defineConfig({
  dialect: "postgresql", // 按 PostgreSQL 语法生成 SQL
  schema: "./src/db/schema/*.ts", // 读取这个目录下导出的表定义
  out: "./drizzle", // 存放迁移 SQL 和结构快照

  dbCredentials: {
    host: "127.0.0.1", // Drizzle Kit 运行在 Mac 上
    port: 5434, // Docker 映射到 Mac 的端口
    user: "huiyinli", // 对应 POSTGRES_USER
    password, // 复用现有密码
    database: "huiyinli", // 对应 POSTGRES_DB
  },
});
