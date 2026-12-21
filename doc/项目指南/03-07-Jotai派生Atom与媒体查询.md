# 03-07 回音里｜用 Jotai 派生实际主题，共享媒体查询

[项目目录](README.md) · [上一课 · 主题偏好与持久化](03-06-Jotai主题切换.md) · [V1 进度](08-V1开发与验收.md)

```text
apps/shell/src/
├── atoms/
│   ├── media-query.ts                 # 新增，把媒体查询封装成可复用的 Atom
│   └── theme.ts                       # 修改，统一校验偏好，计算实际配色
├── hooks/
│   └── use-theme.ts                   # 修改，分别提供偏好读写和实际配色订阅
└── components/
    └── providers/
        └── theme-provider.tsx         # 修改，将实际配色同步到 html
```

**进度**　2026-12-21，原项目已完成第 2～6 节的功能验收。下图是当前实现。ThemeProvider 文件末尾换行已通过复验，见 [ISSUE-002](10-开发问题记录.md)。下一课学习[语义化颜色与 light-dark()](03-08-语义化颜色与light-dark.md)。

## 1. 先预测一次切换

选中「跟随系统」，系统从浅色切到深色。顶栏仍应高亮「跟随系统」，页面却要变深。**持久化只记录用户的选择，页面颜色由 Jotai 根据选择和当前系统外观计算。** 这种从其他 Atom 读值并计算结果的 Atom 叫派生 Atom。

上一课把这条规则写在 ThemeProvider 的 `applyTheme()` 中。它已经能改变整页颜色。假如下一步 Canvas 也想知道该用哪种颜色绘图，就需要一个能从 React 组件中直接读取的结果。本课把计算移到 `resolvedThemeAtom`，浏览器监听交给公共媒体查询 Atom，Provider 保留操作 DOM 的部分。

![从用户的三种偏好得到页面的两种配色，虚线仅在跟随系统时生效](图解/03-派生主题.png)

