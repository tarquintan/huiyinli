import { atom } from "jotai"; // 引入 Jotai 创建原子的函数

export type ThemePreference = "light" | "dark" | "system";
// 定义主题偏好的联合类型，只允许这三个值

export const themeAtom = atom<ThemePreference>("system");
// 创建主题状态，默认跟随系统
// 在组件外部创建，确保多个组件引用同一个 atom
