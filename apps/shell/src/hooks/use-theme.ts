import { useAtom } from "jotai"; // 读取并更新 atom

import { themeAtom } from "@/atoms/theme"; // 引入主题原子

export function useTheme() {
  const [stored, setTheme] = useAtom(themeAtom);
  // stored：当前保存的主题偏好
  // setTheme：修改主题偏好的函数

  // 为后续 localStorage 持久化做准备
  // 如果读取到无效数据，默认跟随系统
  const theme = stored === "light" || stored === "dark" ? stored : "system";

  return { theme, setTheme } as const; // 对外暴露主题状态和修改方法
}
