import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient(); // 路由切换时复用同一份查询缓存
