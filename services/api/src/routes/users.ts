import type { AppDb } from "@huiyinli/db";
import { users } from "@huiyinli/db/schema";
import { eq, sql } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";

import { fail, ok } from "../lib/response";
import { endSession, getSessionUserId } from "../lib/session";
import {
  cacheUserProfile,
  getCachedUserProfile,
  invalidateUserProfileCache,
} from "../lib/user-profile-cache";

const userIdSchema = z.uuid().toLowerCase(); // 与 users.id 的 UUID 类型对应，统一缓存键的大小写

const publicProfileFields = {
  id: users.id,
  nickname: users.nickname,
  avatarUrl: users.avatarUrl,
  bio: users.bio,
}; // 查询和更新共用这四个公开字段

const updateProfileSchema = z
  .strictObject({
    // 只允许修改下面三个字段
    nickname: z
      .string()
      .trim()
      .min(1)
      .max(32)
      .regex(/^[^\p{Cc}]+$/u)
      .optional(), // 与注册规则一致
    avatarUrl: z
      .url({ protocol: /^https?$/ }) // 只接受 HTTP 和 HTTPS 地址
      .max(2048)
      .regex(/^https?:\/\/[^\s\p{Cc}]+$/iu)
      .nullable()
      .optional(),
    bio: z
      .string()
      .trim()
      .min(1)
      .max(200)
      .refine((bio) => !bio.includes("\0")) // PostgreSQL 文本不能包含空字符
      .nullable()
      .optional(), // 省略时保留原值，传 null 时清空
  })
  .refine((data) => Object.keys(data).length > 0); // 至少提交一个字段

const profileBodyLimit = bodyLimit({
  maxSize: 16 * 1024, // 与注册接口一样，最多接收 16 KiB
  onError: (c) => fail(c, "BODY_TOO_LARGE"),
});

export function createUserRoutes(getDatabase: () => AppDb) {
  const userRoutes = new Hono(); // 用户模块的子路由

  // 固定路径先注册，避免后面的 /:id 把 me 当成 UUID
  userRoutes.get("/me", async (c) => {
    c.header("Cache-Control", "no-store");
    const userId = await getSessionUserId(c);
    if (userId === undefined) return fail(c, "SESSION_UNAVAILABLE");
    if (userId === null) return fail(c, "UNAUTHENTICATED");

    return replyWithProfile(c, userId, "session");
  });

  userRoutes.patch("/me", profileBodyLimit, async (c) => {
    c.header("Cache-Control", "no-store");
    const userId = await getSessionUserId(c); // 从登录会话确定要更新的用户
    if (userId === undefined) return fail(c, "SESSION_UNAVAILABLE");
    if (userId === null) return fail(c, "UNAUTHENTICATED");

    const contentType = c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase();
    if (contentType !== "application/json") return fail(c, "UNSUPPORTED_MEDIA_TYPE");

    const body = await c.req.json<unknown>().catch(() => undefined);
    if (body === undefined) return fail(c, "INVALID_JSON");

    const result = updateProfileSchema.safeParse(body);
    if (!result.success) return fail(c, "INVALID_PROFILE_INPUT");
    const db = getDatabase();

    const [profile] = await db
      .update(users)
      .set({
        ...result.data, // 只写入通过校验且本次提交的字段
        updatedAt: sql`statement_timestamp()`, // 由数据库记录本次更新时间
      })
      .where(eq(users.id, userId)) // 只能修改本人
      .returning(publicProfileFields); // 直接拿到更新后的资料

    if (!profile) return rejectMissingAccount(c);

    // 这条 UPDATE 已提交，再删除旧缓存，下一次公开查询负责回填
    const invalidated = await invalidateUserProfileCache(profile.id);
    c.header("X-Profile-Invalidation", invalidated ? "OK" : "UNKNOWN");

    return ok(c, profile); // 删除缓存失败也不能把已经保存的资料报成失败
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

    const db = getDatabase(); // 缓存未命中或需要确认当前账号时才取库

    // 未捕获的查询异常交给入口中的 app.onError 处理
    const [profile] = await db
      .select(publicProfileFields) // 只查询公开字段
      .from(users)
      .where(eq(users.id, userId));

    if (!profile) {
      if (source === "session") return rejectMissingAccount(c);

      return fail(c, "USER_NOT_FOUND");
    }

    if (shouldFillCache) {
      const saved = await cacheUserProfile(profile);
      if (!saved) c.header("X-Profile-Cache", "BYPASS");
    }

    return ok(c, profile); // 默认返回 200
  }

  return userRoutes;
}

async function rejectMissingAccount(c: Context) {
  const ended = await endSession(c); // 账号已经删除，原会话也要失效
  if (!ended) return fail(c, "SESSION_UNAVAILABLE");
  return fail(c, "UNAUTHENTICATED");
}
