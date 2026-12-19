import { queryOptions } from "@tanstack/react-query";

import { healthKey } from "@/request/health/query-keys";
import { getHealth } from "@/request/health/records";

export function healthOptions() {
  return queryOptions({
    queryKey: healthKey,
    queryFn: ({ signal }) => getHealth(signal), // 将取消信号传给 fetch
    staleTime: 30_000, // 30 秒内保持新鲜
    gcTime: 300_000, // 无订阅者后保留 5 分钟
    retry: false, // 便于观察手动重连
  });
}
