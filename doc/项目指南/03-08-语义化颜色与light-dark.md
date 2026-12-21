# 03-08 回音里｜用语义化颜色和 light-dark() 显示服务状态

[项目目录](README.md) · [上一课 · 派生主题](03-07-Jotai派生Atom与媒体查询.md) · [V1 进度](08-V1开发与验收.md)

```text
回音里社区/
├── packages/ui/src/
│   ├── theme/
│   │   └── status.css            # 新增，定义成功和错误状态的明暗配色
│   └── styles/
│       └── globals.css           # 修改，导入状态色并注册 Tailwind 工具类
└── apps/shell/src/components/health/
    └── health-page.tsx           # 修改，连接状态按请求结果选择颜色
```

**进度**　2026-12-21，本课已完成。原项目已验收 ThemeProvider 和健康页状态色。沿用 Tailwind CSS 4.3.5 和现有共享 UI 包，不需要安装依赖，也无需重新初始化 shadcn。

## 先读懂一对颜色

用户选择深色，健康页显示「在线」。此时要回答两个独立的问题。

- 这条信息表示什么？健康页根据请求结果选「成功」或「错误」。
- 成功时用哪种颜色？共享 UI 包为每种状态定义底色和文字色，浏览器按照实际配色选值。

项目已有的 `--primary` 和 `--primary-foreground` 以用途命名，分别表示主色表面和上面的文字、图标颜色。我们沿用 [shadcn 的配对约定](https://ui.shadcn.com/docs/theming)，给状态标签增加 `--status-success` 和 `--status-success-foreground` 等四个项目自定义变量。以后即使把「成功」改成蓝色，页面也能继续写 `bg-status-success`。

![主题决定明暗，健康页决定语义，浏览器用 light-dark() 选中背景色](图解/03-语义化颜色.png)

[流程图 Mermaid 源码](图解/源码/03-语义化颜色.mmd) 展示成功状态的底色，文字色同理。

上一课的 `root.style.colorScheme = resolvedTheme` 已将 `<html>` 的配色设为 light 或 dark。以下是浏览器对两个参数的选择规则。

```css
/* 先看语法，不需要额外复制这条样式 */
.example {
  background-color: light-dark(#dcfce7, #052e16); /* 浅色取第一个值，深色取第二个值 */
}
```

[light-dark()](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/color_value/light-dark) 依据元素实际采用的 [color-scheme](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Properties/color-scheme) 选择颜色。健康页的标签从根元素继承配色。即使系统为深色，用户固定浅色时也取第一个值。跟随系统的解析已经在 Jotai 中完成。

现有 `.dark` 仍服务于 shadcn 的变量覆盖和 Button 里的 [Tailwind 深色变体](https://tailwindcss.com/docs/dark-mode)。保留它、首屏脚本和当前 Provider。状态标签无须调用 `useResolvedTheme()` 或再写一组 `dark:` 类。

## 1. 在共享 UI 包手动新建 theme/status.css

在 `packages/ui/src/` 下创建单数的 `theme/` 目录，新建 `status.css`。这是本项目手写的共享样式。空文件不会定义变量。本课仅提取新增的状态色，已有的基础主题和图表色继续保留在原处。

```css
:root {
  /* 不支持 light-dark() 时复用中性色，用文字区分状态 */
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

[CSS @supports](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@supports) 检测浏览器是否接受这个颜色函数。未通过检测时，两种状态都会用已有的中性底色与正文色，文字仍能传达状态。支持时，后面的同名变量覆盖前面的备用值。这样可以只维护一组明暗配对。

## 2. 在 styles/globals.css 接入 Tailwind

**文件顶部**　把导入放在已有的三个 `@import` 之后、`@source` 之前。以下为合并后的开头，避免重复导入。

```css
@import "tailwindcss";
@import "tw-animate-css";
@import "shadcn/tailwind.css";
@import "../theme/status.css"; /* 引入共享状态色 */
@source "../components"; /* 让 Tailwind 扫描共享 UI 组件中的工具类 */
```

相对路径从 `packages/ui/src/styles/globals.css` 出发，先回到 `src/`，再进入 `theme/`。Shell 的 `src/index.css` 已经导入 `@huiyinli/ui/globals.css`，内部样式无需单独导出。保留原来的 `@source` 和 `@custom-variant dark`。

**已有的 `@theme inline { ... }` 内**　在 `--color-background` 前加入以下四行声明，原有变量全部保留。

```css
/* 状态标签的底色和文字颜色成对定义 */
--color-status-success: var(--status-success);
--color-status-success-foreground: var(--status-success-foreground);
--color-status-error: var(--status-error);
--color-status-error-foreground: var(--status-error-foreground);
```

以 `bg-status-success` 为例。Tailwind 在构建时识别 `--color-status-success`，根据 [@theme inline](https://tailwindcss.com/docs/theme#referencing-other-variables) 生成使用 `background-color: var(--status-success)` 的规则。浏览器在显示页面时再决定用哪个颜色。切换主题无需重新构建。

## 3. 在 health-page.tsx 使用状态色

将下面一行加在两个共享 Button 的导入之后。现有 UI 包已导出 `lib/utils`，里面的 `cn` 用于合并公共类名和状态对应的类名。

```tsx
import { cn } from "@huiyinli/ui/lib/utils"; // 合并标签的公共样式和状态颜色
```

只替换包含「连接状态」和两个圆点的 `<p>`。其他 JSX、请求逻辑、按钮和原有注释保持不变。

```tsx
<p>
  连接状态：
  <span
    className={cn(
      "inline-block rounded-md px-2 py-1 text-sm font-medium",
      error
        ? "bg-status-error text-status-error-foreground"
        : "bg-status-success text-status-success-foreground",
    )}
  >
    {error ? "刷新失败，当前为上次数据" : "在线"}
  </span>
</p>
```

两个分支都写出[完整的 Tailwind 类名](https://tailwindcss.com/docs/detecting-classes-in-source-files#dynamic-class-names)。构建工具要从源码中识别完整的类名，避免用字符串插值拼出 `bg-status-` 后面的部分。

### 可以直接写 bg-status-success 吗？

可以。始终显示「在线」时，直接写 `className="bg-status-success text-status-success-foreground"` 就能适配浅色和深色。前一个类设置背景，后一个类设置文字，明暗由 CSS 的 `light-dark()` 决定。

健康页还有「刷新失败」状态。三元表达式按 `error` 选择一对颜色，[cn](https://github.com/shadcn-ui/cn) 把选出的颜色和公共的间距、圆角、字号合成一个字符串。回音里保留 `cn`。以下模板字符串仅供理解两种写法的等价性，下一课[拆分共享颜色](03-09-共享主题颜色拆分.md)时无需改动页面。

```tsx
// 在 HealthPage 最后一次 return 前选好颜色
const colors = error
  ? "bg-status-error text-status-error-foreground"
  : "bg-status-success text-status-success-foreground";
```

使用模板字符串时，公共样式也可以只写一次。

```tsx
<span className={`inline-block rounded-md px-2 py-1 text-sm font-medium ${colors}`}>
  {error ? "刷新失败，当前为上次数据" : "在线"}
</span>
```

当共享组件还要接收调用方传入的类名时，`cn` 也能处理常见的 Tailwind 冲突。例如本项目中 `cn("px-2", "px-4")` 返回 `"px-4"`。

**读懂这里的 error。** 如果首次请求失败且没有数据，组件已经在 `if (error && !data)` 分支返回「重新连接」。能走到这段 JSX 就说明已有健康检查数据。因此，错误分支的文字才是「刷新失败，当前为上次数据」。

## 4. 验收与排查

先在 `apps/shell` 执行 `bun run build`。用现有开发服务打开 `/health`，确保 `/api/health` 首次请求成功。需要启动前端时在 `apps/shell` 运行 `bun run dev`。完成后在仓库根目录运行 `bun run lint` 和 `bun run fmt:check`。

| 操作                   | 预期文字                 | 背景色    | 文字颜色  |
| ---------------------- | ------------------------ | --------- | --------- |
| 浅色，首次成功         | 在线                     | `#dcfce7` | `#166534` |
| 深色，仍然成功         | 在线                     | `#052e16` | `#86efac` |
| 深色，重新请求失败     | 刷新失败，当前为上次数据 | `#450a0a` | `#fca5a5` |
| 切到浅色，仍保留旧数据 | 刷新失败，当前为上次数据 | `#fee2e2` | `#991b1b` |

要观察刷新失败，先确认「在线」，在开发者工具里临时阻止 `/api/health`，点页面的「刷新数据」，保留当前页面与缓存。解除阻止后点「重试刷新」，应恢复「在线」。整页刷新可能丢失缓存，进入首次失败分支。

**定位颜色异常**　在浏览器元素面板选中状态标签的 `<span>`，控制台执行下面的表达式。`$0` 代表开发者工具中当前选中的元素。

```js
({
  supported: CSS.supports("color", "light-dark(white, black)"), // 浏览器能否解析颜色函数
  scheme: getComputedStyle($0).colorScheme, // 标签继承的实际设置
  background: getComputedStyle($0).backgroundColor, // 解析后的背景色
  text: getComputedStyle($0).color, // 解析后的文字颜色
});
```

- 页面会变色但标签没有底色，先确认导入路径、`@theme inline` 中的映射以及 `<span>` 上的完整类名。
- 标签总是同一种明暗，检查根元素的 `color-scheme` 是否随切换变化，标签自身是否覆盖了它。
- 浏览器可能显示 `rgb(220, 252, 231)`，它与 `#dcfce7` 表示同一颜色。观察最终的背景和文字属性，变量本身可能仍显示函数表达式。

## 5. 验证记录

2026-12-21，在与原项目相同依赖版本的副本中增加上述三处练习内容。UI 类型检查、Shell 构建和 lint 通过。Chrome 159 开发模式和生产预览中模拟成功与 502 响应，核对了四组前景色和背景色、手选与跟随系统、刷新恢复、失败重试、首次失败及 320px 和 375px 宽度。移除 `.dark` 并保持 `color-scheme: dark` 时，页面背景变浅，标签仍为深色。保留 `.dark` 并单独改成 `color-scheme: light` 时结果相反。

生产预览中临时移除 `@supports` 样式块，验证了中性色回退。未在旧浏览器中实测。

2026-12-21，原项目 UI 类型检查、Shell 构建、lint 与格式检查通过。Chrome 开发与生产预览使用模拟的成功和 502 响应，验证四组明暗颜色、首次失败、重试、窄屏及刷新恢复。通过共享包导出的 `cn` 与模板字符串分别合并健康页的类名，两个分支的输出逐字一致。
