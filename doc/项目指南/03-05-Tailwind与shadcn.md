# 03-05 回音里｜Tailwind CSS v4 与 shadcn/ui 共享按钮

[项目目录](README.md) · [上一课](03-04-第一个共享UI包.md) · [V1 进度](08-V1开发与验收.md)

**目标**：让 Shell 的健康检查页继续使用 ButtonAsync，内部换成 shadcn 的 Button。点击「刷新数据」时按钮宽度保持稳定、变淡、不可重复点击，刷新完成后恢复。

**已完成**。2026-12-21 已确认原项目依赖同步、Vite 插件注册、共享主题导入和生产构建通过。Shell 已清理 Vite 模板样式并通过布局和主题检查。共享 Button 已生成并通过独立渲染检查，文件格式检查已通过。ButtonAsync 已复用 Button，健康页已验证刷新和重试。参考环境为 Bun 1.3.14、Vite 8.4.4、Tailwind CSS 4.3.5、shadcn CLI 4.24.1、Base UI 1.10.0。

![刷新按钮如何获得样式和请求状态](图解/03-共享按钮.png)

[流程图源码](图解/源码/03-共享按钮.mmd)

## 2026-12-21 当前配置复查

保留 base-nova、src/styles/globals.css 和 src/lib/utils.ts。UI 包已能解析 Base UI 和 Tailwind，构建产物含亮色和暗色的 --primary。

| 检查项                      | 结果                                                                                   |
| --------------------------- | -------------------------------------------------------------------------------------- |
| packages/ui/tsconfig.json   | 已移除旧 baseUrl 和无效映射，UI 包独立类型检查通过                                     |
| packages/ui/package.json    | 已声明依赖并配置 exports，Shell 与 UI 包均能解析现有 ButtonAsync、utils 和 globals.css |
| packages/ui/components.json | CLI 预演生成 src/components/button.tsx                                                 |
| apps/shell/components.json  | CLI 预演生成 ../../packages/ui/src/components/button.tsx，指向同一共享组件             |
| 后续操作                    | [下一课学习 Jotai 明暗主题偏好](03-06-Jotai主题切换.md)                                |

