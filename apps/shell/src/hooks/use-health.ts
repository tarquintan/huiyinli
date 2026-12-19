import { useQuery } from "@tanstack/react-query";

import { healthOptions } from "@/request/health";

export function useHealth() {
  return useQuery(healthOptions()); // 让组件订阅同一条缓存
}
