import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "cn";
import * as React from "react";

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(
        // 基础尺寸、边框和文字
        "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent",
        "px-2.5 py-1 text-base transition-colors outline-none",

        // 文件选择按钮
        "file:inline-flex file:h-6 file:border-0 file:bg-transparent",
        "file:text-sm file:font-medium file:text-foreground",

        // 占位文字
        "placeholder:text-muted-foreground",

        // 键盘聚焦
        "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",

        // 禁用状态
        "disabled:pointer-events-none disabled:cursor-not-allowed",
        "disabled:bg-input/50 disabled:opacity-50",

        // 校验失败
        "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",

        // 中等及以上屏幕
        "md:text-sm",

        // 深色主题
        "dark:bg-input/30 dark:disabled:bg-input/80",
        "dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",

        className,
      )}
      {...props}
    />
  );
}

export { Input };
