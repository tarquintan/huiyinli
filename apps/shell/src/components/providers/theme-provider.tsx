import { type PropsWithChildren, useLayoutEffect } from "react";

import { useTheme } from "@/hooks/use-theme"; // 引入主题 Hook

export function ThemeProvider({ children }: PropsWithChildren) {
  const { theme } = useTheme(); // 获取用户当前选择的主题偏好

  useLayoutEffect(() => {
    const root = document.documentElement; // 获取页面最外层的 html 元素

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    // 获取操作系统的深色模式媒体查询对象

    function applyTheme() {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      // 用户选择深色，或者选择跟随系统且系统当前为深色

      root.classList.toggle("dark", dark);
      // true 添加 dark 类，false 移除 dark 类

      root.style.colorScheme = dark ? "dark" : "light";
      // 同步浏览器原生表单、滚动条等控件的配色
    }

    applyTheme(); // 首次挂载或主题偏好变化时立即应用

    if (theme !== "system") return;
    // 固定浅色或深色时，无需监听操作系统变化

    media.addEventListener("change", applyTheme);
    // 监听操作系统主题变化

    return () => media.removeEventListener("change", applyTheme);
    // 切换主题模式或者组件卸载时清理事件监听
  }, [theme]); // 主题偏好发生变化时重新执行

  return children; // 渲染内部的所有子组件
}
