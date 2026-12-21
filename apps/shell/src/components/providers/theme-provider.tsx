import { type PropsWithChildren, useLayoutEffect } from "react";

import { useResolvedTheme } from "@/hooks/use-theme"; // 引入主题 Hook

export function ThemeProvider({ children }: PropsWithChildren) {
  const resolvedTheme = useResolvedTheme();
  // 获取当前实际生效的主题，只有 light 或 dark

  useLayoutEffect(() => {
    const root = document.documentElement;
    // 获取页面最外层的 html 元素

    root.classList.toggle("dark", resolvedTheme === "dark");
    // true 添加 dark 类，false 移除 dark 类

    root.style.colorScheme = resolvedTheme;
    // 同步浏览器原生表单、滚动条等控件的配色
  }, [resolvedTheme]);
  // 首次挂载或实际配色变化时立即应用

  return children; // 渲染内部的所有子组件
}
