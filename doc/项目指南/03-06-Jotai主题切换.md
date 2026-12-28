# 03-06 回音里｜用 Jotai 切换主题并记住偏好

[项目目录](README.md) · [上一课：共享按钮](03-05-Tailwind与shadcn.md) · [V1 进度](08-V1开发与验收.md)

> 本课先实现基本切换和偏好持久化，第一张图记录当时的分工。当前仓库已使用 [03-07 的派生 Atom](03-07-Jotai派生Atom与媒体查询.md)，保留现有 Provider 即可。

**进度**　2026-12-21，原项目主题功能已通过第 7 节的验收。浅色、深色、跟随系统、刷新恢复、同源标签页同步及首屏初始化均已验证。[ISSUE-002](10-开发问题记录.md) 的格式问题已通过复验。

## 1. 先分清用户选择和页面配色

假设你昨晚选择「跟随系统」，系统当时是深色。今天打开网页时系统已切换到浅色。页面应该变成浅色，按钮仍选中「跟随系统」。这就是为什么要保存 `system`。

| 用户选择 | 保存的偏好 | 系统浅色时 | 系统深色时 |
| -------- | ---------- | ---------- | ---------- |
| 浅色     | light      | 浅色       | 浅色       |
| 深色     | dark       | 深色       | 深色       |
| 跟随系统 | system     | 浅色       | 深色       |

![主题偏好与实际配色的关系](图解/03-Jotai主题.png)

[流程图源码](图解/源码/03-Jotai主题.mmd)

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

这里保留第一版 `theme-provider.tsx` 的写法，便于分步练习。用户选择 system 后只更新实际配色，偏好仍保持 system。切回固定模式或卸载时清理监听。当前实现已将监听移到[公共媒体查询 Atom](03-07-Jotai派生Atom与媒体查询.md)，已完成下一课的项目可直接跳过这段。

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

## 6. 在 React 启动前应用首屏主题

```text
apps/shell/
├── index.html                       # 修改，在 head 中尽早应用已保存的偏好
└── src/
    ├── atoms/
    │   └── theme.ts                 # 修改，仅补末尾换行
    └── components/
        └── providers/
            └── app-providers.tsx    # 修改，仅补末尾换行
```

### 为什么已经保存了深色，刷新时还可能短暂变亮？

