import { DatabaseNotConfiguredError, getDatabase } from "./client"; // 健康检查和业务查询共用同一个实例

export async function checkDatabase(): Promise<boolean> {
  try {
    const db = getDatabase();
    const [result] = await db.execute<{ ok: number }>("SELECT 1 AS ok"); // 通过 Drizzle 执行 SQL，取第一行

    return result?.ok === 1; // 检查数据库实际返回的值
  } catch (error) {
    if (error instanceof DatabaseNotConfiguredError) return false; // 缺配置时仍能访问基础健康接口

    const cause = error instanceof Error ? error.cause : undefined; // Drizzle 把驱动异常放在 cause 里
    const failure = cause instanceof Error && "code" in cause ? cause : error;
    const code = failure instanceof Error && "code" in failure ? failure.code : "UNKNOWN";

    console.error("数据库检查失败", code); // 仅在后端记录错误码

    return false;
  }
}
