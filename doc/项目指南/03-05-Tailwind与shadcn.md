# 03-05 回音里｜Tailwind CSS v4 与 shadcn/ui 共享按钮

[项目目录](README.md) · [上一课](03-04-第一个共享UI包.md) · [V1 进度](08-V1开发与验收.md)

**目标**：让 Shell 的健康检查页继续使用 PendingButton，内部换成 shadcn 的 Button。点击「刷新数据」时按钮宽度保持稳定、变淡、不可重复点击，刷新完成后恢复。

**状态**：原项目已通过共享组件功能验收。以下操作在项目外的临时副本验证过，当前 Shell 已安装 Tailwind CSS 和 Vite 插件 4.3.5。接下来从第 1 节的 vite.config.ts 开始，UI 包尚未接入 shadcn。参考环境为 Bun 1.3.14、Vite 8.4.4、Tailwind CSS 4.3.5、shadcn CLI 4.24.1、Base UI 1.10.0。官网命令按 Bun 选项列出。代码和路径是回音里的项目配置。

![共享按钮如何获得样式和请求状态](图解/03-共享按钮.png)

## 0. 先确认上一课的格式

在仓库根目录执行以下 [Oxfmt 官方脚本](https://oxc.rs/docs/guide/usage/formatter/quickstart)。第一条会写入工作区，执行后查看差异。这一步已完成。2026-12-19 复查，原项目 74 个文件格式全部通过。

```bash
bun run fmt
bun run fmt:check
```

## 1. 把 Vite 插件装在 Shell

进入 `apps/shell`，按 [shadcn 的 Vite 指南](https://ui.shadcn.com/docs/installation/vite) 执行。项目已经有 Vite、React、@types/node 和 @/ 别名，跳过新建项目和重复配置别名的步骤。

```bash
bun add tailwindcss @tailwindcss/vite
```

**本次从这里继续。** 上面的安装命令已执行，无需重复。按 [Tailwind 的 Vite 指南](https://tailwindcss.com/docs/installation/using-vite) 修改现有 `apps/shell/vite.config.ts`。保留 TanStack Router 在 react() 之前、现有代码分割、@/ 路径和 /api 代理。只需要新增 Tailwind 导入与插件调用，完整配置如下。

```ts
import { fileURLToPath } from "node:url";

import tailwindcss from "@tailwindcss/vite"; // 新增：导入 Tailwind CSS v4 的 Vite 插件
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)), // 始终以 Shell 的 src 为根目录
    },
  },

  plugins: [
    tanstackRouter({
      target: "react", // 指定 React 框架
      autoCodeSplitting: true, // 开启自动路由代码分割
    }),

    react(), // React 插件放在路由插件后面
    tailwindcss(), // 新增：在开发和构建时处理 Tailwind 样式
  ],

  server: {
    proxy: {
      "/api": "http://127.0.0.1:3000", // 保留原来的 Hono 代理
    },
  },
});
```

保存后在 apps/shell 运行 `bun run build`。这一步验证插件可以加载。第 4 节导入 CSS 之后再验证工具类，当前还不会改变按钮外观。

## 2. 把组件依赖装在 UI 包

进入 `packages/ui`。以下命令分别来自 [手动安装](https://ui.shadcn.com/docs/installation/manual) 和 [Button 的 Manual 选项](https://ui.shadcn.com/docs/components/button)。本课选 Base UI 的 base-nova 样式，基础按钮需要 @base-ui/react。两端配置保持一致。

```bash
bun add shadcn class-variance-authority cn lucide-react tw-animate-css
bun add @base-ui/react
```

编辑现有 `packages/ui/package.json`，合并下列字段，保留刚安装的依赖。下方为验证副本的完整示例。照抄时不要用示例版本覆盖你自己已安装的版本。

- 共享样式会从 UI 包内导入 tailwindcss，给 UI 包也声明与 Shell 相同的 tailwindcss 4.x 依赖。Vite 插件只归 Shell。
- 将已有的单组件导出扩展成通配符，原来的 PendingButton 导入仍可用。hooks 别名同样需要可解析的导出，即使暂时没有生成 Hook。
- 在 peerDependencies 中补 react-dom，在 devDependencies 中补 @types/react-dom，范围与 Shell 对齐。保留原 React 配置。

```json
{
  "name": "@huiyinli/ui",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    "./components/*": "./src/components/*.tsx",
    "./lib/*": "./src/lib/*.ts",
    "./globals.css": "./src/theme/globals.css",
    "./hooks/*": "./src/hooks/*.ts"
  },
  "dependencies": {
    "@base-ui/react": "^1.10.0",
    "class-variance-authority": "^0.7.1",
    "cn": "^0.5.2",
    "lucide-react": "^1.94.0",
    "shadcn": "^4.24.1",
    "tailwindcss": "^4.3.5",
    "tw-animate-css": "^1.5.0"
  },
  "devDependencies": {
    "@types/react": "^19.3.1",
    "@types/react-dom": "^19.3.0",
    "typescript": "~7.0.2"
  },
  "peerDependencies": {
    "react": "^19.3.1",
    "react-dom": "^19.3.1"
  }
}
```

在仓库根目录执行 [Bun 工作区安装](https://bun.com/docs/pm/workspaces)。

```bash
bun install
```

手动新建 `packages/ui/src/lib/cn.ts`。本次 CLI 生成的 Button 直接从 cn 导入。该文件也为其他组件与自定义代码提供约定的工具入口。

```ts
export { cn } from "cn"; // 为 UI 包统一导出类名合并工具
```

## 3. 配置两份 components.json

JSON 不支持行内注释。以下 JSON 的说明放在代码块外，以便直接复制。两个工作区已经存在，这里采用 [Monorepo 配置](https://ui.shadcn.com/docs/monorepo) 加手动安装。无需再跑 init 或重新生成仓库。两份配置分别手建，不能留空。style、baseColor、iconLibrary 一致，Vite 客户端使用 rsc: false，Tailwind v4 的 config 留空。

### apps/shell/components.json

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "base-nova",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "../../packages/ui/src/theme/globals.css",
    "baseColor": "neutral",
    "cssVariables": true
  },
  "iconLibrary": "lucide",
  "aliases": {
    "components": "@/components",
    "hooks": "@/hooks",
    "lib": "@/lib",
    "utils": "@huiyinli/ui/lib/cn",
    "ui": "@huiyinli/ui/components"
  }
}
```

### packages/ui/components.json

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "base-nova",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/theme/globals.css",
    "baseColor": "neutral",
    "cssVariables": true
  },
  "iconLibrary": "lucide",
  "aliases": {
    "components": "@huiyinli/ui/components",
    "hooks": "@huiyinli/ui/hooks",
    "lib": "@huiyinli/ui/lib",
    "utils": "@huiyinli/ui/lib/cn",
    "ui": "@huiyinli/ui/components"
  }
}
```

两个 tailwind.css 以各自的 components.json 为起点，最终都指向同一个文件。Shell 的普通组件仍走 @/components，基础组件通过 @huiyinli/ui/components 进入独立包。

## 4. 接通共享主题与应用样式

手动新建 `packages/ui/src/theme/globals.css`，先提供本次按钮会用到的变量。后续引入 Card、Sidebar、Chart 等组件时按 [shadcn 主题定义](https://ui.shadcn.com/docs/theming) 补齐对应变量。以下深色样式由根元素的 dark 类控制，主题切换按钮留到下一课。

```css
@import "tailwindcss"; /* 引入 Tailwind v4，Shell 无需再次导入 */
@import "tw-animate-css"; /* 动画工具类 */
@import "shadcn/tailwind.css"; /* shadcn 的公共样式 */
@source "../components"; /* 从 src/theme 出发，扫描共享组件 */
@custom-variant dark (&:is(.dark *)); /* 根元素有 dark 类时启用暗色变体 */

:root {
  --background: #ffffff;
  --foreground: #18181b;
  --primary: #6d28d9;
  --primary-foreground: #ffffff;
  --secondary: #f4f4f5;
  --secondary-foreground: #27272a;
  --muted: #f4f4f5;
  --muted-foreground: #52525b;
  --destructive: #b91c1c;
  --input: #d4d4d8;
  --border: #e4e4e7;
  --ring: #7c3aed;
  --radius: 0.625rem;
}

.dark {
  --background: #18181b;
  --foreground: #fafafa;
  --primary: #c4b5fd;
  --primary-foreground: #2e1065;
  --secondary: #3f3f46;
  --secondary-foreground: #fafafa;
  --muted: #27272a;
  --muted-foreground: #d4d4d8;
  --destructive: #f87171;
  --input: #52525b;
  --border: #3f3f46;
  --ring: #a78bfa;
}

/* 将 CSS 变量映射到 bg-primary、text-foreground 等工具类 */
@theme inline {
  --color-background: var(--background);
  --color-foreground: var(--foreground);
  --color-primary: var(--primary);
  --color-primary-foreground: var(--primary-foreground);
  --color-secondary: var(--secondary);
  --color-secondary-foreground: var(--secondary-foreground);
  --color-muted: var(--muted);
  --color-muted-foreground: var(--muted-foreground);
  --color-destructive: var(--destructive);
  --color-input: var(--input);
  --color-border: var(--border);
  --color-ring: var(--ring);
  --radius-md: calc(var(--radius) - 2px);
  --radius-lg: var(--radius);
}

@layer base {
  * {
    @apply border-border;
  }
  body {
    @apply bg-background text-foreground;
  }
}
```

保留 `apps/shell/src/main.tsx` 中的 `import "@/index.css"`。在 Shell 的 CSS 文件中导入共享样式。这样 Tailwind 只加载一次，UI 包不用了解 Shell 的目录名。两个 @source 的相对路径均以所在样式表为起点，见 [Tailwind 源码检测](https://tailwindcss.com/docs/detecting-classes-in-source-files)。

### apps/shell/src/index.css

这个文件目前包含旧模板的 :root、颜色变量和社区布局。下方为替换示例，保留原有页面用到的类名。先保留你额外编写的规则，再替换旧样式，避免两套 :root 和 --border 冲突。shared 主题只定义一次，后续也可把局部布局工具类移回 TSX。

```css
@import "@huiyinli/ui/globals.css"; /* 通过子路径导出加载共享主题 */
@source "./"; /* 从当前文件所在的 Shell src 目录扫描页面和组件 */

@layer base {
  body {
    @apply m-0 antialiased;
  }
  h1 {
    @apply my-6 text-3xl font-semibold tracking-tight;
  }
  h2 {
    @apply text-xl font-medium;
  }
  a {
    @apply text-primary underline-offset-4 hover:underline;
  }
  p {
    @apply my-4;
  }
  button:not(:disabled) {
    cursor: pointer;
  }
}

@layer components {
  #root {
    @apply mx-auto flex min-h-svh max-w-6xl flex-col border-x text-center;
  }
  .community-header {
    @apply flex items-center justify-between border-b px-6 py-5;
  }
  .community-body {
    @apply flex flex-1 flex-col sm:flex-row;
  }
  .community-nav {
    @apply flex flex-wrap justify-center gap-2 border-b p-2 sm:w-44 sm:flex-col sm:justify-start sm:border-r sm:border-b-0 sm:p-4;
  }
  .community-nav a {
    @apply text-foreground rounded-lg px-3 py-2;
  }
  .community-nav a[data-status="active"] {
    @apply bg-primary/10 text-primary font-semibold;
  }
  .community-content {
    @apply min-w-0 flex-1 px-4 py-6;
  }
  .auth-layout {
    @apply m-auto px-4 py-8;
  }
}
```

## 5. 用 CLI 生成 Button

上述文件齐备后，回到 `apps/shell`。执行 [Button 官方 CLI 命令](https://ui.shadcn.com/docs/components/button)，其中 --bun 来自官网 Bun 选项。

```bash
bunx --bun shadcn@latest add button
```

本次验证过程中没有模板选择或覆盖提示。实际 CLI 版本可能变化。

- 若提示创建 components.json，先核对当前目录与两份配置。已有配置时不用重新初始化。
- 若提示覆盖同名 Button，先保留已有文件并比较差异。生成目标为 `packages/ui/src/components/button.tsx`，已有的 pending-button.tsx 由你维护。
- 若报 hooks 别名无法解析，检查 UI 包 exports 中的 ./hooks/*，以及两份配置中 aliases.hooks 各自的范围。
- CLI 可能同时更新 globals.css 或锁文件，检查差异。React 组件的 className 由 Vite 插件和共享主题共同生成样式。

## 6. 复用已有 PendingButton

修改现有 `packages/ui/src/components/pending-button.tsx`。保留原有 pending 与 pendingText 接口，透传新组件的 variant、size 等属性。组件同目录相互导入可用相对路径。

```tsx
import type { ComponentPropsWithoutRef } from "react";

import { Button } from "./button"; // 新增：使用 CLI 生成的基础按钮

// 改为复用 Button 的属性类型，可继续透传 variant 和 size
type PendingButtonProps = ComponentPropsWithoutRef<typeof Button> & {
  pending: boolean; // 当前是否正在执行异步操作
  pendingText: string; // 请求期间展示的文字
};

export function PendingButton({
  pending,
  pendingText,
  children, // 正常情况下展示的内容
  disabled,
  type = "button", // 默认避免触发表单提交
  ...props // 保留原生 button 的其他属性
}: PendingButtonProps) {
  return (
    <Button
      {...props}
      type={type}
      disabled={disabled || pending} // 请求期间自动禁用
      aria-busy={pending} // 向辅助技术说明当前处于忙碌状态
    >
      {pending ? pendingText : children}
    </Button>
  );
}
```

在 `apps/shell/src/components/health/health-page.tsx` 保留原查询。新增导入，替换失败分支的重新连接按钮，并给刷新按钮增加 min-w-28，加载前后保持相同的最小宽度。

```tsx
import { Button } from "@huiyinli/ui/components/button";
import { PendingButton } from "@huiyinli/ui/components/pending-button";

import { ServerTime } from "@/components/health/status/server-time";
import { useHealth } from "@/hooks/use-health";

export function HealthPage() {
  const {
    data, // 接口返回的数据，自动推导为 HealthResponse | undefined
    error, // 请求失败时的错误对象
    isPending, // 当前还没有成功获取数据，处于等待状态
    isFetching, // 当前是否正在执行请求，包括后台刷新
    refetch, // 手动重新请求
  } = useHealth();

  if (isPending) {
    return <p>正在连接服务...</p>; // 首次加载
  }

  if (error && !data) {
    return (
      <div>
        <p>{error.message}</p>

        <Button variant="outline" onClick={() => refetch()}>
          重新连接
        </Button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <main>
      <h1>{data.name}</h1>

      <p>服务状态：{data.status}</p>

      <p>
        连接状态：
        {error ? "🔴 刷新失败，当前为上次数据" : "🟢 在线"}
      </p>

      <ServerTime />

      <PendingButton
        className="min-w-28" // 新增：保持按钮在两种文案下的最小宽度
        pending={isFetching} // TanStack Query 请求状态
        pendingText="刷新中..."
        onClick={() => refetch()} // 手动刷新接口
      >
        刷新数据
      </PendingButton>
    </main>
  );
}
```

## 7. 验收

1. 在 services/api 和 apps/shell 各自运行 `bun run dev`。如果 Hono 已经在运行，仅重启 Vite 即可。
2. 打开 /health，在浏览器中检查刷新按钮。应有 data-slot="button"，说明实际渲染了 shadcn 组件。min-w-28 来自 Shell，bg-primary、inline-flex 和 disabled:opacity-50 来自 UI 包。
3. 在 Network 限速，点一次刷新。等待过渡结束，确认按钮 disabled、aria-busy 为 true、透明度 0.5，成功后恢复并更新时间。
4. 在开发者工具 Elements 中临时给 html 加 dark 类，确认按钮从深紫变为浅紫。移除 dark 后恢复。这是手动验收，尚未做主题偏好持久化。
5. 在 apps/shell 执行 `bun run build`。在根目录执行 `bun run fmt`、`bun run lint`、`bun run fmt:check`，逐项检查变化。

### 验证记录

- [x] 隔离副本：UI 类型检查、Shell 生产构建、lint 和格式检查通过。
- [x] 隔离副本：开发服务器和生产预览都渲染了 Button。默认根字号下最小宽度为 112px，模拟慢请求期间禁用，恢复后仅多一次请求。手动切换 dark 类后颜色发生变化。
- [ ] 实际项目：完成以上接入并重新验收后，再更新《08》。
