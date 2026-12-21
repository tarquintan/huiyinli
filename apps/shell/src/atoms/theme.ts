import { atomWithStorage } from "jotai/utils"; // 引入 Jotai 创建原子的函数，自动读写本地存储

export type ThemePreference = "light" | "dark" | "system";
// 定义主题偏好的联合类型，只允许这三个值

// 创建主题状态，默认跟随系统
// 在组件外部创建，确保多个组件引用同一个 atom
export const themeAtom = atomWithStorage<ThemePreference>(
  "huiyinli:theme", // localStorage 中保存主题偏好的键
  "system", // 没有保存过偏好时，默认跟随系统
  undefined, // 使用 Jotai 默认的 localStorage 和 JSON 编解码
  { getOnInit: true }, // 初始化时就读取已保存的偏好
);