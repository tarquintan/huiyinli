import { eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { z } from "zod";

import { users } from "../db/schema/users";
import { db } from "../lib/db";
import { fail, ok } from "../lib/response";
import { endSession, getSessionUserId } from "../lib/session";
import { cacheUserProfile, getCachedUserProfile } from "../lib/user-profile-cache";

export const userRoutes = new Hono(); // 用户模块的子路由
const userIdSchema = z.uuid().toLowerCase(); // 与 users.id 的 UUID 类型对应，统一缓存键的大小写

// 固定路径先注册，避免后面的 /:id 把 me 当成 UUID
userRoutes.get("/me", async (c) => {
  c.header("Cache-Control", "no-store");
  const userId = await getSessionUserId(c);
  if (userId === undefined) return fail(c, "SESSION_UNAVAILABLE");
  if (userId === null) return fail(c, "UNAUTHENTICATED");

  return replyWithProfile(c, userId, "session");
});

userRoutes.get("/:id", async (c) => {
  c.header("Cache-Control", "no-store"); // 方便观察每次请求在服务端是否命中
  const result = userIdSchema.safeParse(c.req.param("id")); // 读取并校验路径参数

  if (!result.success) {
    return fail(c, "INVALID_USER_ID");
  }

  return replyWithProfile(c, result.data, "url"); // result.data 是通过校验的 ID
});

async function replyWithProfile(c: Context, userId: string, source: "session" | "url") {
  let shouldFillCache = false;

  if (source === "url") {
    // 只缓存公开资料，/me 仍查库确认账号存在
    const cachedProfile = await getCachedUserProfile(userId);
    if (cachedProfile) {
      c.header("X-Profile-Cache", "HIT");
      return ok(c, cachedProfile); // 命中时跳过下面的数据库查询
    }

    shouldFillCache = cachedProfile === null; // Redis 读取失败时跳过本次回填
    c.header("X-Profile-Cache", shouldFillCache ? "MISS" : "BYPASS");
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
    .where(eq(users.id, userId));

  if (!profile) {
    if (source === "session") {
      const ended = await endSession(c); // 账号已经删除，原会话也要失效
      if (!ended) return fail(c, "SESSION_UNAVAILABLE");
      return fail(c, "UNAUTHENTICATED");
    }

    return fail(c, "USER_NOT_FOUND");
  }

  if (shouldFillCache) {
    const saved = await cacheUserProfile(profile);
    if (!saved) c.header("X-Profile-Cache", "BYPASS");
  }

  return ok(c, profile); // 默认返回 200
}
