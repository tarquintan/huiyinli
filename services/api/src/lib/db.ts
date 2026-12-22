const password = process.env.POSTGRES_PASSWORD; // 来自开发脚本加载的 infra/.env

// 在模块里创建一次客户端，让多个请求复用连接池
const db = password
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

export async function checkDatabase(): Promise<boolean> {
  if (!db) {
    console.error("未读取到 POSTGRES_PASSWORD，请检查开发脚本和 infra/.env");
    return false;
  }

  try {
    const [row] = await db<{ ok: number }[]>`SELECT 1 AS ok`; // 取第一行，列名为 ok

    return row?.ok === 1; // 检查数据库实际返回的值
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";

    console.error("数据库检查失败", code); // 仅在后端记录错误码

    return false;
  }
}