看图中的虚线。只有执行到 `get(systemPrefersDarkAtom)`，本次计算才依赖系统外观。选中固定配色时提前返回，Jotai 会在重新计算后移除这条依赖。这样一来，系统切换不会改变固定配色。参见 [Jotai 派生 Atom](https://jotai.org/docs/core/atom) 和 [依赖跟踪](https://jotai.org/docs/core/use-atom#how-atom-dependency-works)。整理到飞书时可使用[这张图的 Mermaid 源码](图解/源码/03-派生主题.mmd)。

## 2. 手动新建 atoms/media-query.ts

先解决如何让 Jotai 得知系统变了。[matchMedia](https://developer.mozilla.org/zh-CN/docs/Web/API/Window/matchMedia) 返回一个媒体查询对象，`matches` 是当前的布尔值，匹配状态改变时会触发 `change`。只在派生函数里调用 `window.matchMedia(query).matches` 能读到一次外观，但浏览器事件还需要有人转成 Atom 更新。

```ts
import { atom, type Atom } from "jotai";

// 同一个查询复用同一个 Atom，项目只传入固定的媒体查询字符串
const mediaQueryAtoms = new Map<string, Atom<boolean>>();

export function getMediaQueryAtom(query: string): Atom<boolean> {
  const cached = mediaQueryAtoms.get(query);
  if (cached) return cached; // 多个组件或派生 Atom 可以共享同一份订阅

  const media = typeof window === "undefined" ? undefined : window.matchMedia?.(query);
  // 获取媒体查询对象，例如操作系统的深色模式媒体查询对象

  const matchesAtom = atom(media?.matches ?? false); // 首次渲染就能读到当前结果

  matchesAtom.onMount = (setMatches) => {
    if (!media) return; // 没有浏览器媒体查询能力时使用默认值

    const update = () => setMatches(media.matches); // 把浏览器当前的匹配结果写入 Atom

    media.addEventListener("change", update); // 监听媒体查询变化
    update(); // 重新订阅时立即校准，补上未监听期间发生的变化

    return () => media.removeEventListener("change", update);
    // 切换主题模式或者组件卸载时，最后一个订阅离开后清理事件监听
  };

  mediaQueryAtoms.set(query, matchesAtom);
  return matchesAtom; // 对外只提供 Atom<boolean>，调用方只读
}
```

**把创建和订阅分开看。** 第一次调用 `getMediaQueryAtom(query)` 就会读一次初值。Map 缓存的是 Atom 对象，实际值由各自的 Jotai Store 管理。同一 Store 中第一处订阅让 [onMount](https://jotai.org/docs/core/atom#onmount-property) 注册监听，最后一处订阅离开时执行清理。开发模式的 StrictMode 可能立即卸载再挂载，检查稳定后的活动监听数即可。

**自己推演一下 `update()` 的作用。** 系统原先是浅色。网页固定浅色后，系统改为深色。此时没有其他订阅，旧 Atom 里仍可能是 `false`。改回「跟随系统」时，刚刚的系统变化已经发生，浏览器不会为新监听器重放那次事件。立即调用 `update()` 会把当前的 `true` 补进来。

这个方法也能用来观察 `(prefers-reduced-motion: reduce)`。调用两次相同的查询会复用同一个 Atom。Map 会保留创建过的条目，适合这里有限的固定查询。若只是根据屏幕宽度调整布局，用 CSS 媒体查询就够了。

## 3. 修改 atoms/theme.ts

保留上一课的存储键、默认值、JSON 编解码和 `getOnInit`。把旧的存储 Atom 重命名为文件内部的 `storedThemeAtom`，对外仍导出 `themeAtom`。把原来 Hook 中的校验放到这里，按钮和页面就能用同一条回退规则。下面是合并后的完整文件。

```ts
import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils"; // 引入 Jotai 创建原子的函数，自动读写本地存储

import { getMediaQueryAtom } from "@/atoms/media-query";

export type ThemePreference = "light" | "dark" | "system";
// 定义主题偏好的联合类型，只允许这三个值

export type ResolvedTheme = Exclude<ThemePreference, "system">; // 实际配色只有浅色和深色

// 创建主题状态，默认跟随系统
// 在组件外部创建，确保多个组件引用同一个 atom
const storedThemeAtom = atomWithStorage<ThemePreference>(
  "huiyinli:theme", // localStorage 中保存主题偏好的键
  "system", // 没有保存过偏好时，默认跟随系统
  undefined, // 使用 Jotai 默认的 localStorage 和 JSON 编解码
  { getOnInit: true }, // 初始化时就读取已保存的偏好
);

export const themeAtom = atom(
  (get): ThemePreference => {
    const stored = get(storedThemeAtom); // stored：当前保存的主题偏好
    // 如果读取到无效数据，默认跟随系统
    return stored === "light" || stored === "dark" ? stored : "system";
  },
  (_get, set, next: ThemePreference) => set(storedThemeAtom, next), // 只保存用户选择
);

const systemPrefersDarkAtom = getMediaQueryAtom("(prefers-color-scheme: dark)");
// 复用公共媒体查询 Atom，系统偏好深色时为 true

export const resolvedThemeAtom = atom((get): ResolvedTheme => {
  const theme = get(themeAtom); // 获取用户当前选择的主题偏好

  if (theme !== "system") return theme;
  // 固定浅色或深色时，无需监听操作系统变化

  return get(systemPrefersDarkAtom) ? "dark" : "light"; // 只有跟随系统才读取这个 Atom
});
```

- **可读写派生 Atom** 用 `atom(read, write)`。读 `themeAtom` 时先校验保存值。写入时，按钮传入的 `next` 由 `set(storedThemeAtom, next)` 交给 [atomWithStorage](https://jotai.org/docs/utilities/storage) 持久化。这里只接收三种偏好，`_get` 表示写入时用不到旧值。无效数据读取时按 system 处理，用户重新选择后才写入新值。
- **只读派生 Atom** 用 `atom(read)`。`get(themeAtom)` 每次都会执行，`get(systemPrefersDarkAtom)` 只在跟随系统时执行。若把两次 `get` 都写在判断之前，固定模式下也会保持对系统外观的依赖。
- `Exclude<ThemePreference, "system">` 在类型里去掉 system。运行时由上面的分支保证实际颜色只能是 light 或 dark。无需为 `resolvedThemeAtom` 增加本地存储键，也无需用 Effect 把结果写回偏好。

### 跟着一次点击读代码

假设系统已是深色，网页固定浅色。点「跟随系统」时，`setTheme("system")` 让 `themeAtom` 的写入函数收到 `next = "system"`，随后 `set(storedThemeAtom, next)` 保存这个偏好。订阅了 `resolvedThemeAtom` 的组件会得到 dark。系统切回浅色后，计算结果变成 light，存储中的 `"system"` 和按钮选中项都不变。

**只做完第 3 节时怎么检查？** 在 `apps/shell` 运行 `bun run build`。点选三种偏好后分别刷新，原有选中态与配色应继续正常工作。这时旧 Hook 仍会再校验一次，ThemeProvider 仍在自己监听系统。定义 `resolvedThemeAtom` 只提供了计算方法，页面要到第 4～5 节才订阅它。先不要删旧监听，也不要给 Provider 加第二份监听。

## 4. 修改 hooks/use-theme.ts

`themeAtom` 已经把无效值处理为 system。把原来的 `[stored, setTheme]` 改为 `[theme, setTheme]`，删掉重复的三元判断。保留顶栏的 `useTheme()` 调用，在同一文件里加一个只读 Hook。

```ts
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
```

`useAtom` 返回值和更新函数组成的数组，`useAtomValue` 直接返回当前值。顶栏需要读取和修改偏好，继续使用 `const { theme, setTheme } = useTheme()`。第 5 节的 Provider 只读取配色，写成 `const resolvedTheme = useResolvedTheme()`，这里直接拿到字符串。参见 [Jotai 的 Hook 选择指南](https://jotai.org/docs/core/use-atom#choosing-a-hook)。

**为什么拆成两个 Hook？** 如果把两个 Atom 都放进 `useTheme()`，即使顶栏只解构出 `theme` 和 `setTheme`，内部两次订阅仍然会执行。分开后，顶栏只订阅偏好，Provider 只订阅配色。

| 依次操作               | `useTheme().theme` | `useResolvedTheme()` |
| ---------------------- | ------------------ | -------------------- |
| 系统浅色，网页跟随系统 | system             | light                |
| 系统改成深色           | system             | dark                 |
| 网页手动选深色         | dark               | dark                 |

**本节自查**　在 `apps/shell` 执行 `bun run build`，确认顶栏仍能切换并在刷新后恢复偏好。本节只导出了 `useResolvedTheme`，要等组件调用时才会订阅。下一节再让 ThemeProvider 调用它并同时移除原有的 `matchMedia` 监听。

## 5. 修改 components/providers/theme-provider.tsx

用下面的内容替换原来的主题同步逻辑。原先的媒体查询、监听和清理已移到第 2 节，主题判断移到第 3 节。保留 `useLayoutEffect` 同步根元素，移除旧的 `applyTheme()` 和监听代码，避免重复订阅。

```tsx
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
```

### 为什么依赖数组里只放 resolvedTheme？

假设系统是深色，网页也在跟随系统。用户点「深色」时，偏好从 system 变为 dark，顶栏应换选中项。实际配色一直是 dark，Provider 已挂载时无需再次更新根元素。此时派生 Atom 也不再读取系统外观，若没有其他订阅者，媒体查询 Atom 会清理监听。

这时把系统切到浅色，网页仍保持深色。再点「跟随系统」，媒体查询 Atom 重新订阅并读取最新值，`resolvedTheme` 变为 light。React 在提交后、浏览器重绘前执行 [useLayoutEffect](https://react.dev/reference/react/useLayoutEffect)，移除根元素的 `dark` 类并同步 [color-scheme](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/color-scheme)。`classList.toggle` 的第二个参数明确指定是否添加这个类，多次应用同一个配色也不会把它反转。

Provider 现在只把实际配色写入 DOM，事件的注册和清理留在 `media-query.ts` 的 [onMount](https://jotai.org/docs/core/atom#onmount-property) 中。保留顶栏的 `useTheme()`、AppProviders 以及 index.html 的首屏脚本。脚本在 React 加载前先设置一次配色，不注册监听。语义色和 `light-dark()` 留待主题回归通过后再做。

## 6. 在浏览器里验证

在 `apps/shell` 运行已有的 `bun run dev`，已有开发服务时直接打开首页。按顺序操作，**中途不要刷新**。重点是第 3～4 步。

| 步骤 | 操作                       | 高亮按钮 | 实际配色 | 活动监听数 |
| ---- | -------------------------- | -------- | -------- | ---------- |
| 1    | 系统浅色，网页选择跟随系统 | 跟随系统 | light    | 1          |
| 2    | 网页固定浅色               | 浅色     | light    | 0          |
| 3    | 系统切到深色               | 浅色     | light    | 0          |
| 4    | 网页切回跟随系统           | 跟随系统 | dark     | 1          |
| 5    | 系统切回浅色               | 跟随系统 | light    | 1          |

表中的监听数假设当前只有主题依赖这条查询。可以在 `media.addEventListener` 和清理函数处打断点，观察订阅的开始和结束。不要在控制台重新调用 matchMedia 去数监听，它会返回新的查询对象。

每一步可以在浏览器控制台运行以下表达式。第 4 步应看到 `'"system"'`、`true`、`"dark"` 和 `true`。首次访问且还没有选择过偏好时，存储值可以为 `null`。

```js
({
  saved: localStorage.getItem("huiyinli:theme"), // 保留 JSON 引号，例如 '"system"'
  systemDark: window.matchMedia("(prefers-color-scheme: dark)").matches, // 系统外观
  applied: document.documentElement.style.colorScheme, // 实际配色
  darkClass: document.documentElement.classList.contains("dark"), // shadcn 深色类
});
```

最后打开同源的第二个标签页，手选深色，确认另一页同步。刷新后应恢复偏好，进入没有顶栏的登录页也应生效。继续按[上一课第 7 节](03-06-Jotai主题切换.md)复查首屏、异常存储值和窄屏。运行 Shell 的项目脚本检查类型和构建。

```bash
bun run build
```

在仓库根目录检查代码和格式。

```bash
bun run lint
bun run fmt:check
```

## 7. 验证记录

- 2026-12-21，隔离副本使用 Jotai 3.1.0、Vite 8.4.4 和 Chrome 159。四个练习文件及已有的 AppProviders 末尾换行在副本中整理后，Shell 构建、lint 与格式检查通过。
- 开发模式和生产预览均通过固定配色、切回跟随系统时重新读值、跨标签页同步、刷新恢复、非法值回退、删除键、登录注册及 320px 和 375px 宽度检查。生产预览延迟主脚本的七组输入在 React 挂载前后配色一致。
- 另用同一 [Jotai Store](https://jotai.org/docs/core/store) 同时订阅派生主题与原始媒体查询，活动监听数为 1。固定网页配色后独立订阅仍在，监听数保持 1。移除独立订阅后降为 0。重新订阅得到最新值，最终取消全部订阅后为 0。
- 2026-12-21，原项目第 2 节已完成。Shell 类型检查及构建、根目录 lint 和 `media-query.ts` 单文件格式检查通过。Chrome 直接加载该文件，在同一 Store 订阅两次同一查询，活动监听数依次为 0 → 1 → 1 → 1 → 0。取消全部订阅后将系统从浅色改成深色，重新订阅立即读到 true，最后清理回 0。减少动画查询独立更新，无 window 时返回 false。
- 2026-12-21，原项目第 3 节已完成。Shell 构建与 lint 通过，开发和生产预览通过刷新恢复、跨标签页和无效偏好检查。独立 Store 订阅原项目的 `resolvedThemeAtom` 时，固定浅色有 0 个系统监听，切回跟随系统后有 1 个并立即读到最新深色。系统切回浅色时存储仍为 `"system"`。
- 2026-12-21，原项目第 4 节已完成。独立 React 页面直接加载项目中的两个 Hook 和顶栏，验证了第 4 节表中的三组结果、无效值回退及卸载清理。Shell 开发模式与生产预览通过切换、刷新恢复、跨标签页和窄屏检查。构建、lint 与 86 个文件的格式检查通过，见 [ISSUE-002](10-开发问题记录.md)。
- 2026-12-21，原项目第 5～6 节功能验收通过。系统深色时从跟随系统切到固定深色，监听数从 1 降到 0，根元素没有重复调用 `classList.toggle`。把系统改成浅色再切回跟随系统，监听数恢复为 1，根元素移除深色类。开发和生产预览中刷新恢复、同源标签页同步、账号路由、异常值、窄屏检查通过。生产预览七组延迟加载输入在 React 接管前后配色一致。构建和 lint 通过，格式另见 [ISSUE-002](10-开发问题记录.md)。
