import { Label } from "@huiyinli/ui/components/label";
import { Separator } from "@huiyinli/ui/components/separator";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { useMemo } from "react";

function FieldSet({ className, ...props }: React.ComponentProps<"fieldset">) {
  return (
    <fieldset
      data-slot="field-set"
      className={cn(
        // 字段纵向排列
        "flex flex-col gap-4",

        // 直接包含复选框组或单选框组时缩小间距
        "has-[>[data-slot=checkbox-group]]:gap-3",
        "has-[>[data-slot=radio-group]]:gap-3",

        className,
      )}
      {...props}
    />
  );
}

function FieldLegend({
  className,
  variant = "legend",
  ...props
}: React.ComponentProps<"legend"> & { variant?: "legend" | "label" }) {
  return (
    <legend
      data-slot="field-legend"
      data-variant={variant}
      className={cn(
        "mb-1.5 font-medium data-[variant=label]:text-sm data-[variant=legend]:text-base",
        className,
      )}
      {...props}
    />
  );
}

function FieldGroup({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-group"
      className={cn(
        // 子字段按当前组的宽度切换布局
        "group/field-group @container/field-group flex w-full flex-col gap-5",

        // 复选框组与嵌套字段组的间距
        "data-[slot=checkbox-group]:gap-3",
        "*:data-[slot=field-group]:gap-4",

        className,
      )}
      {...props}
    />
  );
}

const fieldVariants = cva("group/field flex w-full gap-2 data-[invalid=true]:text-destructive", {
  variants: {
    orientation: {
      vertical: "flex-col *:w-full [&>.sr-only]:w-auto",
      horizontal: [
        // 默认居中，有多行内容时改为顶部对齐
        "flex-row items-center",
        "has-[>[data-slot=field-content]]:items-start",
        "*:data-[slot=field-label]:flex-auto",

        // 让复选框和单选框对齐首行文字
        "has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
      ],
      responsive: [
        // 窄容器纵向排列，字段组达到 md 宽度时切换为横向
        "flex-col *:w-full",
        "@md/field-group:flex-row @md/field-group:items-center @md/field-group:*:w-auto",

        // 横向排列时沿用标签和多行内容的对齐规则
        "@md/field-group:has-[>[data-slot=field-content]]:items-start",
        "@md/field-group:*:data-[slot=field-label]:flex-auto",
        "[&>.sr-only]:w-auto",
        "@md/field-group:has-[>[data-slot=field-content]]:[&>[role=checkbox],[role=radio]]:mt-px",
      ],
    },
  },
  defaultVariants: {
    orientation: "vertical",
  },
});

function Field({
  className,
  orientation = "vertical",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof fieldVariants>) {
  return (
    <div
      role="group"
      data-slot="field"
      data-orientation={orientation}
      className={cn(fieldVariants({ orientation }), className)}
      {...props}
    />
  );
}

function FieldContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-content"
      className={cn("group/field-content flex flex-1 flex-col gap-0.5 leading-snug", className)}
      {...props}
    />
  );
}

function FieldLabel({ className, ...props }: React.ComponentProps<typeof Label>) {
  return (
    <Label
      data-slot="field-label"
      className={cn(
        // 基础布局
        "group/field-label peer/field-label flex w-fit gap-2 leading-snug",

        // 禁用状态
        "group-data-[disabled=true]/field:opacity-50",

        // 选中状态
        "has-data-checked:border-primary/30 has-data-checked:bg-primary/5",

        // 标签直接包裹 Field 时显示圆角和边框
        "has-[>[data-slot=field]]:rounded-lg",
        "has-[>[data-slot=field]]:border",

        // 内部没有禁用控件时才显示悬浮背景
        "has-[>[data-slot=field]]:not-has-[:disabled,[data-disabled]]:hover:bg-muted/50",

        // 内部控件获得键盘焦点时高亮整个标签
        "has-[>[data-slot=field]]:has-focus-visible:border-ring",
        "has-[>[data-slot=field]]:has-focus-visible:ring-3",
        "has-[>[data-slot=field]]:has-focus-visible:ring-ring/50",

        // 内部间距
        "*:data-[slot=field]:p-2.5",

        // 深色主题下的选中状态
        "dark:has-data-checked:border-primary/20 dark:has-data-checked:bg-primary/10",

        // 包裹 Field 时占满宽度，子元素纵向排列
        "has-[>[data-slot=field]]:w-full has-[>[data-slot=field]]:flex-col",

        className,
      )}
      {...props}
    />
  );
}

function FieldTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="field-label"
      className={cn(
        // 标题布局和文字
        "flex w-fit items-center gap-2 text-sm font-medium",

        // 跟随字段的禁用状态
        "group-data-[disabled=true]/field:opacity-50",

        className,
      )}
      {...props}
    />
  );
}

function FieldDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <p
      data-slot="field-description"
      className={cn(
        // 说明文字与横向布局下的换行
        "text-left text-sm leading-normal font-normal text-muted-foreground",
        "group-has-data-horizontal/field:text-balance",

        // 根据前面的标题和当前排列位置调整间距
        "[[data-variant=legend]+&]:-mt-1.5",
        "last:mt-0 nth-last-2:-mt-1",

        // 说明中的链接
        "[&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-primary",

        className,
      )}
      {...props}
    />
  );
}

function FieldSeparator({
  children,
  className,
  ...props
}: React.ComponentProps<"div"> & {
  children?: React.ReactNode;
}) {
  return (
    <div
      data-slot="field-separator"
      data-content={!!children}
      className={cn(
        "relative -my-2 h-5 text-sm group-data-[variant=outline]/field-group:-mb-2",
        className,
      )}
      {...props}
    >
      <Separator className="absolute inset-0 top-1/2" />
      {children && (
        <span
          className="bg-background text-muted-foreground relative mx-auto block w-fit px-2"
          data-slot="field-separator-content"
        >
          {children}
        </span>
      )}
    </div>
  );
}

function FieldError({
  className,
  children,
  errors,
  ...props
}: React.ComponentProps<"div"> & {
  errors?: Array<{ message?: string } | undefined>;
}) {
  const content = useMemo(() => {
    if (children) {
      return children;
    }

    if (!errors?.length) {
      return null;
    }

    const uniqueErrors = [...new Map(errors.map((error) => [error?.message, error])).values()];

    if (uniqueErrors?.length == 1) {
      return uniqueErrors[0]?.message;
    }

    return (
      <ul className="ml-4 flex list-disc flex-col gap-1">
        {uniqueErrors.map((error, index) => error?.message && <li key={index}>{error.message}</li>)}
      </ul>
    );
  }, [children, errors]);

  if (!content) {
    return null;
  }

  return (
    <div
      role="alert"
      data-slot="field-error"
      className={cn("text-sm font-normal text-destructive", className)}
      {...props}
    >
      {content}
    </div>
  );
}

export {
  Field,
  FieldLabel,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLegend,
  FieldSeparator,
  FieldSet,
  FieldContent,
  FieldTitle,
};
