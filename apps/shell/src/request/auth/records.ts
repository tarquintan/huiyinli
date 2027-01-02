import { ApiError, requestJson } from "@/lib/api-client";

type LoginInput = {
  username: string;
  password: string;
};

export async function login(input: LoginInput) {
  const result = await requestJson<{ success: true; data: { id: string } }>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input), // 只提交用户名和密码，密码保留原始空格
  });

  if (result?.success !== true || typeof result.data?.id !== "string" || !result.data.id) {
    throw new Error("登录响应异常");
  }

  return result.data; // 会话 Cookie 由浏览器管理
}

// 当前登录用户的公开资料
type CurrentUser = {
  id: string;
  nickname: string;
  avatarUrl: string | null;
  bio: string | null;
};

export async function getCurrentUser(signal?: AbortSignal) {
  try {
    const result = await requestJson<{ success: true; data: CurrentUser }>("/api/users/me", {
      signal, // 支持取消查询，浏览器自动携带同源会话 Cookie
    });

    // 泛型只提供类型提示，仍需检查实际响应
    const user = result?.data;
    if (
      result?.success !== true ||
      typeof user?.id !== "string" ||
      !user.id ||
      typeof user.nickname !== "string" ||
      !user.nickname.trim() ||
      !(user.avatarUrl === null || typeof user.avatarUrl === "string") ||
      !(user.bio === null || typeof user.bio === "string")
    ) {
      throw new Error("当前用户响应异常");
    }

    return user;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401 && error.code === "UNAUTHENTICATED") {
      return null; // 只有明确没有有效会话时，才视为访客
    }

    throw error; // 服务故障、网络错误和取消请求继续交给 Query
  }
}

export async function logout() {
  const result = await requestJson<{ success: true; data: null }>("/api/auth/logout", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}", // 当前退出接口要求 JSON 请求
  });

  if (result?.success !== true || result.data !== null) throw new Error("退出响应异常");
}
