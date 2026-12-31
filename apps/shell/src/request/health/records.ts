import { requestJson } from "@/lib/api-client";

export interface HealthResponse {
  success: boolean; // 请求是否成功
  name: string; // 服务名称
  status: string; // 服务运行状态
  timestamp: number; // 服务器时间戳
}

export async function getHealth(
  signal?: AbortSignal, // 接收 TanStack Query 提供的取消信号
): Promise<HealthResponse> {
  const result = await requestJson<HealthResponse>("/api/health", {
    signal, // 请求取消时，Fetch 也会停止
  });

  if (
    result?.success !== true ||
    result.status !== "healthy" ||
    typeof result.name !== "string" ||
    !Number.isFinite(result.timestamp)
  ) {
    throw new Error("服务状态异常"); // 业务状态异常
  }

  return result; // 返回数据，由 TanStack Query 接管缓存
}
