# 03-06 回音里｜用 Jotai 切换主题并记住偏好

[项目目录](README.md) · [上一课：共享按钮](03-05-Tailwind与shadcn.md) · [V1 进度](08-V1开发与验收.md)

**进度**　2026-12-21，原项目第 4 节功能已通过。下一步做第 5 节，给普通 atom 加上持久化。另有一处末尾换行待整理，见 [ISSUE-002](10-开发问题记录.md)。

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

Bun 会更新 Shell 的 package.json 和根目录 bun.lock。确认 jotai 在 Shell 的 dependencies 中。下面按批次列出手动创建或合并的文件，空文件无法提供对应导出。

## 2. 先用普通 atom 学习共享状态

```text
apps/shell/src/
├── atoms/
│   └── theme.ts       # 新增，定义主题偏好
└── hooks/
    └── use-theme.ts   # 新增，读取、校验和修改偏好
```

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

```text
apps/shell/src/components/core/
├── actions/
│   └── theme-switcher.tsx    # 新增，选择浅色、深色或跟随系统
└── shell/
    └── community-layout.tsx  # 修改，将切换按钮放到登录链接旁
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

```text
apps/shell/src/components/providers/
└── app-providers.tsx  # 修改，在 QueryClientProvider 内挂载 JotaiProvider 和 ThemeProvider
```

**如何定位**　点「深色」后选中按钮的 aria-pressed 变为 true，但 html 没有 dark 类。临时给 html 加上 dark 后页面马上变暗。说明按钮已经能更新状态，共享样式也能生效，接下来应检查负责连接两者的 ThemeProvider 是否已挂载。

### 已有的主题同步逻辑

原项目的 `theme-provider.tsx` 已正确实现以下逻辑，无需再次修改。用户选择 system 后只更新实际配色，偏好仍保持 system。切回固定模式或卸载时清理监听。

```tsx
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
```

### 修改 app-providers.tsx

原项目已按下方顺序挂载 Provider。JotaiProvider 让 ThemeProvider 和顶栏共享一个 Store。ThemeProvider 执行主题同步逻辑，控制 html 的 dark 类与 color-scheme。只添加 import 而没有在 JSX 中挂载组件，副作用仍不会运行。

```tsx
import { QueryClientProvider } from "@tanstack/react-query";
import { Provider as JotaiProvider } from "jotai"; // 引入并重命名 Jotai Provider
import type { PropsWithChildren } from "react";

import { ThemeProvider } from "@/components/providers/theme-provider"; // 主题管理
import { queryClient } from "@/lib/query-client";

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      {/* 为 Shell 提供独立的 Jotai Store */}
      <JotaiProvider>
        {/* 统一管理整个应用的主题 */}
        <ThemeProvider>{children}</ThemeProvider>
      </JotaiProvider>
    </QueryClientProvider>
  );
}
```

**复查**　在 `apps/shell` 执行 `bun run build`，并在浏览器实际点击按钮。即使未挂载 ThemeProvider，编译也可以通过，因此要同时观察选中项、html 类名和背景颜色。

**第二次观察**　点击深色，检查 html 上出现 dark，点击浅色时 dark 消失。选中跟随系统后改变操作系统配色，页面应立即变化。固定为浅色后再改变系统，页面应保持浅色。进入登录页后配色应保留。此时普通 atom 仍保存在内存中，刷新页面会回到跟随系统。

参考 [Jotai Provider](https://jotai.org/docs/core/provider) · [React useLayoutEffect](https://react.dev/reference/react/useLayoutEffect) · [MDN matchMedia](https://developer.mozilla.org/en-US/docs/Web/API/Window/matchMedia)。

## 5. 换成 atomWithStorage，刷新后恢复选择

**先做一次对照**　系统是浅色时手动点「深色」，刷新页面。现在选中项会回到「跟随系统」，因为普通 atom 的值只保存在当前 Jotai Store 中。完成本节后重复这个操作，应继续选中「深色」。

```text
apps/shell/src/
├── atoms/
│   └── theme.ts                  # 修改，为主题偏好添加持久化
└── components/
    └── providers/
        └── app-providers.tsx     # 修改，仅补齐末尾换行
