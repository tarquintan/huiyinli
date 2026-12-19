import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import "./index.css";
import App from "./App.tsx";

const queryClient = new QueryClient(); // 创建全局查询客户端，负责管理查询和缓存

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    {/* 将 QueryClient 提供给整个 React 组件树 */}
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
