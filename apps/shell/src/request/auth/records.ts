import { requestJson } from "@/lib/api-client";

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
