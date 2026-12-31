"use client";

import { Separator as SeparatorPrimitive } from "@base-ui/react/separator";
import { cn } from "cn";

function Separator({ className, orientation = "horizontal", ...props }: SeparatorPrimitive.Props) {
  return (
    <SeparatorPrimitive
      data-slot="separator"
      orientation={orientation}
      className={cn(
        // 在弹性布局中保持分隔线的厚度
        "shrink-0 bg-border",

        // 水平时铺满宽度，垂直时跟随容器高度
        "data-horizontal:h-px data-horizontal:w-full",
        "data-vertical:w-px data-vertical:self-stretch",

        className,
      )}
      {...props}
    />
  );
}

export { Separator };
