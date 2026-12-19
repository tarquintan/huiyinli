import { queryOptions, useQuery } from "@tanstack/react-query";

import { getHealth } from "../api/health";

const healthKey = ["health"] as const; // 保持原缓存键不变

export function healthOptions() {
  return queryOptions({
    queryKey: healthKey,
    queryFn: ({ signal }) => getHealth(signal), // 将取消信号传给 fetch
    staleTime: 30_000, // 30 秒内保持新鲜
    gcTime: 300_000, // 无订阅者后保留 5 分钟
    retry: false, // 便于观察手动重连
  });
}

export function useHealth() {
  return useQuery(healthOptions()); // 让组件订阅同一条缓存
}
