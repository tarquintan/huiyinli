import { inArray } from "drizzle-orm";

import { users } from "../../db/schema/users";
import { db } from "../../lib/db";

export async function getDemoUserIds() {
  if (!db) throw new Error("数据库未配置");

  const actorUsername = "demo_xiaohong"; // 小红点赞或评论
  const receiverUsername = "demo_xiaoming"; // 小明收到通知

  const results = await db
    .select({ id: users.id, username: users.username }) // 只取匹配用户所需的两列
    .from(users)
    .where(inArray(users.username, [actorUsername, receiverUsername])); // 一次查询两个人

  // 查询结果没有固定顺序，按用户名匹配角色
  const actorId = results.find((user) => user.username === actorUsername)?.id;
  const receiverId = results.find((user) => user.username === receiverUsername)?.id;

  if (!actorId || !receiverId) {
    throw new Error("缺少练习用户，停止发布");
  }

  return { actorId, receiverId };
}
