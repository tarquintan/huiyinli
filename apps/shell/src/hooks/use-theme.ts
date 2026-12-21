import { useAtom, useAtomValue } from "jotai"; // 读取并更新 atom

import { resolvedThemeAtom, themeAtom } from "@/atoms/theme"; // 引入主题原子

export function useTheme() {
  const [theme, setTheme] = useAtom(themeAtom);
  // theme：当前主题偏好，light、dark 或 system
  // setTheme：修改主题偏好的函数

  // localStorage 持久化由 storedThemeAtom 负责
  // 如果读取到无效数据，themeAtom 会默认跟随系统
  return { theme, setTheme } as const; // 对外暴露主题状态和修改方法
}

export function useResolvedTheme() {
  return useAtomValue(resolvedThemeAtom);
  // 只订阅实际配色，返回 light 或 dark
}
