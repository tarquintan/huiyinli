import { ButtonAsync } from "@huiyinli/ui/components/button-async";
import { useForm } from "@tanstack/react-form";

type LoginFormProps = {
  pending: boolean;
  onLogin: (input: { username: string; password: string }) => void;
};

export function LoginForm({ pending, onLogin }: LoginFormProps) {
  const form = useForm({
    defaultValues: { username: "", password: "" }, // 从初始值推导字段类型
    onSubmit: ({ value }) => onLogin(value), // 将两个字段交给页面处理
  });

  return (
    <form
      method="post"
      onSubmit={(event) => {
        event.preventDefault(); // 阻止浏览器提交表单并刷新页面
        if (!pending) void form.handleSubmit(); // 点击按钮和按回车走同一条路径
      }}
    >
      <fieldset disabled={pending} className="grid gap-4 text-left">
        <form.Field name="username">
          {(field) => (
            <label className="grid gap-1">
              用户名
              <input
                className="border-input bg-background rounded-md border px-3 py-2"
                name={field.name}
                autoComplete="username"
                required
                value={field.state.value} // 读取当前字段值
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)} // 写回表单
              />
            </label>
          )}
        </form.Field>

        <form.Field name="password">
          {(field) => (
            <label className="grid gap-1">
              密码
              <input
                className="border-input bg-background rounded-md border px-3 py-2"
                type="password"
                name={field.name}
                autoComplete="current-password"
                required
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </label>
          )}
        </form.Field>

        <ButtonAsync
          type="submit" // 共享按钮默认是 button，这里要显式提交
          status={pending ? "pending" : "idle"}
          pendingText="登录中..."
        >
          登录
        </ButtonAsync>
      </fieldset>
    </form>
  );
}