```

Jotai 3.1.0 已提供 `jotai/utils`，无需安装新依赖。手动修改 `src/atoms/theme.ts`，保留导出名、类型和原注释。继续通过 useTheme 获取偏好和调用 setTheme。旧的普通 atom 定义应替换掉。

```ts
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
```

### 这一次点击和刷新做了什么

1. 点击「深色」触发已有的 `setTheme("dark")`。Jotai 更新当前 Store，并将偏好以 JSON 字符串写入 `localStorage`。原来的 ThemeProvider 照常更新 html。
2. 刷新会重建 Store。初始化时读取 `huiyinli:theme`，把 JSON 字符串解析回 `dark`。没有记录时回退为 `system`。第一次访问时存储里暂时没有这个键是正常的。
3. 点「跟随系统」后保存 `system`。操作系统切换配色时只执行 applyTheme，已保存的偏好和按钮选中态保持不变。

第三个参数传 `undefined` 是为了沿用默认存储并传入第四个参数。无需另写 useEffect 保存偏好，也无需手动调用 JSON.stringify。参考 [Jotai Storage](https://jotai.org/docs/utilities/storage)。

### getOnInit 改变了哪一步

默认值为 false。用 Jotai 3.1.0 做对照，在存储已有 `"dark"`、默认偏好为 `system` 的情况下，读取到的结果如下。

| getOnInit | 初始化时 | 组件挂载并订阅后 |
| --------- | -------- | ---------------- |
| false     | system   | dark             |
| true      | dark     | dark             |

两种设置都能保存偏好。开启后可以避免先用默认值再切换到已保存值。React 主脚本执行前的首屏配色由第 6 节单独处理。

### 在浏览器确认结果

点击后，在浏览器开发者工具的「应用 → 本地存储」中选中当前站点，或在控制台只读检查。

```js
localStorage.getItem("huiyinli:theme"); // 选深色后，字符串内容含 JSON 双引号
JSON.parse(localStorage.getItem("huiyinli:theme") ?? "null"); // 解析后得到 dark，键不存在时返回 null
```

同一个浏览器窗口再开一个同源标签页，一个打开首页，一个打开设置页。改变任意一页的偏好，另一页也应同步。当前页由 Jotai Store 更新，其他同源标签页由默认存储监听 [storage 事件](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event)。协议、主机名、端口都要一致，避免混用 localhost 与 127.0.0.1 或开发与预览端口。

最后在仓库根目录运行 [Oxfmt 脚本](https://oxc.rs/docs/guide/usage/formatter/quickstart) `bun run fmt` 和 `bun run fmt:check`。第一条会格式化匹配的文件，包括 app-providers.tsx 的末尾换行。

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
- [x] 2026-12-21 原项目第 3 节验证通过。开发模式和生产预览都能切换选中态，跳到设置和个人资料后仍保留选择，刷新回到 system。320px 和 375px 宽度没有横向溢出。布局文件的格式差异单独记入 [ISSUE-002](10-开发问题记录.md)。
- [x] 2026-12-21 原项目第 4 节在 localhost:5173 和生产预览验证通过。系统偏好变化能更新背景，手动模式不受影响。跟随系统时有一个监听，固定模式时为零，进入登录页配色保持。刷新回到 system。
- [x] 2026-12-21 原项目已正确导出 ThemeProvider，Shell 构建、lint 和 84 个文件的格式检查通过。
- [x] 2026-12-21 仅把原项目 theme.ts 换成第 5 节示例的独立副本已通过开发和生产预览检查。三种选择刷新恢复、跨标签页同步、删除键和无效存储值回退均正常。没有引入第 6 节脚本。
- [ ] 原项目第 5 节待接入并验证。另有 app-providers.tsx 的末尾换行待复查。
