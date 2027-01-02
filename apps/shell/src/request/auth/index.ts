import { queryOptions } from "@tanstack/react-query";

import { getCurrentUser } from "@/request/auth/records";

export const currentUserOptions = queryOptions({
  queryKey: ["auth", "me"], // 顶栏、个人资料和路由共用这一条缓存
  queryFn: ({ signal }) => getCurrentUser(signal), // 将取消信号传给请求函数
  staleTime: 15_000, // 组件在 15 秒内可以复用结果
  retry: false, // 查询失败时由用户手动重试
});
