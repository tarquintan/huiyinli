import { randomBytes } from "node:crypto";

import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";

const cookieName = "huiyinli_session";
const ttlSeconds = 60 * 60; // 本地练习中，登录后固定有效 1 小时
const cookieOptions = {
  path: "/api", // 认证路由和用户路由都能收到
  httpOnly: true, // 浏览器脚本不能通过 document.cookie 读取
  sameSite: "Lax",
  secure: process.env.NODE_ENV === "production", // 本机使用 HTTP，生产环境必须用 HTTPS
} as const;

type Session = { userId: string; expiresAt: number };
const sessions = new Map<string, Session>(); // 模块内共用，重启进程后清空

export function startSession(c: Context, userId: string) {
  const now = Date.now();
  const previousId = getCookie(c, cookieName);
  if (previousId) sessions.delete(previousId); // 登录成功后撤销这个客户端的旧会话

  for (const [id, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(id); // 小项目在登录时顺便清理过期数据
  }

  const id = randomBytes(32).toString("hex"); // 每次登录都生成新的随机 ID
  sessions.set(id, { userId, expiresAt: now + ttlSeconds * 1000 }); // Date.now() 的单位是毫秒
  setCookie(c, cookieName, id, { ...cookieOptions, maxAge: ttlSeconds }); // Max-Age 的单位是秒
}

export function endSession(c: Context) {
  const id = getCookie(c, cookieName);
  if (id) sessions.delete(id); // 服务端撤销，旧 ID 不能继续使用
  deleteCookie(c, cookieName, cookieOptions); // 通知浏览器删除相同路径下的 Cookie
}

export function getSessionUserId(c: Context) {
  const id = getCookie(c, cookieName);
  if (!id) return;

  const session = sessions.get(id);
  if (!session || session.expiresAt <= Date.now()) {
    endSession(c); // 即使客户端仍带着旧 Cookie，服务端也会检查有效期
    return;
  }

  return session.userId; // 只信任服务端记录的用户 ID
}
