import { atom } from "jotai"; // 创建普通 Atom 和派生 Atom
import { atomWithStorage } from "jotai/utils"; // 引入 Jotai 创建原子的函数，自动读写本地存储

import { getMediaQueryAtom } from "@/atoms/media-query"; // 引入公共媒体查询 Atom

export type ThemePreference = "light" | "dark" | "system";
// 定义主题偏好的联合类型，只允许这三个值

export type ResolvedTheme = Exclude<ThemePreference, "system">;
// 从主题偏好类型中排除 system，实际配色只有 light 和 dark

// 创建主题状态，默认跟随系统
// 在组件外部创建，确保多个组件引用同一个 atom
const storedThemeAtom = atomWithStorage<ThemePreference>(
  "huiyinli:theme", // localStorage 中保存主题偏好的键
  "system", // 没有保存过偏好时，默认跟随系统
  undefined, // 使用 Jotai 默认的 localStorage 和 JSON 编解码
  { getOnInit: true }, // 初始化时就读取已保存的偏好
);

// 创建可读写派生 Atom
export const themeAtom = atom(
  (get): ThemePreference => {
    // 第一个函数负责读取状态

    const stored = get(storedThemeAtom);
    // 获取当前保存的主题偏好，并建立依赖关系

    return stored === "light" || stored === "dark" ? stored : "system";
    // 如果读取到无效数据，默认跟随系统
  },

  (_get, set, next: ThemePreference) => {
    // 第二个函数负责修改状态
    // _get：本次写入不需要读取旧值
    // set：修改其他 Atom 的函数
    // next：用户传入的新主题偏好

    set(storedThemeAtom, next);
    // 更新持久化 Atom，自动同步到 localStorage
  },
);

// 获取操作系统的深色模式偏好
const systemPrefersDarkAtom = getMediaQueryAtom("(prefers-color-scheme: dark)");
// 复用刚刚创建的公共媒体查询 Atom，系统偏好深色时为 true

// 创建只读派生 Atom，计算当前实际生效的主题
export const resolvedThemeAtom = atom((get): ResolvedTheme => {
  const theme = get(themeAtom);
  // 获取用户当前选择的主题偏好

  if (theme !== "system") return theme;
  // 固定浅色或深色时，直接返回用户选择的主题

  return get(systemPrefersDarkAtom) ? "dark" : "light";
  // 只有跟随系统时，才读取操作系统的主题偏好
});
