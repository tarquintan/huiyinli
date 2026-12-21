# 03-06 回音里｜用 Jotai 切换主题并记住偏好

[项目目录](README.md) · [上一课：共享按钮](03-05-Tailwind与shadcn.md) · [V1 进度](08-V1开发与验收.md)

**进度**　2026-12-21，原项目已安装 Jotai 3.1.0，完成普通 themeAtom 和 useTheme。直接从第 3 节开始，在社区顶栏观察按钮选中态。第 4～6 节再接通全局主题和持久化。

## 1. 先分清用户选择和页面配色

假设你昨晚选择「跟随系统」，系统当时是深色。今天打开网页时系统已切换到浅色。页面应该变成浅色，按钮仍选中「跟随系统」。这就是为什么要保存 `system`。

| 用户选择 | 保存的偏好 | 系统浅色时 | 系统深色时 |
| -------- | ---------- | ---------- | ---------- |
| 浅色     | light      | 浅色       | 浅色       |
| 深色     | dark       | 深色       | 深色       |
| 跟随系统 | system     | 浅色       | 深色       |

![主题偏好与实际配色的关系](图解/03-Jotai主题.png)

### 安装

只在 `apps/shell` 执行，示例用 [Jotai 官网](https://jotai.org/) 的包名和 [Bun add](https://bun.com/docs/pm/cli/add) 的安装语法。Jotai 首页展示了 npm、Yarn 和 pnpm 的写法，下面是同等的 Bun 写法。副本解析到 Jotai 3.1.0，无需额外参数。

```bash
bun add jotai
```

Bun 会更新 Shell 的 package.json 和根目录 bun.lock。确认 jotai 在 Shell 的 dependencies 中。共享 UI 包已有 Button、浅色变量和 .dark 变量，在本课中不修改。下面的目录和文件手动创建或合并，空文件无法提供对应导出。

```text
apps/shell/
├── index.html                                   # 第 6 节可选，减少首屏闪色
└── src/
    ├── atoms/theme.ts                           # 新建，偏好定义
    ├── hooks/use-theme.ts                       # 新建，读写与校验
    └── components/
        ├── core/
        │   ├── actions/theme-switcher.tsx       # 新建，三种模式按钮
        │   └── shell/community-layout.tsx       # 修改，放入顶栏
        └── providers/
            ├── theme-provider.tsx               # 新建，同步系统与 html
            └── app-providers.tsx                # 修改，覆盖全部路由
```

## 2. 先用普通 atom 学习共享状态

新建 `src/atoms/theme.ts`。第一轮故意只存在内存里。第 5 节会在同一个文件换成带持久化的版本。想直接实现最终效果，可以一开始就用第 5 节的文件内容。

```ts
import { atom } from "jotai";

export type ThemePreference = "light" | "dark" | "system"; // 用户可选的三种偏好

export const themeAtom = atom<ThemePreference>("system"); // 在组件外创建，所有使用者引用同一个 atom
```

新建 `src/hooks/use-theme.ts`。对比 useState，useAtom 接收一个共享的 atom 配置，返回当前值和更新函数。组件在同一个 Store 中读取同一个 atom，就能看到同一份偏好。后面切换存储方案时，调用方继续用这个 Hook。

```ts
import { useAtom } from "jotai";

import { themeAtom } from "@/atoms/theme";

export function useTheme() {
  const [stored, setTheme] = useAtom(themeAtom); // 订阅同一个 atom，第 5 节起自动持久化

  // localStorage 里的值可能被手动修改，未知值和 system 都按跟随系统处理
  const theme = stored === "light" || stored === "dark" ? stored : "system";

  return { theme, setTheme } as const;
}
```

这里的校验会把无效值按 system 显示。TypeScript 约束编写代码时传入的值，浏览器里已有的数据仍需运行时检查。只读时可用 `useAtomValue`，只写时可用 `useSetAtom`。本课让两个组件复用同一份校验逻辑。参考 [atom](https://jotai.org/docs/core/atom) · [useAtom](https://jotai.org/docs/core/use-atom)。

## 3. 让按钮修改偏好

本批新建一个组件，修改一个布局。已有的 atom 和 Hook 保持不变。

```text
apps/shell/src/
├── atoms/
│   └── theme.ts                   # 复用，保存当前偏好
├── hooks/
│   └── use-theme.ts               # 复用，读取和更新偏好
└── components/
    └── core/
        ├── actions/
        │   └── theme-switcher.tsx # 新建，选择浅色、深色或跟随系统
        └── shell/
            └── community-layout.tsx # 修改，将切换按钮放到登录链接旁
```

新建 `src/components/core/actions/theme-switcher.tsx`。选中态比较的是用户偏好。即使系统当前为深色，选择 system 时高亮的也应该是「跟随系统」。

```tsx
import { Button } from "@huiyinli/ui/components/button";

import { useTheme } from "@/hooks/use-theme";

const options = [
  { value: "light", label: "浅色" },
  { value: "dark", label: "深色" },
  { value: "system", label: "跟随系统" },
] as const; // 保留字面量类型，让 value 可以直接传给 setTheme

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme();

  return (
    <div role="group" aria-label="主题模式" className="bg-muted flex gap-1 rounded-xl p-1">
      {options.map(({ value, label }) => (
        <Button
          key={value}
          type="button"
          size="sm"
          className="transition-none" // 切换主题时文字和背景同时更新
          variant={theme === value ? "default" : "ghost"}
          aria-pressed={theme === value} // 告诉辅助技术当前选中的偏好
          onClick={() => setTheme(value)} // 只改偏好，页面配色由 ThemeProvider 处理
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
```

修改 `src/components/core/shell/community-layout.tsx`。保留原有导航和 Outlet 注释。窄屏时允许按钮和登录链接换行。

```tsx
import { Link, Outlet } from "@tanstack/react-router";

import { ThemeSwitcher } from "@/components/core/actions/theme-switcher";
import { CommunityNav } from "@/components/core/navigation/community-nav";

export function CommunityLayout() {
  return (
    <>
      <header className="community-header flex-wrap gap-3">
        <strong>回音里社区</strong>
        <div className="flex flex-wrap items-center gap-3">
          <ThemeSwitcher />
          <Link to="/login">登录</Link>
        </div>
      </header>
      <div className="community-body">
        <CommunityNav />
        <div className="community-content">
          <Outlet /> {/* 社区内切换页面时，导航保持挂载 */}
        </div>
      </div>
    </>
  );
}
```

**第一次观察**　在 `apps/shell` 运行现有的开发脚本，浏览器打开终端显示的本地地址。首页无需启动 Hono。

```bash
bun run dev
```

依次点三个选项，检查选中样式和 aria-pressed。此时只改变按钮选中态，页面背景要到第 4 节才变化。普通 atom 刷新后恢复 system。Jotai 可使用默认 Store，所以在本节还没显式添加 Provider 时也能练习。

## 4. 让整页响应偏好和系统变化

新建 `src/components/providers/theme-provider.tsx`。切换到 system 时立即读取系统，再注册监听。切回固定模式或卸载时清理监听。系统变化只调用 applyTheme，不调用 setTheme，因此不会把 system 写成固定颜色。

```tsx
import { type PropsWithChildren, useLayoutEffect } from "react";

import { useTheme } from "@/hooks/use-theme";

export function ThemeProvider({ children }: PropsWithChildren) {
  const { theme } = useTheme();

  useLayoutEffect(() => {
    const root = document.documentElement; // 页面最外层的 html 元素
    const media = window.matchMedia("(prefers-color-scheme: dark)"); // 系统是否偏好深色

    function applyTheme() {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      root.classList.toggle("dark", dark); // 触发共享 UI 包里的 .dark 变量
      root.style.colorScheme = dark ? "dark" : "light"; // 同步原生表单和滚动条
    }

    applyTheme(); // 首次挂载和每次切换偏好时立即应用

    if (theme !== "system") return; // 手动选定颜色后，无需监听系统
    media.addEventListener("change", applyTheme);
    return () => media.removeEventListener("change", applyTheme); // 切换模式或卸载时清理
  }, [theme]);

  return children;
}
```

修改 `src/components/providers/app-providers.tsx`。保留 QueryClientProvider 和同一个 queryClient，避免丢失查询缓存。JotaiProvider 提供 Store，ThemeProvider 将偏好应用到 DOM。让二者都位于路由外层，登录、注册和设置页即可使用同一套主题。

```tsx
import { QueryClientProvider } from "@tanstack/react-query";
import { Provider as JotaiProvider } from "jotai"; // 为 Shell 提供独立的状态存储
import type { PropsWithChildren } from "react";

import { ThemeProvider } from "@/components/providers/theme-provider";
import { queryClient } from "@/lib/query-client";

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <JotaiProvider>
        <ThemeProvider>{children}</ThemeProvider>
      </JotaiProvider>
    </QueryClientProvider>
  );
}
```

`src/main.tsx` 已有 StrictMode、AppProviders、RouterProvider 和 `@/index.css`，保持原样。无需重新添加 .dark 变量，也无需引入新的样式文件。

**第二次观察**　点击深色，检查 html 上出现 dark，点击浅色时 dark 消失。选中跟随系统后改变操作系统配色，页面应立即变化。固定为浅色后再改变系统，页面应保持浅色。

参考 [Jotai Provider](https://jotai.org/docs/core/provider) · [React useLayoutEffect](https://react.dev/reference/react/useLayoutEffect) · [MDN matchMedia](https://developer.mozilla.org/en-US/docs/Web/API/Window/matchMedia)。

## 5. 换成 atomWithStorage，刷新后恢复选择

用以下代码替换第 2 节的 `src/atoms/theme.ts`。仍然只导出一份 themeAtom。其他文件保持不变。

```ts
import { atomWithStorage } from "jotai/utils";

export type ThemePreference = "light" | "dark" | "system"; // 用户可以选择三种模式

export const themeAtom = atomWithStorage<ThemePreference>(
  "huiyinli:theme", // 当前站点的 localStorage 键
  "system", // 第一次打开时跟随系统
  undefined, // 使用 Jotai 默认的 JSON 存储和跨标签页同步
  { getOnInit: true }, // 首次读取 atom 时就使用已保存的偏好
);
```

[Jotai Storage](https://jotai.org/docs/utilities/storage) 的默认实现使用 JSON 存储，并监听同源其他标签页的 storage 事件。初次访问没有记录时使用 system，直到用户选择才需要写入。三个值都可以持久化，不要再用另一个 useEffect 手动写同一个键。

**第三次观察**　先选深色再刷新。在浏览器开发者工具的 Application → Local Storage 中展开当前站点，键为 `huiyinli:theme`，值为 `"dark"`，双引号来自 JSON 序列化。切回跟随系统后应保存 `"system"`。改变系统配色不会改写该值。开发和预览常使用不同端口，存储各自独立。

## 6. 可选，减少首屏闪色

getOnInit 让 Jotai 初始化时直接读偏好，useLayoutEffect 在 React 提交后、浏览器重绘前同步 DOM。如果主脚本加载较慢，React 执行前仍可能先绘制一帧。按 [Tailwind 深色模式指南](https://tailwindcss.com/docs/dark-mode)，把下面的普通脚本放在 `apps/shell/index.html` 的 `<head>` 中、`</head>` 之前。保留原有标签和 body 里的模块入口。

```html
<script>
  // React 加载前应用主题，避免刷新深色页面时先显示浅色
  (() => {
    let theme = "system";
    try {
      const saved = JSON.parse(localStorage.getItem("huiyinli:theme") ?? "null");
      if (saved === "light" || saved === "dark") theme = saved;
    } catch {
      // 存储不可读或 JSON 损坏时，保留 system
    }
    const dark =
      theme === "dark" ||
      (theme === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", dark);
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
  })();
</script>
```

这个脚本只负责初始化。它与 atomWithStorage 使用同一个键和 JSON 编码。修改键名时要同时修改两处。系统监听仍只放在 ThemeProvider。

## 7. 验收

| 动作                                           | 预期                                             |
| ---------------------------------------------- | ------------------------------------------------ |
| 手动选择浅色或深色，刷新浏览器                 | 按钮选择和页面配色均恢复，系统变化不影响手选模式 |
| 切回跟随系统，切换系统外观                     | 无需刷新，选中项保持「跟随系统」，页面颜色变化   |
| 在另一个同源标签页选择深色                     | 第一个标签页也更新，切换页面不会丢失选择         |
| 进入登录、注册，再返回首页                     | 账号页继承主题，首页按钮仍保持原选择             |
| 在开发者工具把该键改成无效 JSON 或未知值后刷新 | 回退为跟随系统，重新选择后恢复有效值             |
| 在窄屏上操作                                   | 按钮可以换行，登录入口可见，无横向滚动           |

在 `apps/shell` 运行项目已有的构建脚本。

```bash
bun run build
```

回到仓库根目录检查代码和格式。

```bash
bun run lint
bun run fmt:check
```

### 验证记录

- [x] 第 3 节分步副本已验证。使用原项目的 themeAtom、useTheme 和本节两个示例文件，三种选项均可切换。选择深色后跳到设置页仍选中深色，页面配色未变化，刷新后回到跟随系统，localStorage 未写入主题。

- [x] 2026-12-21 练习副本使用 Bun 1.3.14、Jotai 3.1.0、Vite 8.4.4，类型检查、构建、lint 和格式检查通过。
- [x] 副本 Chrome 开发模式与生产预览均通过上表检查。跟随系统时只有一个媒体查询监听，固定模式时为零。阻止 React 主脚本加载后，head 脚本仍能按已保存偏好加上 dark 类。
- [x] 主题按钮的过渡效果可能导致短暂低对比度，副本已用 transition-none 解决，见 [ISSUE-013](10-开发问题记录.md)。
- [x] 2026-12-21 原项目已安装 Jotai 3.1.0。独立 Store 验证 themeAtom 默认值为 system，订阅收到 dark、light、system 三次更新。Shell 类型检查、构建、lint 和格式检查通过。
- [ ] 原项目待接入顶栏、全局配色和持久化后单独验证。存储范围为当前浏览器和同源站点，清理站点数据后恢复默认值。
