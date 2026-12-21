import { QueryClientProvider } from "@tanstack/react-query";
import { Provider as JotaiProvider } from "jotai"; // 引入并重命名 Jotai Provider
import type { PropsWithChildren } from "react";

import { ThemeProvider } from "@/components/providers/theme-provider"; // 主题管理
import { queryClient } from "@/lib/query-client";

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      {/* 为 Shell 提供独立的 Jotai Store */}
      <JotaiProvider>
        {/* 统一管理整个应用的主题 */}
        <ThemeProvider>{children}</ThemeProvider>
      </JotaiProvider>
    </QueryClientProvider>
  );
}