浏览器先读 HTML。若样式已经加载、React 主模块还未执行，html 上暂时没有 dark 类，页面会使用浅色变量。主模块执行后，[getOnInit](https://jotai.org/docs/utilities/storage) 让 Jotai 在初始化时就拿到保存值，[useLayoutEffect](https://react.dev/reference/react/useLayoutEffect) 在 React 提交后、浏览器重绘前应用偏好。主模块开始执行之前的时间段，要由更早的代码处理。

![首屏主题的读取和应用顺序](图解/03-首屏主题.png)

[时序图源码](图解/源码/03-首屏主题.mmd)

### 只在 index.html 加一段普通脚本

按 [Tailwind 深色模式指南](https://tailwindcss.com/docs/dark-mode)，在 `apps/shell/index.html` 的 `<title>shell</title>` 后、`</head>` 前手动插入下面的代码。保留原有标签和 body 内的模块入口。使用同步的普通内联脚本，省略 type="module"、async 和 defer，让浏览器解析到这里就执行。

```html
<script>
  // React 加载前应用主题，减少深色页面刷新时的浅色闪烁
  (() => {
    let theme = "system"; // 首次访问或读取失败时跟随系统

    try {
      const raw = localStorage.getItem("huiyinli:theme");
      // 和 themeAtom 共用同一个存储键

      const saved = JSON.parse(raw ?? "null");
      // 还原 Jotai 保存的 JSON 字符串

      if (saved === "light" || saved === "dark") {
        theme = saved; // 使用用户保存的主题偏好
      }
    } catch {
      // 存储不可读或 JSON 损坏时，保留 system
    }

    const dark =
      theme === "dark" ||
      (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    // 根据用户偏好和操作系统配色判断是否启用深色

    const root = document.documentElement;
    // 此时 html 元素已经存在，body 可能还未解析

    root.classList.toggle("dark", dark);
    // 提前启用共享 UI 包中的深色主题变量

    root.style.colorScheme = dark ? "dark" : "light";
    // 同步浏览器原生控件的配色
  })();
</script>
```

这段代码只读一次偏好，在最初版本中，随后由 ThemeProvider 接管监听。现在由[公共媒体查询 Atom](03-07-Jotai派生Atom与媒体查询.md)监听系统偏好，ThemeProvider 同步实际配色。Jotai 保存的是 JSON 字符串，要用 JSON.parse 还原后再和 dark 比较。手动选择优先于系统，缺失、无效或不可读时跟随系统。不要在这里调用 setItem，也不要再注册一份 change 监听。未来修改存储键时记得同步更新两处。

### 做一次慢加载对照

1. 让系统保持浅色，在网页选深色。确认浏览器本地存储的 `huiyinli:theme` 为 `"dark"`。
2. 在开发者工具的网络面板临时限速并禁用缓存，刷新同一地址。观察 React 内容出现之前的底色。恢复原来的网络设置后再验证一次。
3. 把系统改为深色，手选浅色刷新，页面应保持浅色。切回跟随系统后，改变系统配色，页面应继续响应，保存的值仍为 `"system"`。

2026-12-21 在 Chrome 生产预览中暂停主模块请求，等待 CSS 加载后读取背景色，再放行主模块。修正前，在系统浅色、手选深色时，挂载前是 `oklch(1 0 0)`，挂载后是 `oklch(0.145 0 0)`。接入首屏脚本后，原项目前后均为深色。七组对照用例覆盖固定配色、跟随两种系统配色、无记录、未知值和损坏的 JSON，详见 [ISSUE-017](10-开发问题记录.md)。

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
- [x] 2026-12-21 原项目第 5 节验证通过。开发服务和生产预览的三种偏好刷新恢复、重新打开页面、跨标签页同步、删除记录、无效 JSON 与未知值回退、系统监听清理均正常。
- [x] 2026-12-21 原项目第 6～7 节验收。生产预览延迟主模块的七组输入在 React 挂载前后背景、dark 类与 color-scheme 一致，存储原值保留。开发服务与生产预览均通过持久化、系统监听、跨标签页、账号路由和窄屏检查。Shell 构建和 lint 通过。
- [x] 2026-12-21，`theme.ts` 与 `app-providers.tsx` 已补齐文件末尾换行，根目录格式检查通过。

## 8. 主题切换有哪些可复用的组件

### 只导入一个 React 组件

第三方包 [@danfq/theme-toggle](https://github.com/danfq/theme-toggle#usage) 的 React 入口提供完整的图标按钮。以下为独立试用示例，原项目没有安装这个包。

```tsx
import { ThemeToggle } from "@danfq/theme-toggle/react"; // 从 React 子路径导入

export function Header() {
  return <ThemeToggle />; // 点击后在浅色、深色和跟随系统之间循环
}
```

2026-12-21 在回音里的独立副本中试用 1.0.2。保留现有共享 CSS，移除副本的主题 Provider 和首屏脚本，仅在社区顶栏使用这个组件。构建通过，点击能切换 html 的 dark 类、跟随系统并在刷新后恢复。控件自带图标和样式，页面仍需提供对应的明暗配色。

组件使用 `theme` 键和普通字符串，回音里使用 `huiyinli:theme` 键和 JSON。直接替换顶栏会留下两份偏好。仅挂载按钮时，直接进入没有顶栏的登录页未应用保存的深色，另一标签页也要刷新才换色，详见 [ISSUE-018](10-开发问题记录.md)。作者另提供首屏脚本，适用于需要在 React 挂载前初始化配色的场景。

### 项目已配置主题管理时

[shadcn 的 Vite 指南](https://ui.shadcn.com/docs/dark-mode/vite#add-a-mode-toggle) 给出了 ModeToggle 示例。它组合 Button、DropdownMenu、太阳与月亮图标，用户选中菜单项后调用 setTheme。2026-12-21 使用本项目 shadcn CLI 4.24.1 查询官方注册表，未查到名为 mode-toggle 的独立条目。

| 要解决的问题 | 回音里当前实现                                           | 可选做法                                                                                                                                                                                                                                         |
| ------------ | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 选择偏好     | Shell 的 ThemeSwitcher 已可复用，顶栏展示三个共享 Button | 省空间时用 [DropdownMenu](https://ui.shadcn.com/docs/components/base/dropdown-menu)，三选一也可用 [RadioGroup](https://ui.shadcn.com/docs/components/base/radio-group)。[Switch](https://ui.shadcn.com/docs/components/base/switch) 只有开关两态 |
| 保存偏好     | themeAtom 与 useTheme 读写用户选择                       | 沿用一个偏好来源。官网示例的原始字符串与 [Jotai 默认 JSON 编码](https://jotai.org/docs/utilities/storage) 不同                                                                                                                                   |
| 应用偏好     | ThemeProvider 更新 html，按需监听系统                    | 各路由共享根部的 Provider                                                                                                                                                                                                                        |
| 首屏配色     | index.html 在 React 前设置配色                           | 普通 React 按钮在挂载后才能响应交互，仍需保留早期初始化                                                                                                                                                                                          |

如果只在 Shell 中复用，直接渲染 `<ThemeSwitcher />`。将来若多个应用需要相同控件，可把仅接收 value 和 onValueChange 的展示部分抽到 packages/ui。Shell 保留 useTheme，UI 包不用依赖 Shell 的路径别名或 Jotai Store。当前项目采用 Base UI，若改用菜单，应参考其 DropdownMenuTrigger 的 render 写法。

[shadcn 的 Next.js 指南](https://ui.shadcn.com/docs/dark-mode/next) 还展示了 next-themes。回音里使用 Vite，现有状态和初始化逻辑已覆盖这次练习，无需再并行接入另一套主题管理。

## 9. 颜色设计建议：在业务语义色上试用 light-dark()

**早期设计对照，尚未合入原项目。** 下方两个文件的示例保留作对照。动手时按[《03-08》语义化颜色与 light-dark()](03-08-语义化颜色与light-dark.md)把状态色独立放进共享 UI 包的 `src/theme/`，两份示例只做一份。

### 只保存一个偏好

| 层次     | 职责             | 在回音里如何使用                                                                |
| -------- | ---------------- | ------------------------------------------------------------------------------- |
| Jotai    | 保存用户选择     | 只存 light、dark、system。系统变化时保留 system                                 |
| Shell    | 算出当前实际配色 | 首屏脚本和 ThemeProvider 以相同规则同时更新 html.dark 与 color-scheme           |
| 共享 UI  | 管理颜色的用途   | 保留 background、foreground、primary 等现有变量。新增状态标签用一对底色和文字色 |
| 业务组件 | 决定语义         | 根据请求结果选成功或失败，CSS 决定同一状态在当前配色下的颜色                    |

[shadcn 主题规范](https://ui.shadcn.com/docs/theming)采用成对的底色和前景色。现有 `@custom-variant dark` 和 Button 的 `dark:bg-input/30` 等仍依赖 [.dark 选择器](https://tailwindcss.com/docs/dark-mode)。[light-dark()](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/light-dark) 读取元素生效的 color-scheme。Shell 已经给 html 设置明确的 light 或 dark，新增变量即可工作，无需再创建一个模式 atom 或系统监听。

例如系统为深色、用户固定浅色时，两边都要采用浅色。单独给 CSS 设置 `color-scheme: light dark` 让浏览器自动选择，无法替代现有按钮对手动偏好和 .dark 类的同步。

### 如果采用，先试两个文件

```text
回音里社区/
├── packages/ui/src/styles/
│   └── globals.css       # 修改，添加状态颜色及 Tailwind 映射
└── apps/shell/src/components/health/
    └── health-page.tsx   # 修改，根据请求结果显示状态标签
```

**共享颜色**　在 globals.css 的 `@layer base` 之前加入以下内容，保留原有导入、扫描声明、主题变量和注释。已有 `@theme inline` 也可以合并，保留一份状态映射即可。以下色值是练习示例。

```css
/* 状态标签的底色和文字颜色成对定义 */
@theme inline {
  --color-status-success: var(--status-success);
  --color-status-success-foreground: var(--status-success-foreground);
  --color-status-error: var(--status-error);
  --color-status-error-foreground: var(--status-error-foreground);
}

:root {
  /* 旧浏览器使用已有的中性配色，文字仍可区分状态 */
  --status-success: var(--muted);
  --status-success-foreground: var(--foreground);
  --status-error: var(--muted);
  --status-error-foreground: var(--foreground);
}

@supports (color: light-dark(white, black)) {
  :root {
    /* 第一个值用于浅色，第二个值用于深色 */
    --status-success: light-dark(#dcfce7, #052e16);
    --status-success-foreground: light-dark(#166534, #86efac);
    --status-error: light-dark(#fee2e2, #450a0a);
    --status-error-foreground: light-dark(#991b1b, #fca5a5);
  }
}
```

使用 [Tailwind 的 @theme inline](https://tailwindcss.com/docs/theme#referencing-other-variables) 映射到工具类。若项目只支持具备 light-dark() 颜色能力的现代浏览器，可省略备用值和 @supports 外层，直接在 :root 定义配色。若要兼容旧浏览器，保留条件判断，避免浏览器接受了自定义属性中的未知函数，却在应用到实际颜色时丢失有效值。

**健康页**　将连接状态那一段改成下面的 JSX，保持查询、重试、原注释和其他按钮不变。保留明确的文字提示，避免用户只靠颜色区分状态。

```tsx
<p>
  连接状态：
  <span
    className={
      error
        ? "bg-status-error text-status-error-foreground rounded-md px-2 py-1"
        : "bg-status-success text-status-success-foreground rounded-md px-2 py-1"
    }
  >
    {error ? "刷新失败，当前为上次数据" : "在线"}
  </span>
</p>
```

### 2026-12-21 副本验证

使用与原项目相同的 Shell、共享样式与依赖版本，只改上述两个源文件。Chrome 159、Vite 8.4.4、Tailwind 4.3.5 下，构建和 lint 通过。浏览器模拟成功和 502 响应，在开发模式与生产预览中验证了手选模式、系统切换、刷新恢复和失败后重试。

| 实验条件                            | 现有页面 | 新状态标签 |
| ----------------------------------- | -------- | ---------- |
| 有 .dark，color-scheme 为 dark      | 深色     | 深色       |
| 移除 .dark，color-scheme 仍为 dark  | 浅色     | 深色       |
| 保留 .dark，color-scheme 改为 light | 深色     | 浅色       |

后两行是刻意拆开两种机制的对照。不要把这种不同步作为产品配置。只在 Chrome 验证，尚未对其他浏览器或旧版本做兼容性验收。

## 10. 参考项目如何区分偏好与生效颜色

2026-12-21 设计对照。参考 ERP 的主应用将菜单选择、系统外观和页面实际配色分开。账号菜单读写三选一偏好。系统偏好来自可复用的媒体查询 Atom。派生 Atom 结合这两个值，只返回 light 或 dark，供需要知道实际配色的组件使用。

| 菜单选择 | 系统外观 | 根元素 class | data-theme | CSS color-scheme |
| -------- | -------- | ------------ | ---------- | ---------------- |
| 浅色     | 深色     | light        | light      | light            |
| 深色     | 浅色     | dark         | dark       | dark             |
| 跟随系统 | 浅色     | light        | 无         | light dark       |
| 跟随系统 | 深色     | dark         | 无         | light dark       |

跟随系统时删除 data-theme，让浏览器在两种允许的方案中选择。根元素的 class 同时标出实际配色，方便菜单阴影等特殊样式使用。普通文字、背景和状态图标只引用颜色变量。需要重绘的 Canvas 可以订阅派生 Atom，避免各组件重复监听系统。

### 对回音里的取舍

- 先保留现有 Jotai 存储、首屏脚本和 Tailwind 映射。参考项目用 StyleX 引用共享 CSS 变量，这里的 `@theme inline` 也能让组件按用途使用颜色。
- 下一课[派生 Atom 与媒体查询](03-07-Jotai派生Atom与媒体查询.md)将实际配色提取为 `resolvedThemeAtom`，便于以后给图表或 Canvas 复用。菜单始终绑定用户偏好，避免系统变暗后把「跟随系统」错误高亮成「深色」。
- 如果改为由 CSS 的 data-theme 选择器控制配色，首屏脚本和 ThemeProvider 要一起调整，移除旧的内联 color-scheme，防止它覆盖样式表。继续同步 .dark 供 shadcn 使用。
- 参考项目的自定义存储读写普通字符串，未提供 subscribe。隔离测试中，另一个标签页读取到新存储值，但已挂载的主题要刷新才变化。回音里继续保留已经验证的 JSON 持久化和同源同步。

验证范围为参考主应用的主题 Atom、媒体查询 Atom、ThemeProvider 与配色 CSS，在 Chrome 隔离页面上替换了图标容器和菜单外壳。以上结果不代表完整 ERP 的端到端验收。
