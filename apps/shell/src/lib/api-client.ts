export async function requestJson<T>(
  path: string, // 例如 /api/health
  options?: RequestInit, // 透传 fetch 的选项，包括 signal
): Promise<T> {
  const response = await fetch(path, options);

  if (!response.ok) {
    const body: unknown = await response.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) return null; // 兼容空响应和网关的 HTML 错误页
      throw error; // 保留取消请求等异常
    });

    if (
      body &&
      typeof body === "object" &&
      "message" in body &&
      typeof body.message === "string" &&
      body.message.trim()
    ) {
      throw new Error(body.message); // 使用后端允许公开的错误提示
    }

    throw new Error(`请求失败：${response.status}`); // HTTP 状态异常
  }

  return response.json(); // 解析 JSON 响应，保留接口返回的完整结构
}
