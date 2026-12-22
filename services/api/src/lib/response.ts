import type { Context } from "hono";

// 每个错误码对应一个 HTTP 状态码和一条可以公开的提示
const errors = {
  INVALID_USER_ID: { status: 400, message: "用户 ID 格式错误" },
  USER_NOT_FOUND: { status: 404, message: "用户不存在" },
  ROUTE_NOT_FOUND: { status: 404, message: "接口不存在" },
  DATABASE_UNAVAILABLE: { status: 503, message: "数据库暂不可用" },
  INTERNAL_ERROR: { status: 500, message: "服务器内部错误" },
} as const; // 保留 400、404 等字面量类型

type ErrorCode = keyof typeof errors; // 只允许使用上面定义的错误码

export function ok<T>(c: Context, data: T) {
  return c.json({ success: true, data }); // 默认返回 200
}

export function fail(c: Context, code: ErrorCode) {
  const { status, message } = errors[code];
  return c.json({ success: false, code, message }, status);
}
