import { useMutation } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";

import { LoginForm } from "@/components/auth/login/login-form";
import { login } from "@/request/auth/records";

export function LoginPage() {
  const navigate = useNavigate();
  const mutation = useMutation({
    mutationFn: login, // 用户提交时才调用
    retry: false, // 登录失败后由用户手动重试
    gcTime: 0, // 登录请求不再被使用后尽快回收
    onSuccess: () => navigate({ to: "/", replace: true }), // 成功后返回首页
  });

  return (
    <section className="grid w-72 max-w-full gap-4">
      <h1>登录回音里</h1>
      <LoginForm pending={mutation.isPending} onLogin={mutation.mutate} />
      {mutation.isError && (
        <p role="alert" className="text-destructive">
          {mutation.error.message}
        </p>
      )}
      <Link to="/register">创建账号</Link>
    </section>
  );
}
