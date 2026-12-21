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
