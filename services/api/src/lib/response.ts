import type { Context } from "hono";

// 每个错误码对应一个 HTTP 状态码和一条可以公开的提示
const errors = {
  INVALID_JSON: { status: 400, message: "请求体不是有效的 JSON" },
  INVALID_REGISTER_INPUT: { status: 400, message: "注册信息格式错误" },
  INVALID_LOGIN_INPUT: { status: 400, message: "登录信息格式错误" },
  INVALID_PROFILE_INPUT: { status: 400, message: "请检查昵称、头像地址或个人简介" },
  INVALID_NOTIFICATION_IDS: { status: 400, message: "请提交 1 到 20 个有效的通知 ID" },
  INVALID_CREDENTIALS: { status: 401, message: "用户名或密码错误" }, // 不区分账号不存在和密码错误
  UNAUTHENTICATED: { status: 401, message: "请先登录" }, // 没有有效的登录会话
  USERNAME_TAKEN: { status: 409, message: "用户名已被使用" },
  BODY_TOO_LARGE: { status: 413, message: "请求体过大" },
  UNSUPPORTED_MEDIA_TYPE: { status: 415, message: "请使用 application/json" },
  INVALID_USER_ID: { status: 400, message: "用户 ID 格式错误" },
  USER_NOT_FOUND: { status: 404, message: "用户不存在" },
  ROUTE_NOT_FOUND: { status: 404, message: "接口不存在" },
  DATABASE_UNAVAILABLE: { status: 503, message: "数据库暂不可用" },
  SESSION_UNAVAILABLE: { status: 503, message: "会话服务暂不可用，请稍后重试" },
  INTERNAL_ERROR: { status: 500, message: "服务器内部错误" },
} as const; // 保留 400、404 等字面量类型

type ErrorCode = keyof typeof errors; // 只允许使用上面定义的错误码

export function ok<T>(c: Context, data: T, status: 200 | 201 = 200) {
  return c.json({ success: true, data }, status); // 默认返回 200，创建成功时传 201
}

export function fail(c: Context, code: ErrorCode) {
  const { status, message } = errors[code];
  return c.json({ success: false, code, message }, status);
}
