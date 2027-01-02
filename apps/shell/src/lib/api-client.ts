export class ApiError extends Error {
  readonly status: number; // HTTP 状态码
  readonly code?: string; // 后端返回的业务错误码，可能不存在

  constructor(status: number, message: string, code?: string) {
    super(message); // 保留原有页面读取的 error.message
    this.status = status; // 状态码
    this.code = code; // 业务码
  }
}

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

    const error = body && typeof body === "object" ? body : null;
    const code =
      error && "code" in error && typeof error.code === "string" ? error.code : undefined;
    const message =
      error && "message" in error && typeof error.message === "string" && error.message.trim()
        ? error.message // 使用后端允许公开的错误提示
        : `请求失败：${response.status}`; // HTTP 状态异常

    throw new ApiError(response.status, message, code);
  }

  return response.json(); // 解析 JSON 响应，保留接口返回的完整结构
}
