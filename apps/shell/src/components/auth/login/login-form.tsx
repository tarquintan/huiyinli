import { ButtonAsync } from "@huiyinli/ui/components/button-async";
import { Field, FieldLabel, FieldSet } from "@huiyinli/ui/components/field";
import { Input } from "@huiyinli/ui/components/input";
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
      {/* 请求期间禁用整组控件，FieldSet 自带纵向布局和间距 */}
      <FieldSet disabled={pending} className="text-left">
        <form.Field name="username">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>用户名</FieldLabel>
              <Input
                id={field.name} // 与标签的 htmlFor 对应，点击标签即可聚焦
                name={field.name}
                autoComplete="username"
                required
                value={field.state.value} // 读取当前字段值
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)} // 写回表单
              />
            </Field>
          )}
        </form.Field>

        <form.Field name="password">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>密码</FieldLabel>
              <Input
                id={field.name}
                type="password"
                name={field.name}
                autoComplete="current-password"
                required
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
              />
            </Field>
          )}
        </form.Field>

        <ButtonAsync
          type="submit" // 共享按钮默认是 button，这里要显式提交
          status={pending ? "pending" : "idle"}
          pendingText="登录中..."
        >
          登录
        </ButtonAsync>
      </FieldSet>
    </form>
  );
}
