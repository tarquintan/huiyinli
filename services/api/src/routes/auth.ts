import type { AppDb } from "@huiyinli/db";
import { users } from "@huiyinli/db/schema";
import { eq } from "drizzle-orm";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";

import { fail, ok } from "../lib/response";
import { endSession, startSession } from "../lib/session";

const isProduction = process.env.NODE_ENV === "production";
const passwordSchema = z.string().min(1); // 本地练习只要求非空字符串，Bun 无法对空密码生成哈希

const registerSchema = z.strictObject({
  username: z
    .string()
    .trim()
    .regex(/^[a-zA-Z0-9_]{3,32}$/)
    .toLowerCase(), // 登录名统一小写
  nickname: z
    .string()
    .trim()
    .min(1)
    .max(32)
    .regex(/^[^\p{Cc}]+$/u), // 排除控制字符
  password: isProduction
    ? passwordSchema.refine((value) => {
        const length = Array.from(value).length; // 按 Unicode 码点计数，保留密码中的空格
        return length >= 15 && length <= 128;
      })
    : passwordSchema,
});

const loginSchema = z.strictObject({
  username: registerSchema.shape.username, // 复用注册时的登录名规则
  password: isProduction
    ? passwordSchema.refine((value) => Array.from(value).length <= 128) // 保留空格
    : passwordSchema,
});

const authBodyLimit = bodyLimit({
  maxSize: 16 * 1024, // 注册请求最多 16 KiB，登录和退出沿用同一上限
  onError: (c) => fail(c, "BODY_TOO_LARGE"),
});

function isJson(c: Context) {
  return c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase() === "application/json";
}

export function createAuthRoutes(getDatabase: () => AppDb) {
  const authRoutes = new Hono();

  // 每个进程准备一次备用哈希，查不到账号时也做一次密码验证
  const fallbackHash = Bun.password.hash(crypto.randomUUID(), { algorithm: "argon2id" });

  authRoutes.post("/register", authBodyLimit, async (c) => {
    if (!isJson(c)) return fail(c, "UNSUPPORTED_MEDIA_TYPE");

    const body = await c.req.json<unknown>().catch(() => undefined); // 单独处理 JSON 解析失败
    if (body === undefined) return fail(c, "INVALID_JSON");

    const result = registerSchema.safeParse(body);
    if (!result.success) return fail(c, "INVALID_REGISTER_INPUT");
    const db = getDatabase();

    const { username, nickname, password } = result.data;
    const passwordHash = await Bun.password.hash(password, { algorithm: "argon2id" });

    const [profile] = await db
      .insert(users)
      .values({ username, nickname, passwordHash }) // 只把哈希写入数据库
      .onConflictDoNothing({ target: users.username }) // 由唯一约束处理重名和并发注册
      .returning({
        id: users.id,
        nickname: users.nickname,
        avatarUrl: users.avatarUrl,
        bio: users.bio,
      }); // 只返回公开资料

    if (!profile) return fail(c, "USERNAME_TAKEN");

    return ok(c, profile, 201); // 已创建账号，暂不登录
  });

  authRoutes.post("/login", authBodyLimit, async (c) => {
    c.header("Cache-Control", "no-store");
    if (!isJson(c)) return fail(c, "UNSUPPORTED_MEDIA_TYPE");

    const body = await c.req.json<unknown>().catch(() => undefined);
    if (body === undefined) return fail(c, "INVALID_JSON");

    const result = loginSchema.safeParse(body);
    if (!result.success) return fail(c, "INVALID_LOGIN_INPUT");
    const db = getDatabase();

    const { username, password } = result.data;
    const [user] = await db
      .select({ id: users.id, passwordHash: users.passwordHash }) // 只查验证身份需要的字段
      .from(users)
      .where(eq(users.username, username));

    const hash = user?.passwordHash ?? (await fallbackHash);
    const valid = await Bun.password.verify(password, hash); // 输入的密码在前，保存的哈希在后
    if (!user || !valid) return fail(c, "INVALID_CREDENTIALS");

    const started = await startSession(c, user.id); // 只有验证通过才能建立会话
    if (!started) return fail(c, "SESSION_UNAVAILABLE");
    return ok(c, { id: user.id }); // 会话 ID 通过 Set-Cookie 发送，响应体中只有用户 ID
  });

  authRoutes.post("/logout", authBodyLimit, async (c) => {
    c.header("Cache-Control", "no-store");
    if (!isJson(c)) return fail(c, "UNSUPPORTED_MEDIA_TYPE");

    const ended = await endSession(c); // 只撤销当前客户端携带的会话，重复退出也返回成功
    if (!ended) return fail(c, "SESSION_UNAVAILABLE");
    return ok(c, null);
  });

  return authRoutes;
}
