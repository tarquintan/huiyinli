import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import { users } from "../db/schema/users";
import { db } from "../lib/db";
import { fail, ok } from "../lib/response";

export const userRoutes = new Hono(); // 用户模块的子路由
const userIdSchema = z.uuid(); // 与 users.id 的 UUID 类型对应

userRoutes.get("/:id", async (c) => {
  const result = userIdSchema.safeParse(c.req.param("id")); // 读取并校验路径参数

  if (!result.success) {
    return fail(c, "INVALID_USER_ID");
  }

  if (!db) {
    return fail(c, "DATABASE_UNAVAILABLE");
  }

  // 未捕获的查询异常交给入口中的 app.onError 处理
  const [profile] = await db
    .select({
      id: users.id,
      nickname: users.nickname,
      avatarUrl: users.avatarUrl,
      bio: users.bio,
    }) // 只查询公开字段
    .from(users)
    .where(eq(users.id, result.data)); // result.data 是通过校验的 ID

  if (!profile) {
    return fail(c, "USER_NOT_FOUND");
  }

  return ok(c, profile); // 默认返回 200
});
