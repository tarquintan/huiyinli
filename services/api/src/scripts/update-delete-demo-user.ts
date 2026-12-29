import { users } from "@huiyinli/db/schema";
import { eq, sql } from "drizzle-orm";

import { runDatabaseScript } from "../runtime";

// 修改前后都只返回这四列，便于比较
const fields = {
  id: users.id,
  nickname: users.nickname,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};

try {
  await runDatabaseScript(async (db) => {
    const passwordHash = await Bun.password.hash(crypto.randomUUID()); // 在事务外准备哈希

    const result = await db.transaction(async (tx) => {
      const [before] = await tx
        .insert(users)
        .values({ username: "demo_update_delete", nickname: "小雨", passwordHash })
        .onConflictDoNothing({ target: users.username }) // 同名时不覆盖旧记录
        .returning(fields);

      if (!before) return null; // 没有新建记录，跳过后续操作

      const target = eq(users.id, before.id); // 只匹配本次插入的主键

      const updated = await tx
        .update(users)
        .set({
          nickname: "小雨同学",
          updatedAt: sql`statement_timestamp()`, // 取这条 UPDATE 开始时的数据库时间
        })
        .where(target)
        .returning(fields); // 返回修改后的数据

      const [after] = updated;
      if (updated.length !== 1 || after?.id !== before.id) {
        throw new Error("更新范围异常"); // 抛出异常，回滚整笔事务
      }

      const deleted = await tx
        .delete(users)
        .where(target) // 删除时仍然按同一个 ID 限定范围
        .returning({ id: users.id });

      const [removed] = deleted;
      if (deleted.length !== 1 || removed?.id !== before.id) {
        throw new Error("删除范围异常");
      }

      return { before, after, deletedId: removed.id };
    });

    if (result) {
      console.log("修改前", result.before);
      console.log("修改后", result.after);
      console.log("已删除", result.deletedId);
    } else {
      console.log("临时登录名已存在，未修改或删除任何记录");
    }
  }); // 关闭脚本自己的连接池
} catch {
  console.error("练习未完成，请检查数据库连接和操作范围");
  process.exitCode = 1;
}
