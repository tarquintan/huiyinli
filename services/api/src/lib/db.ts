import { drizzle } from "drizzle-orm/bun-sql"; // 让 Drizzle 使用 Bun 原生驱动

const password = process.env.POSTGRES_PASSWORD; // 来自开发脚本加载的 infra/.env

// 在模块里创建一次客户端，让多个请求复用连接池
const sql = password
  ? new Bun.SQL({
      adapter: "postgres", // 使用 PostgreSQL 驱动
      hostname: "127.0.0.1", // Hono 运行在 Mac 上
      port: 5434, // Docker 发布到 Mac 的端口
      database: "huiyinli", // 对应 POSTGRES_DB
      username: "huiyinli", // 对应 POSTGRES_USER
      password, // 单独传入密码，无需拼接连接字符串
      connectionTimeout: 3, // 建立连接最多等 3 秒
    })
  : null; // 缺少密码时保留原来的健康检查

// 创建 Drizzle ORM 实例，复用现有的数据库连接池
export const db = sql ? drizzle({ client: sql }) : null; // 供独立脚本和业务模块导入

export async function checkDatabase(): Promise<boolean> {
  if (!db) {
    console.error("未读取到 POSTGRES_PASSWORD，请检查开发脚本和 infra/.env");
    return false;
  }

  try {
    const [row] = await db.execute<{ ok: number }>("SELECT 1 AS ok"); // 通过 Drizzle 执行 SQL，取第一行

    return row?.ok === 1; // 检查数据库实际返回的值
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";

    console.error("数据库检查失败", code); // 仅在后端记录错误码

    return false;
  }
}
