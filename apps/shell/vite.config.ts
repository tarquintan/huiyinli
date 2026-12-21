import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)), // 始终以 Shell 的 src 为根目录
    },
  },

  plugins: [
    tanstackRouter({
      target: "react", // 指定 React 框架
      autoCodeSplitting: true, // 开启自动路由代码分割
    }),

    react(), // React 插件放在路由插件后面

    tailwindcss(), // 在开发和构建过程中处理 Tailwind CSS 样式
  ],

  server: {
    proxy: {
      "/api": "http://127.0.0.1:3000", // 保留原来的 Hono 代理
    },
  },
});
