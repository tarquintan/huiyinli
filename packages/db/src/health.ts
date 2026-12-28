import type { createDatabase } from "./client"; // 只用来推导数据库实例的类型

export async function checkDatabase(db: ReturnType<typeof createDatabase>): Promise<boolean> {
  try {
    const [result] = await db.execute<{ ok: number }>("SELECT 1 AS ok"); // 通过 Drizzle 执行 SQL，取第一行

    return result?.ok === 1; // 检查数据库实际返回的值
  } catch (error) {
    const cause = error instanceof Error ? error.cause : undefined; // Drizzle 把驱动异常放在 cause 里
    const failure = cause instanceof Error && "code" in cause ? cause : error;
    const code = failure instanceof Error && "code" in failure ? failure.code : "UNKNOWN";

    console.error("数据库检查失败", code); // 仅在后端记录错误码

    return false;
  }
}