[shadcn CLI](https://ui.shadcn.com/docs/cli#add) 的 dry-run 只预览更改。预演路径相对于执行目录。从 packages/ui 运行，应看到 src/components/button.tsx；从 apps/shell 按工作区别名生成时，目标是同一文件。

## 2026-12-20 原项目复查（历史记录）

上次检查时只完成了 Shell 的依赖安装。下面是基于原项目开发模式及生产预览的对照结果。上一轮的独立副本和本仓库分开验收。

| 项目      | 当前结果                                                                    | 继续位置                |
| --------- | --------------------------------------------------------------------------- | ----------------------- |
| Vite      | tailwindcss 和 @tailwindcss/vite 均为 4.3.5，plugins 中还没有 tailwindcss() | 第 1 节，从修改配置开始 |
| UI 工作区 | 只导出了原生异步按钮，缺少 shadcn 依赖和 UI 包的 CSS 导出                   | 第 2 节                 |
| CLI 配置  | Shell 与 UI 的 components.json 尚未创建                                     | 第 3 节                 |
| 主题      | 缺少 packages/ui/src/theme/globals.css，Shell 仍使用原 CSS                  | 第 4 节                 |
| 按钮      | 尚无 button.tsx，实测 data-slot 为空、min-width 为 0px                      | 第 5、6 节              |

**判定方法**：固定浏览器为浅色偏好，手动切换 html 上的 dark 类。只有手动切换生效，才能验证下一课 Jotai 想控制的那条样式路径。当前系统切深色时背景会变暗，来源是旧 index.css 中的 prefers-color-scheme。通过类型检查或构建并不能证明共享按钮已经接入。确认共享主题生效后再继续主题偏好存储。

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

**已完成。** 下面保留插件示例以供对照。按 [Tailwind 的 Vite 指南](https://tailwindcss.com/docs/installation/using-vite) 修改现有 `apps/shell/vite.config.ts`。保留 TanStack Router 在 react() 之前、现有代码分割、@/ 路径和 /api 代理。只需要新增 Tailwind 导入与插件调用，完整配置如下。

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

## 2. 对照当前项目检查配置

### 2.1 区分通用依赖和 Button 的依赖

**使用按钮时无需手写 ButtonPrimitive。** [官网 Usage](https://ui.shadcn.com/docs/components/button#usage) 从已生成的文件导入 Button。在回音里完成共享包导出后，Shell 用 `@huiyinli/ui/components/button`，同目录的 ButtonAsync 用 `./button`。生成和直接复制组件源码是两种可选方式，使用 CLI 就无需再手写 button.tsx。

[官方 Base UI 版 Button 源码第 1 行](https://github.com/shadcn-ui/ui/blob/main/apps/v4/registry/bases/base/ui/button.tsx#L1) 在文件内部给底层 Button 起名 ButtonPrimitive。选中的 [base-nova 样式元数据](https://ui.shadcn.com/r/styles/base-nova/style.json) 已声明 @base-ui/react，而 [Button 条目](https://ui.shadcn.com/r/styles/base-nova/button.json) 单独列出的依赖只有 cn。因此先检查 UI 包是否已经安装底层依赖，缺少时再补装。

你已经安装 [通用手动安装页](https://ui.shadcn.com/docs/installation/manual) 列出的 5 个包。该页没有列出 @base-ui/react，是因为组件底层由具体实现决定。打开 [Button](https://ui.shadcn.com/docs/components/button#installation)，选 Base UI，再选 Installation → Manual → Bun。[base-nova 按钮源码](https://ui.shadcn.com/r/styles/base-nova/button.json) 直接导入 @base-ui/react/button。2026-12-21 用本项目副本复现：CLI 生成成功后，UI 包仍因缺少该模块报 TS2307。

本项目已在 package.json 声明依赖，运行根目录的 bun install 即可。以下是从零开始时在 packages/ui 添加该声明的命令，当前无需重复执行。

```bash
bun add @base-ui/react
```

### 2.2 先修正 packages/ui/tsconfig.json

原文件第 9 行 baseUrl 在当前 TypeScript 7.0.2 下触发 TS5102。顶层 imports 只属于 package.json，且仅供使用 # 别名时配置。当前 UI 包采用自身包名配合 exports，因此不需要 # 映射或 @/* 映射。原来的 @/* → ./* 会指向包根目录。不要改动 Shell 内已有的 @/* → ./src/*。参考 [TypeScript paths](https://www.typescriptlang.org/tsconfig/paths.html) 和 [shadcn 别名](https://ui.shadcn.com/docs/components-json#aliases)。

以下是保留原有注释的 UI 包配置。tsconfig 支持注释，后面的 package.json 和 components.json 不支持。

```jsonc
{
  "compilerOptions": {
    "target": "ES2023", // JavaScript 目标版本

    "lib": [
      "ES2023",
      "DOM", // 支持浏览器 API
    ],

    "module": "ESNext", // 使用 ES Module

    "moduleResolution": "Bundler", // 适配现代构建工具

    "jsx": "react-jsx", // 支持 React JSX

    "strict": true, // 开启严格类型检查

    "noEmit": true, // 仅执行类型检查，不生成 JS 文件

    "skipLibCheck": true, // 跳过依赖声明文件检查
  },

  "include": ["src"],
}
```

### 2.3 合并 packages/ui/package.json

第一个工作区练习只导出 button-async。当前项目已使用下面的通配符导出，Button 和 ButtonAsync 都能按文件名导入。给 UI 包直接声明 tailwindcss，因为 src/styles/globals.css 自己导入了它。react-dom 和 @types/react-dom 在此示例中与 Shell 的版本范围对齐。其他已有依赖和版本保留。

```json
{
  "name": "@huiyinli/ui",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "exports": {
    "./components/*": "./src/components/*.tsx",
    "./lib/*": "./src/lib/*.ts",
    "./hooks/*": "./src/hooks/*.ts",
    "./globals.css": "./src/styles/globals.css"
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

旧锁文件缺少 UI 工作区新增依赖时，从 UI 包解析 `@base-ui/react/button` 和 `tailwindcss` 会返回 `MODULE_NOT_FOUND`。本项目已同步，无需重复执行。首次搭建或更新依赖声明后，在仓库根目录执行 [Bun 工作区安装](https://bun.com/docs/pm/workspaces)。

```bash
bun install
```

## 3. 按现有文件名配置两份 components.json

你使用的 src/styles/globals.css 和 src/lib/utils.ts 与官网名称一致，保留即可。之前教程建议的 theme/ 和 cn.ts 是另一组命名，不要混用。两个文件的 tailwind.css 均相对于各自的 components.json，指向同一份共享样式。

### apps/shell/components.json（已配置）

Shell 内部代码仍用 `@/`。在 Shell 执行 CLI 时，`aliases.components` 负责应用组件，`aliases.ui` 负责共享基础组件。两份配置都已存在，下面的内容仅供核对。

2026-12-21 在原项目用 shadcn 4.24.1 预演。Shell 的 `aliases.components` 改为 `@/components/blocks` 后，`login-01` 预演把表单放在 `apps/shell/src/components/blocks/login-01/components/login-form.tsx`，Button 等基础组件仍指向 `packages/ui/src/components/`。这次没有生成登录模板，也无需移动已有业务组件。

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "base-nova",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "../../packages/ui/src/styles/globals.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@/components/blocks",
    "utils": "@huiyinli/ui/lib/utils",
    "ui": "@huiyinli/ui/components",
    "lib": "@/lib",
    "hooks": "@/hooks"
  },
  "iconLibrary": "lucide"
}
```

### packages/ui/components.json（已配置）

保留当前 base-nova、rsc: false 和原有 CSS 路径。用下列工作区别名替换单应用的 @/components/ui 等配置。保留现有 src/lib/utils.ts 的 cn 导出。

```json
{
  "$schema": "https://ui.shadcn.com/schema.json",
  "style": "base-nova",
  "rsc": false,
  "tsx": true,
  "tailwind": {
    "config": "",
    "css": "src/styles/globals.css",
    "baseColor": "neutral",
    "cssVariables": true,
    "prefix": ""
  },
  "aliases": {
    "components": "@huiyinli/ui/components",
    "utils": "@huiyinli/ui/lib/utils",
    "ui": "@huiyinli/ui/components",
    "lib": "@huiyinli/ui/lib",
    "hooks": "@huiyinli/ui/hooks"
  },
  "iconLibrary": "lucide"
}
```

## 4. 连接 UI 包和 Shell 的样式入口

保留已有的 packages/ui/src/styles/globals.css，包括中性色变量、暗色主题及三个 CSS 导入。下面这行已在 @import 之后配置，保留一次即可。

```css
@source "../components"; /* 扫描 UI 包的组件，路径相对于 src/styles/globals.css */
```

### 为什么共享包要写 @source，Shell 可以省略？

保留 `apps/shell/src/main.tsx` 中的 `import "@/index.css"`。Shell 的 `@import "@huiyinli/ui/globals.css"` 加载主题和 Tailwind 入口。`@source` 只补充扫描路径，路径相对写下指令的 CSS 文件解析。见 [Tailwind 源码检测](https://tailwindcss.com/docs/detecting-classes-in-source-files)。

Tailwind 在构建时把源码当普通文本，找出能识别的完整工具类并生成 CSS。例如 `pending ? "opacity-50" : "opacity-100"` 可以识别，拼接 `opacity-${value}` 无法确定完整类名。Vite 能加载共享组件，并不保证 Tailwind 扫到了它的类名。

- Shell 的 `src/index.css` 中，`./` 指向 apps/shell/src。当前 Vite 从 apps/shell 构建，自动扫描已经覆盖这里。显式声明可以省略，保留也可以。
- UI 包的 `src/styles/globals.css` 中，`../components` 指向 packages/ui/src/components。它在 Shell 自动扫描范围外，保留这条指令。如果一个类名也出现在 Shell 中，即使漏扫 UI 包，这个类也可能生效。

**隔离对照**。2026-12-21 在临时副本用 Vite 8.4.4 和 Tailwind 4.3.5 分别构建。只在 HealthPage 写入 `min-w-[317px]`，只在当时的异步按钮写入 `max-w-[419px]`。五次构建的 JS 都含两个类名，检查产物 CSS 得到下表。测试类没有写入原仓库。

| 配置                         | Shell 独有样式 | UI 独有样式 | 主题变量 --primary |
| ---------------------------- | -------------- | ----------- | ------------------ |
| 两处 @source 均保留          | 有             | 有          | 有                 |
| 仅保留 UI 的 @source         | 有             | 有          | 有                 |
| 仅保留 Shell 的 @source      | 有             | 无          | 有                 |
| 省略两处 @source             | 有             | 无          | 有                 |
| 仅移除 Shell 的共享 CSS 导入 | 无             | 无          | 无                 |

前四组均导入共享 CSS，并保留 Tailwind 的默认自动扫描。如果以后改成 `@import "tailwindcss" source(none)`，就要显式指定 Shell 和 UI 的扫描目录。

### apps/shell/src/index.css

Shell 通过共享 UI 包读取主题。已删除旧模板的颜色变量、系统深色媒体查询和示例样式。保留原有导入、扫描声明和注释。当前 `@source "./"` 可以省略，它不影响共享包的扫描路径。

`@layer base` 管理基础排版，`@layer components` 管理社区与账号布局。导航高亮使用共享主题的 accent 和 accent-foreground，屏幕宽度不超过 640px 时切换为横向导航。

```css
@import "@huiyinli/ui/globals.css"; /* 引入共享 UI 包的全局主题 */
@source "./"; /* 扫描当前应用 src 目录下的工具类 */

@layer base {
  body {
    @apply antialiased;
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

  button:not(:disabled) {
    cursor: pointer;
  }
}

@layer components {
  #root {
    @apply mx-auto flex min-h-svh max-w-6xl flex-col border-x text-center;
  }

  .community-header {
    @apply flex items-center justify-between border-b px-7 py-5;
  }

  .community-body {
    @apply grid flex-1;
    grid-template-columns: 180px minmax(0, 1fr);
  }

  .community-nav {
    @apply flex flex-col gap-2 border-r px-4 py-6;
  }

  .community-nav a {
    @apply text-foreground hover:bg-accent rounded-lg p-2.5 hover:no-underline;
  }

  .community-nav a[data-status="active"] {
    @apply bg-accent text-accent-foreground font-semibold;
  }

  .community-content {
    @apply px-4 py-6;
  }

  .community-content p,
  .auth-layout p {
    @apply my-4;
  }

  .auth-layout {
    @apply m-auto px-4 py-8;
  }

  @media (max-width: 640px) {
    .community-body {
      @apply block;
    }

    .community-nav {
      @apply flex-row flex-wrap justify-center border-r-0 border-b p-2;
    }
  }
}
```

## 5. 用 CLI 生成 Button

**本项目已生成，无需重复执行添加命令。** 当前文件位于 `packages/ui/src/components/button.tsx`。生成文件直接从 `@base-ui/react/button` 引入底层组件，用 `cva` 管理 variant 与 size，用 `cn` 包合并类名。保留生成的导入即可。Shell 可以通过 `@huiyinli/ui/components/button` 引用 Button。

项目根目录的 [Oxfmt 脚本](https://oxc.rs/docs/guide/usage/formatter/quickstart) 会格式化匹配的文件。本次复查已通过。以后生成组件后若出现格式差异，可以执行以下命令并检查变更。

```bash
bun run fmt
bun run fmt:check
```

### 首次生成时参考

**运行前核对**：先确认两份 components.json 已保存、工作区依赖已安装。按 [Monorepo 文档](https://ui.shadcn.com/docs/monorepo#add-components-to-your-project)，命令从应用目录 apps/shell 发起，目标由 aliases.ui 和 UI 包的 exports 共同确定。

若看到 `You need to create a components.json file to add components. Proceed?`，选 **No**。选 Yes 会转入自动初始化，在本项目的独立 UI 包中会遇到框架检测失败。返回第 2～4 节核对文件，不用重建 UI 包。

本项目选择在 `packages/ui` 直接添加共享组件。进入该目录执行一次 [Button 官方 CLI 命令](https://ui.shadcn.com/docs/components/base/button)，其中 --bun 来自官网 Bun 选项。

```bash
bunx --bun shadcn@latest add button
```

预期生成 `packages/ui/src/components/button.tsx`。本仓库从两个目录预演都指向同一个文件，无需再到 Shell 执行。

- 若提示创建 components.json，先核对当前目录与两份配置。已有配置时不用重新初始化。
- 若提示覆盖同名 Button，先保留已有文件并比较差异。生成目标为 `packages/ui/src/components/button.tsx`，已有的 button-async.tsx 由你维护。
- 若报 hooks 别名无法解析，检查 UI 包 exports 中的 ./hooks/*，以及两份配置中 aliases.hooks 各自的范围。
- CLI 可能同时更新 globals.css 或锁文件，检查差异。React 组件的 className 由 Vite 插件和共享主题共同生成样式。

### 生成组件后怎样整理长类名

用 CLI 添加或更新组件后，先看本次改动清单。例如引入 [Field](../../packages/ui/src/components/field.tsx) 时，还要检查它引用的 [Label](../../packages/ui/src/components/label.tsx) 和 [Separator](../../packages/ui/src/components/separator.tsx)。确认 Shell 能从共享包导入组件，保留已有定制内容。

1. 查看 Tailwind 类名提示。对照 [FieldLabel 的聚焦样式](10-开发问题记录.md#issue-050fieldlabel-焦点类名提示)，确认新旧写法生成的选择器条件和样式一致。
2. 将超过 100 个字符的样式行拆成完整的类名组。[Input](../../packages/ui/src/components/input.tsx) 用 `cn()` 分开基础布局、聚焦、禁用、校验和主题，保留最后的 `className`。[Button](../../packages/ui/src/components/button.tsx) 的 `cva()` 用数组分组，保持各个变体的类名顺序。每组前加中文注释，解释样式在什么条件下生效。
3. 格式化后单独复查行长。项目的 `bun run fmt:check` 通过时，单个字符串仍可能超过 100 个字符。接着检查 lint、共享包类型、Shell 生产构建和实际交互。

## 6. 共享异步按钮 ButtonAsync

`packages/ui/src/components/button-async.tsx` 在同目录复用 shadcn 的 `button.tsx`。调用方把请求状态传给 `status`，并决定何时重置。按钮不发请求、不计时，也无须依赖 TanStack Query。原先传入的布尔值 `pending` 已改为组件内从 `status` 推导。

| status       | 默认显示  | 图标                         | 禁用规则                    |
| ------------ | --------- | ---------------------------- | --------------------------- |
| idle（默认） | children  | 保留原内容                   | 由 disabled 决定            |
| pending      | 处理中... | LoaderCircle，减少动画时静止 | 始终禁用，aria-busy 为 true |
| success      | 操作成功  | Check                        | 由 disabled 决定            |
| error        | 重试      | RotateCcw                    | 由 disabled 决定            |

通过 `pendingText`、`successText` 和 `errorText` 自定义文案。默认 `type="button"`，需要提交表单时显式传 `type="submit"`。后续使用 Mutation 时可以直接传 `status={mutation.status}`，并按业务需求重置。

```tsx
import { Check, LoaderCircle, RotateCcw } from "lucide-react";
import type { ComponentPropsWithoutRef } from "react";

import { Button } from "./button"; // 复用共享按钮的样式、尺寸和交互

export type ButtonAsyncStatus = "idle" | "pending" | "success" | "error";

export type ButtonAsyncProps = ComponentPropsWithoutRef<typeof Button> & {
  status?: ButtonAsyncStatus; // 由调用方控制状态和重置时机
  pendingText?: string; // 请求期间展示的文字
  successText?: string; // 操作成功后的提示
  errorText?: string; // 操作失败后的重试提示
};

const statusIcons = {
  idle: null,
  pending: LoaderCircle,
  success: Check,
  error: RotateCcw,
};

export function ButtonAsync({
  status = "idle",
  pendingText = "处理中...",
  successText = "操作成功",
  errorText = "重试",
  children, // 正常情况下展示的内容
  disabled,
  type = "button", // 默认避免触发表单提交
  ...props // 保留原生 button 的其他属性
}: ButtonAsyncProps) {
  const pending = status === "pending"; // 当前是否正在执行异步操作
  const Icon = statusIcons[status];
  const labels = { idle: children, pending: pendingText, success: successText, error: errorText };

  return (
    <Button
      {...props}
      type={type}
      disabled={disabled || pending} // 请求期间自动禁用
      aria-busy={pending} // 向辅助技术说明当前处于忙碌状态
    >
      {Icon && (
        <Icon
          aria-hidden="true"
          data-icon="inline-start"
          className={pending ? "motion-safe:animate-spin" : undefined}
        />
      )}
      {labels[status]}
    </Button>
  );
}
```

### 健康页如何传递状态

`apps/shell/src/components/health/health-page.tsx` 首次加载显示连接提示，首次失败时用基础 Button 重新连接。已有数据时，isFetching 优先于旧错误。刷新中显示 pending，失败保留上次数据并允许重试，成功后返回 idle，按钮恢复「刷新数据」。这样不会在首次加载成功后一直显示成功提示。

```tsx
import { Button } from "@huiyinli/ui/components/button";
import { ButtonAsync } from "@huiyinli/ui/components/button-async";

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

      <ButtonAsync
        className="min-w-28" // 切换文案和图标时保持按钮宽度
        status={isFetching ? "pending" : error ? "error" : "idle"} // TanStack Query 请求状态
        pendingText="刷新中..."
        errorText="重试刷新"
        onClick={() => refetch()} // 手动刷新接口
      >
        刷新数据
      </ButtonAsync>
    </main>
  );
}
```

## 7. 验收

1. 在 services/api 和 apps/shell 各自运行 `bun run dev`。如果 Hono 已经在运行，仅重启 Vite 即可。
2. 打开 /health，在浏览器中检查刷新按钮。应有 data-slot="button"，说明实际渲染了 shadcn 组件。min-w-28 来自 Shell，bg-primary、inline-flex 和 disabled:opacity-50 来自 UI 包。
3. 在 Network 限速，点一次刷新。等待过渡结束，确认按钮 disabled、aria-busy 为 true、透明度 0.5，成功后恢复并更新时间。
4. 在开发者工具 Elements 中临时给 html 加 dark 类，确认按钮从深色中性色变为浅色中性色。移除 dark 后恢复。这是手动验收，尚未做主题偏好持久化。
5. 在 apps/shell 执行 `bun run build`。在根目录执行 `bun run fmt`、`bun run lint`、`bun run fmt:check`，逐项检查变化。

### 验证记录

- [x] 隔离副本：UI 类型检查、Shell 生产构建、lint 和格式检查通过。
- [x] 隔离副本：开发服务器和生产预览都渲染了 Button。默认根字号下最小宽度为 112px，模拟慢请求期间禁用，恢复后仅多一次请求。手动切换 dark 类后颜色发生变化。
- [x] 2026-12-21 精简副本：未把 shadcn、tw-animate-css 或 lucide-react 写入工作区依赖。通过 bunx 生成 Button，UI 类型检查、Shell 生产构建、开发与预览模式的按钮状态和明暗颜色均通过。此前的完整版副本保留了这三个依赖。
- [x] 2026-12-21 从独立副本的 packages/ui 执行 add button，生成到 src/components/button.tsx，保留原异步按钮，UI 类型检查通过。详见原仓库《10》ISSUE-009。
- [x] 当前项目的独立副本：按本页配置在 apps/shell 生成 Button 至 packages/ui，补齐 Base UI 后 UI 类型检查、Shell 构建、浏览器开发模式和生产预览通过，明暗主题与按钮禁用正常。
- [x] 实际项目：TS5102 已修复，类型、构建、格式、lint、CLI 预演与现有子路径导出验证通过。
- [x] 实际项目已同步新增依赖，Shell 生产构建含共享主题变量。
- [x] 2026-12-21 实际项目清理旧样式后，生产预览在 1280px 和 375px 宽度下通过六页检查。手动切换 html.dark 后背景、文字、边框和导航高亮均变化。
- [x] 2026-12-21 实际项目已生成 Button。UI 包单独类型检查、Shell 构建、Oxlint 和组件导出路径检查通过。通过 Shell 的 Vite 配置在内存中单独渲染该组件，验证了点击、明暗主题、默认高度 32px、outline 大号高度 36px 和禁用透明度 0.5。
- [x] 2026-12-21 [ISSUE-002](10-开发问题记录.md) 已复验通过。健康页已从 `@huiyinli/ui/components/button-async` 导入 ButtonAsync。
- [x] 2026-12-21 开发模式和生产预览均通过健康页检查。按钮宽度为 112px，刷新时显示旋转图标、透明度为 0.5，重复点击只发一次请求。模拟 502 时验证了保留旧数据、失败重试与首次连接失败后的恢复。切换 html.dark 后按钮颜色变化。
- [x] 独立渲染四种状态，验证自定义文案、默认文案、图标、外部 disabled、type、尺寸和减少动画偏好。测试通过 Vite 内存入口加载本项目组件，未写入额外页面。
- 检查时 3000 端口没有运行服务。浏览器测试使用 Hono CLI 请求实际接口的响应，并模拟延迟和 502。本轮未通过 3000 端口验证网络代理。
