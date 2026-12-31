import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const buttonVariants = cva(
  [
    // 基础布局和边框
    "group/button inline-flex shrink-0 items-center justify-center",
    "rounded-lg border border-transparent bg-clip-padding",

    // 文字与过渡
    "text-sm font-medium whitespace-nowrap transition-all outline-none select-none",

    // 键盘聚焦
    "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",

    // 普通按钮按下时轻微下移，弹出菜单的触发按钮保持原位
    "active:not-aria-[haspopup]:translate-y-px",

    // 禁用状态
    "disabled:pointer-events-none disabled:opacity-50",

    // 校验失败时的边框与焦点环
    "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
    "dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",

    // 图标不拦截点击，未指定尺寸时使用默认大小
    "[&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  ],
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        outline: [
          // 描边按钮的基础色、悬浮和展开状态
          "border-border bg-background",
          "hover:bg-muted hover:text-foreground",
          "aria-expanded:bg-muted aria-expanded:text-foreground",

          // 深色主题
          "dark:border-input dark:bg-input/30 dark:hover:bg-input/50",
        ],
        secondary: [
          // 悬浮时在次要背景色中混入少量前景色
          "bg-secondary text-secondary-foreground",
          "hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)]",
          "aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ],
        ghost: [
          // 悬浮或展开时显示背景
          "hover:bg-muted hover:text-foreground",
          "aria-expanded:bg-muted aria-expanded:text-foreground",
          "dark:hover:bg-muted/50",
        ],
        destructive: [
          // 危险操作的背景和焦点提示
          "bg-destructive/10 text-destructive hover:bg-destructive/20",
          "focus-visible:border-destructive/40 focus-visible:ring-destructive/20",

          // 深色主题
          "dark:bg-destructive/20 dark:hover:bg-destructive/30",
          "dark:focus-visible:ring-destructive/40",
        ],
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: [
          // 紧凑尺寸，放入按钮组后统一圆角
          "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs",
          "in-data-[slot=button-group]:rounded-lg",

          // 根据图标位置缩小对应一侧的间距
          "has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
          "[&_svg:not([class*='size-'])]:size-3",
        ],
        sm: [
          "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem]",
          "in-data-[slot=button-group]:rounded-lg",

          // 小号按钮使用稍大的默认图标
          "has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5",
          "[&_svg:not([class*='size-'])]:size-3.5",
        ],
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",

        // 纯图标按钮保持正方形
        icon: "size-8",
        "icon-xs": [
          "size-6 rounded-[min(var(--radius-md),10px)]",
          "in-data-[slot=button-group]:rounded-lg",
          "[&_svg:not([class*='size-'])]:size-3",
        ],
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
