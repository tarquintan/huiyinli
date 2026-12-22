import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";

import { users } from "../db/schema/users";
import { db } from "../lib/db";
import { fail, ok } from "../lib/response";

export const authRoutes = new Hono();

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
  password: z.string().refine((value) => {
    const length = Array.from(value).length; // 按 Unicode 码点计数，保留密码中的空格
    return length >= 15 && length <= 128;
  }),
});

authRoutes.post(
  "/register",
  bodyLimit({
    maxSize: 16 * 1024, // 注册请求最多 16 KiB
    onError: (c) => fail(c, "BODY_TOO_LARGE"),
  }),
  async (c) => {
    const type = c.req.header("Content-Type")?.split(";")[0]?.trim().toLowerCase();
    if (type !== "application/json") return fail(c, "UNSUPPORTED_MEDIA_TYPE");

    const body = await c.req.json<unknown>().catch(() => undefined); // 单独处理 JSON 解析失败
    if (body === undefined) return fail(c, "INVALID_JSON");

    const result = registerSchema.safeParse(body);
    if (!result.success) return fail(c, "INVALID_REGISTER_INPUT");
    if (!db) return fail(c, "DATABASE_UNAVAILABLE");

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
  },
);
