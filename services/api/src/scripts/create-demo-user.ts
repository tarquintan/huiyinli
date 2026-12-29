import { users, type NewUser } from "@huiyinli/db/schema";
import { eq } from "drizzle-orm"; // 构造等值查询条件

import { runDatabaseScript } from "../runtime";

try {
  await runDatabaseScript(async (db) => {
    const demoUser: NewUser = {
      username: "demo_xiaoming", // 固定登录名，方便重复练习
      nickname: "小明",
      passwordHash: await Bun.password.hash(crypto.randomUUID()), // 随机生成，仅保存哈希
    };

    const [created] = await db
      .insert(users) // 向 users 表写入
      .values(demoUser) // 只传三个必填字段
      .onConflictDoNothing({ target: users.username }) // 登录名已存在时跳过写入
      .returning({ id: users.id }); // 只返回本次新增的用户 ID

    console.log(created ? "已创建练习用户" : "登录名已存在，跳过写入");

    const [profile] = await db
      .select({
        id: users.id,
        nickname: users.nickname,
        avatarUrl: users.avatarUrl,
        bio: users.bio,
      }) // 只查询公开字段
      .from(users)
      .where(eq(users.username, demoUser.username)); // 按唯一登录名查找

    if (profile) {
      console.log(profile);
    } else {
      console.error("未找到练习用户");
      process.exitCode = 1;
    }
  }); // 只关闭本次脚本进程的连接池
} catch {
  console.error("练习失败，请检查数据库连接和 users 表"); // 避免输出包含参数的完整错误
  process.exitCode = 1; // 将失败状态返回给终端
}
