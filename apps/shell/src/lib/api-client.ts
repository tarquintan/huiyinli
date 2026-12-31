export async function requestJson<T>(
  path: string, // 例如 /api/health
  options?: RequestInit, // 透传 fetch 的选项，包括 signal
): Promise<T> {
  const response = await fetch(path, options);

  if (!response.ok) {
    throw new Error(`请求失败：${response.status}`); // HTTP 状态异常
  }

  return response.json(); // 解析 JSON 响应，保留接口返回的完整结构
}
