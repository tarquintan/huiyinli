import type { ComponentPropsWithoutRef } from "react";

type PendingButtonProps = ComponentPropsWithoutRef<"button"> & {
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
    <button
      {...props}
      type={type}
      disabled={disabled || pending} // 请求期间自动禁用
      aria-busy={pending} // 向辅助技术说明当前处于忙碌状态
    >
      {pending ? pendingText : children}
    </button>
  );
}
