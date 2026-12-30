import { createHash, randomBytes } from "node:crypto";

import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

import { runRedis } from "./redis";

const cookieName = "huiyinli_session";
const ttlSeconds = 60 * 60; // 本地练习中，登录后固定有效 1 小时
const cookieOptions = {
  path: "/api", // 认证路由和用户路由都能收到
  httpOnly: true, // 浏览器脚本不能通过 document.cookie 读取
  sameSite: "Lax",
  secure: process.env.NODE_ENV === "production", // 本机使用 HTTP，生产环境必须用 HTTPS
} as const;

function buildSessionKey(sessionId: string) {
  const sessionIdHash = createHash("sha256").update(sessionId).digest("hex");
  return `session:${sessionIdHash}`; // Redis 键名不直接包含可登录的 Cookie 原值
}

export async function startSession(c: Context, userId: string) {
  const sessionId = randomBytes(32).toString("hex"); // 每次登录都生成新的随机会话 ID
  const sessionKey = buildSessionKey(sessionId);
  const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds; // Unix 秒，重试也不延长有效期
  const saved = await runRedis((r) => r.set(sessionKey, userId, "EXAT", expiresAt), true);
  if (saved !== "OK") return false; // 写入失败时不签发 Cookie

  const previousSessionId = getCookie(c, cookieName); // Cookie 中保存的是上一次的会话 ID
  if (previousSessionId) {
    const deleted = await runRedis((r) => r.del(buildSessionKey(previousSessionId)), true);
    if (deleted === undefined) return false; // 登录成功前撤销这个客户端的旧会话
  }

  setCookie(c, cookieName, sessionId, { ...cookieOptions, maxAge: ttlSeconds }); // Max-Age 的单位是秒
  return true;
}

export async function endSession(c: Context) {
  const sessionId = getCookie(c, cookieName);
  if (sessionId) {
    const deleted = await runRedis((r) => r.del(buildSessionKey(sessionId)), true);
    if (deleted === undefined) return false; // 撤销失败时保留 Cookie，允许重试退出
  }

  deleteCookie(c, cookieName, cookieOptions); // 通知浏览器删除相同路径下的 Cookie
  return true; // 服务端已撤销或原本就没有这条记录
}

export async function getSessionUserId(c: Context, { clearExpiredCookie = true } = {}) {
  const sessionId = getCookie(c, cookieName);
  if (!sessionId) return null; // 未登录

  const userId = await runRedis((r) => r.get(buildSessionKey(sessionId)), true);
    if (userId === null && clearExpiredCookie) {
    deleteCookie(c, cookieName, cookieOptions); // 会话已过期或被撤销，清理旧 Cookie
  }

  return userId; // 字符串为用户 ID，null 表示未登录，undefined 表示 Redis 不可用
}
