import { Button } from "@huiyinli/ui/components/button"; // 复用共享基础按钮

import { useTheme } from "@/hooks/use-theme"; // 引入主题 Hook

const options = [
  { value: "light", label: "浅色" },
  { value: "dark", label: "深色" },
  { value: "system", label: "跟随系统" },
] as const; // 保留字面量类型，避免 value 被推导为普通 string

export function ThemeSwitcher() {
  const { theme, setTheme } = useTheme(); // 获取当前主题偏好和修改方法

  return (
    <div role="group" aria-label="主题模式" className="bg-muted flex gap-1 rounded-xl p-1">
      {options.map(({ value, label }) => (
        <Button
          key={value} // React 列表唯一标识
          type="button"
          size="sm" // 使用小尺寸按钮
          className="transition-none" // 避免主题切换时文字与背景过渡产生视觉冲突
          variant={theme === value ? "default" : "ghost"} // 根据当前主题决定按钮样式
          aria-pressed={theme === value} // 标记当前按钮是否选中
          onClick={() => setTheme(value)} // 点击时更新 Jotai 状态
        >
          {label}
        </Button>
      ))}
    </div>
  );
}
