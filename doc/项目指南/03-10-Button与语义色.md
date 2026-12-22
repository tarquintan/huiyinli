# 03-10 回音里｜从 Button 理解五种语义色

[项目目录](README.md) · [上一课 · 拆分共享主题](03-09-共享主题颜色拆分.md) · [V1 进度](08-V1开发与验收.md)

```text
packages/ui/src/styles/
└── globals.css    # 修改，移除一条没有来源的颜色映射
```

**进度**　2026-12-21，已完成。原项目已移除无效映射并通过验收。第 4 节记录清理方法，无需重复操作。

## 1. 先想一个发帖场景

假设编辑框下方并排放着「发布动态」「保存草稿」和「删除动态」。发布是主要目标，保存草稿是可选操作，删除会丢失内容。组件的外观应该能帮助用户判断操作的用途和风险。

以下是演示写法，按钮仅展示样式。参见 [shadcn 语义色说明](https://ui.shadcn.com/docs/theming) 和 [Base UI 版 Button](https://ui.shadcn.com/docs/components/base/button)。项目中的实际类名以 [button.tsx](../../packages/ui/src/components/button.tsx) 为准。

```tsx
import { Button } from "@huiyinli/ui/components/button"; // 使用共享 UI 包中的按钮

export function PostActions() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="button">发布动态</Button> {/* 默认变体使用 primary */}
      <Button type="button" variant="secondary">
        保存草稿
      </Button>
      <Button type="button" variant="destructive">
        删除动态
      </Button>
    </div>
  );
}
```

![离线示例截图，淡紫色、青色和黄色是为区分用法而临时设置的对照色](图解/03-10-语义色对照.png)

截图中的对照色只用于教学。真实项目的 `secondary`、`accent`、`muted` 底色在浅色下都是 `oklch(0.97 0 0)`，深色下都是 `oklch(0.269 0 0)`。三者用途不同，后续调整导航高亮时只改 `--accent`，就可以保留次要按钮与辅助区域原来的颜色。

## 2. 先选用途，再看组件怎么用

| 用途               | 颜色名        | 回音里的例子                                                                  |
| ------------------ | ------------- | ----------------------------------------------------------------------------- |
| 主要操作           | `primary`     | 健康页「刷新数据」和主题选择器的当前选项，使用默认 Button                     |
| 次要操作           | `secondary`   | 与「发布动态」并列的「保存草稿」，使用 secondary 变体                         |
| 交互高亮           | `accent`      | Shell 社区导航的当前项用 `bg-accent text-accent-foreground`                   |
| 弱化区域或辅助文字 | `muted`       | 主题选择器外层用 `bg-muted`，辅助说明可用 `text-muted-foreground`             |
| 有破坏性的操作     | `destructive` | 「删除动态」使用 destructive 变体，已经发生的刷新错误仍用 `status-error` 标签 |

`muted` 和它的前景色位于 [surface.css](../../packages/ui/src/theme/surface.css)。其他四项位于 [control.css](../../packages/ui/src/theme/control.css)。健康页的成功和错误标签由 [status.css](../../packages/ui/src/theme/status.css) 管理。

## 3. 为什么没有 variant="primary"？

Button 的 `variant` 选择一整组样式。颜色变量只决定其中某个位置用什么颜色。当前的六种变体由 `buttonVariants` 定义，最终由 `cn` 合并传入的类名。

| variant       | 当前组件的实际规则                                                                  |
| ------------- | ----------------------------------------------------------------------------------- |
| `default`     | 省略 variant 时生效，`bg-primary text-primary-foreground`                           |
| `secondary`   | `bg-secondary text-secondary-foreground`，悬停时混入少量正文色                      |
| `outline`     | 描边按钮，浅色悬停用 `bg-muted`，深色用半透明的 `input`                             |
| `ghost`       | 默认透明，当前 Nova 样式悬停用 `muted`，深色时为 `muted/50`                         |
| `destructive` | `text-destructive`，浅色底色为 `bg-destructive/10`，深色为 `dark:bg-destructive/20` |
| `link`        | `text-primary`，悬停时出现下划线                                                    |

例如 [主题选择器](../../apps/shell/src/components/core/actions/theme-switcher.tsx) 用 `theme === value ? "default" : "ghost"` 区分选中项和其他项，外层又用了 `bg-muted`。这三个角色共同组成一个控件。项目没有名为 `primary`、`accent` 或 `muted` 的 Button 变体。

**动手观察**　在浏览器开发者工具的元素面板选中 `<html>`。临时在该元素上加 `--accent: #b6f2de`，观察当前导航项。再只改 `--muted`，观察主题按钮组底色。刷新即可撤销。深色模式下请同时选择可读的前景色，或在浅色模式下完成这项练习。

## 4. 本次练习只清理一条映射

下面是清理前的两行映射。[globals.css](../../packages/ui/src/styles/globals.css) 的 `@theme inline` 中现在只保留第一行。

```css
--color-destructive: var(--destructive); /* 保留，当前按钮会使用 */
--color-destructive-foreground: var(--destructive-foreground); /* 删除，缺少源变量 */
```

为什么这行可以删？当前两套主题都只定义了 `--destructive`。危险按钮把它用作文字色，又用它生成半透明底色。项目中没有组件使用 `text-destructive-foreground`。用 [Tailwind 的 inline 映射](https://tailwindcss.com/docs/theme#referencing-other-variables) 生成这个文字工具类时，引用缺失会使这条颜色声明失效。独立实验里文字继承了父元素的颜色。

保留 `--destructive`、状态色、Button 的变体和 `cn`。未来如果引入实心危险操作按钮，可以再定义与底色匹配的明暗前景色，并一起补回映射。

## 5. 如何验证

1. 在仓库根目录运行 `bun run lint` 和 `bun run fmt:check`，在 `apps/shell` 运行 `bun run build`。
2. 打开健康页，检查浅色和深色下的「刷新数据」、主题选择器和导航选中项。已获取数据后模拟一次刷新失败，确认状态标签仍可显示。
3. 在 `apps` 和 `packages` 的源文件中搜索 `destructive-foreground`，确认旧映射和相关调用都不存在。这个练习不会给根元素补出新变量，单看变量为空无法证明清理完成。

2026-12-21，原项目已移除该映射，剩余 35 条颜色映射均有对应的源变量。UI 类型检查、Shell 构建、lint 与格式检查通过。修改前后生成的生产 CSS 逐字节相同。Chrome 开发模式与生产预览使用模拟的成功和 502 响应验证了明暗切换、状态标签及重试。[ISSUE-019](10-开发问题记录.md) 已关闭。
