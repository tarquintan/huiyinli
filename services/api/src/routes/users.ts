import { eq } from "drizzle-orm";
import { Hono } from "hono";
import { z } from "zod";

import { users } from "../db/schema/users";
import { db } from "../lib/db";

export const userRoutes = new Hono(); // 用户模块的子路由
const userIdSchema = z.uuid(); // 与 users.id 的 UUID 类型对应

userRoutes.get("/:id", async (c) => {
  const result = userIdSchema.safeParse(c.req.param("id")); // 读取并校验路径参数

  if (!result.success) {
    return c.json({ success: false, message: "用户 ID 格式错误" }, 400);
  }

  if (!db) {
    return c.json({ success: false, message: "数据库暂不可用" }, 503);
  }

  try {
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
      return c.json({ success: false, message: "用户不存在" }, 404);
    }

    return c.json({ success: true, data: profile }); // 默认返回 200
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";
    console.error("查询用户资料失败", code); // 只在服务端记录错误码
    return c.json({ success: false, message: "查询用户资料失败" }, 500);
  }
});
