# 06-08 回音里｜TanStack Form 登录表单与 useMutation

[项目目录](README.md) · [上一课，统一请求](06-07-Query与统一请求.md) · [Redis 会话](04-14-Redis会话.md) · [V1 进度](08-V1开发与验收.md#当前进度)

**2026-12-31 · 已完成。** [登录页](../../apps/shell/src/components/auth/login/login-page.tsx) 已接入真实登录请求。当前控件见[第 5 节共享表单](#5-练习登录表单改用共享-ui)，登录请求与成功跳转见[第二批](#2-第二批接入真实登录请求)。复验可以直接前往[项目验收](#4-项目验收)。

## 1. 第一批，先在浏览器提交表单

```text
回音里社区/
├── apps/
│   └── shell/
│       ├── package.json                # 修改，Bun 写入表单依赖
│       └── src/
│           └── components/
│               └── auth/
│                   └── login/
│                       ├── login-form.tsx  # 新增，管理输入与提交
│                       └── login-page.tsx  # 修改，显示本地提交结果
└── bun.lock                            # 修改，Bun 自动更新锁文件
```

### 1.1 安装表单依赖

项目已安装 `@tanstack/react-form` 1.33.6，无需重复安装。首次接入时，在 [apps/shell](../../apps/shell/) 使用 [TanStack Form 安装指南](https://tanstack.com/form/latest/docs/installation) 里的 React 适配包，选择 Bun。

```bash
bun add @tanstack/react-form
```

只需要增加这一个包。[Shell 的 package.json](../../apps/shell/package.json) 和[根目录 bun.lock](../../bun.lock) 由 Bun 更新。项目已有 [QueryClientProvider](../../apps/shell/src/components/providers/app-providers.tsx)、[登录路由](../../apps/shell/src/routes/_auth/login/index.tsx)、[账号布局](../../apps/shell/src/components/auth/shell/auth-layout.tsx)和共享的 [ButtonAsync](../../packages/ui/src/components/button-async.tsx)。

早期练习先用原生 `input` 和 `required` 练习字段绑定和浏览器非空检查。共享输入组件与校验规则可以分别接入，换用 shadcn/ui 无需先引入 Zod。登录时仍按原样提交密码。

#### 登录页能直接导入哪些共享组件

2026-12-31 复查。[LoginForm](../../apps/shell/src/components/auth/login/login-form.tsx) 的提交按钮已经通过 [ButtonAsync](../../packages/ui/src/components/button-async.tsx) 复用 [shadcn Button](../../packages/ui/src/components/button.tsx)。用户名和密码均使用共享的 `FieldLabel` 和 `Input`。

[UI 包的导出规则](../../packages/ui/package.json) 将 `@huiyinli/ui/components/input` 指向 `src/components/input.tsx`。只有对应源码在[共享组件目录](../../packages/ui/src/components/)中存在时，Shell 才能直接导入。[Shell 配置](../../apps/shell/components.json)与 [UI 配置](../../packages/ui/components.json) 的 `aliases.ui` 均已指向共享组件目录。参见 [shadcn 工作区指南](https://ui.shadcn.com/docs/monorepo)。

**2026-12-31 · 共享组件与登录页接入已完成。** 已从 Shell 实际导入 [Input](../../packages/ui/src/components/input.tsx)、[Field 系列](../../packages/ui/src/components/field.tsx)、[Label](../../packages/ui/src/components/label.tsx) 和 [Separator](../../packages/ui/src/components/separator.tsx)，无需再次添加。UI 包类型检查、Shell 生产构建和 lint 通过。四个生成文件已通过格式检查，见 [ISSUE-002](10-开发问题记录.md#issue-002格式检查报告差异)。

[LoginForm](../../apps/shell/src/components/auth/login/login-form.tsx) 保留原生 `form` 和 TanStack Form 的 `form.Field`。用 `FieldSet` 传递 `disabled={pending}`，每个字段使用 `Field`、`FieldLabel` 和 `Input`。`field.tsx` 已引用 `Label` 和 `Separator`，登录表单无需单独导入这两项。参见 [shadcn 的 TanStack Form 示例](https://ui.shadcn.com/docs/forms/tanstack-form)。

标签的 `htmlFor` 和输入框的 `id` 都取 `field.name`，点击标签即可聚焦。输入框保留 `required` 和 `autoComplete`，页面的 `useMutation` 和登录接口保持原样。

### 1.2 新增 LoginForm

**历史练习。** 下面保留初学字段绑定时的原生控件写法。当前项目使用[第 5.1 节](#51-替换登录表单)的共享控件。

[login-form.tsx](../../apps/shell/src/components/auth/login/login-form.tsx) 管理两个字段。表单把值交给父组件的 `onLogin`，所以可以先在本地练习，再接入登录接口。

```tsx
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
```

按一下回车时依次发生三件事。

1. 浏览器先检查 required，空字段会阻止提交。通过后，原生 form 的 `onSubmit` 阻止默认页面跳转。
2. `form.handleSubmit()` 让 TanStack Form 收集当前字段值并执行 `useForm` 中的 `onSubmit`。
3. `onLogin(value)` 把对象交给页面。按钮只指定 `type="submit"`。共享按钮默认是 button，漏写 submit 会让点击失效。同时给按钮绑定第二个提交事件会带来重复请求。

字段通过 `value` 和 `field.handleChange` 读写值，`field.handleBlur` 记录离开输入框的动作。具体写法可对照 [TanStack Form React 示例](https://tanstack.com/form/latest/docs/framework/react/examples/simple)。

### 1.3 暂时只显示提交提示

**历史练习。** 下方是只显示本地提示的版本。当前 [login-page.tsx](../../apps/shell/src/components/auth/login/login-page.tsx) 使用第 2.3 节的实现，复验时保留当前代码。

```tsx
import { Link } from "@tanstack/react-router";
import { useState } from "react";

import { LoginForm } from "@/components/auth/login/login-form";

export function LoginPage() {
  const [submitted, setSubmitted] = useState(false);

  return (
    <section className="grid w-72 max-w-full gap-4">
      <h1>登录回音里</h1>
      <LoginForm pending={false} onLogin={() => setSubmitted(true)} />
      {submitted && <p role="status">表单已提交，尚未请求登录接口。</p>}
      <Link to="/register">创建账号</Link>
    </section>
  );
}
```

历史练习版中，空字段会阻止提交。填写后按回车，页面只显示「表单已提交，尚未请求登录接口。」，没有登录 POST。当前版本会发起请求。调试时避免把包含密码的 value 打印到控制台。

## 2. 第二批，接入真实登录请求

```text
apps/shell/src/
├── components/
│   └── auth/
│       ├── login/
│       │   └── login-page.tsx          # 修改，用 useMutation 提交并跳转
│       └── shell/
│           └── auth-layout.tsx         # 修改，限制窄屏下的最大宽度
├── lib/
│   └── api-client.ts                   # 修改，保留后端可公开的错误提示
└── request/
    └── auth/
        └── records.ts                  # 新增，发送登录请求并检查响应
```

前一课的 `useQuery` 让健康页订阅一份数据。这次的登录会创建或替换会话，只在用户主动提交时调用。表单组件保持不动，只换掉父组件交给它的回调。

### 2.1 让页面读到后端提示

[lib/api-client.ts](../../apps/shell/src/lib/api-client.ts) 扩展了 HTTP 失败分支。[Hono 的 fail](../../services/api/src/lib/response.ts) 为登录失败提供了可向用户展示的 message。先尝试读取 JSON 中的提示，网关返回 HTML 或空响应时回退到状态码。保留原有成功解析、取消与健康检查行为。

```ts
export async function requestJson<T>(
  path: string, // 例如 /api/health
  options?: RequestInit, // 透传 fetch 的选项，包括 signal
): Promise<T> {
  const response = await fetch(path, options);

  if (!response.ok) {
    const body: unknown = await response.json().catch((error: unknown) => {
      if (error instanceof SyntaxError) return null; // 兼容空响应和网关的 HTML 错误页
      throw error; // 保留取消请求等异常
    });

    if (
      body &&
      typeof body === "object" &&
      "message" in body &&
      typeof body.message === "string" &&
      body.message.trim()
    ) {
      throw new Error(body.message); // 使用后端允许公开的错误提示
    }

    throw new Error(`请求失败：${response.status}`); // HTTP 状态异常
  }

  return response.json(); // 解析 JSON 响应，保留接口返回的完整结构
}
```

这一步只展示后端提供的提示。等页面需要根据 `code` 做不同操作时，再扩展错误类型。

### 2.2 创建登录请求

[request/auth/records.ts](../../apps/shell/src/request/auth/records.ts) 发送登录请求，并检查成功响应里的用户 ID。

```ts
import { requestJson } from "@/lib/api-client";

type LoginInput = {
  username: string;
  password: string;
};

export async function login(input: LoginInput) {
  const result = await requestJson<{ success: true; data: { id: string } }>("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input), // 只提交用户名和密码，密码保留原始空格
  });

  if (result?.success !== true || typeof result.data?.id !== "string" || !result.data.id) {
    throw new Error("登录响应异常");
  }

  return result.data; // 会话 Cookie 由浏览器管理
}
```

[登录接口](../../services/api/src/routes/auth.ts) 要求 POST 和 JSON，仅接受 username、password。用户名去掉首尾空白后为 3～32 个英文字母、数字或下划线，登录时后端会转小写。密码按输入原样提交。登录成功响应是 `{ success: true, data: { id } }`，与健康接口的顶层字段不同。

沿用 [Vite 的 /api 代理](../../apps/shell/vite.config.ts) 和 [HttpOnly 会话 Cookie](../../services/api/src/lib/session.ts)。不要向 Jotai、localStorage 或 URL 写入密码或会话标识。服务器在同一客户端再次登录成功时会撤销前一个会话，可用独立的浏览器窗口进行练习。

### 2.3 让 useMutation 处理提交

[login-page.tsx](../../apps/shell/src/components/auth/login/login-page.tsx) 复用表单，保留创建账号的链接，通过 mutation 处理等待状态、登录失败和跳转。

```tsx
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
```

| 代码                        | 观察点                                                                                   |
| --------------------------- | ---------------------------------------------------------------------------------------- |
| `mutationFn: login`         | 传函数，打开页面时不会自动登录                                                           |
| `onLogin={mutation.mutate}` | 表单提交时把两个字段交给 login。传递的是字段对象，避免把浏览器事件传给接口               |
| `mutation.isPending`        | 请求期间禁用输入和按钮，显示「登录中...」。本例用 mutate 发起操作，等待状态由 Query 维护 |
| `mutation.isError`          | 失败后停在登录页，显示错误，允许手动更正重试                                             |
| `retry: false`              | 输错一次只请求一次                                                                       |
| `gcTime: 0`                 | 本次登录操作不再被观察后尽快回收。请求期间和当前操作仍被观察时，提交参数仍可能留在内存中 |
| `onSuccess`                 | 成功后通过 Router 跳回首页，并替换当前登录页的历史记录                                   |

参考 [TanStack Query Mutations](https://tanstack.com/query/latest/docs/framework/react/guides/mutations)、[useMutation 参数](https://tanstack.com/query/latest/docs/framework/react/reference/useMutation) 和 [TanStack Router 编程式导航](https://tanstack.com/router/latest/docs/framework/react/guide/navigation#usenavigate)。

### 2.4 兼容窄屏

[auth-layout.tsx](../../apps/shell/src/components/auth/shell/auth-layout.tsx) 为账号布局增加 `max-w-full`，限制表单与左右内边距的总宽度。根节点有边框，320 像素视口可用宽度只有 318 像素。排查过程见 [ISSUE-048](10-开发问题记录.md#issue-048登录页在窄屏出现横向滚动)。

```tsx
import { Link, Outlet } from "@tanstack/react-router";

export function AuthLayout() {
  return (
    <main className="auth-layout max-w-full">
      <Link to="/">← 返回首页</Link>
      <Outlet /> {/* 登录、注册共用此布局 */}
    </main>
  );
}
```

## 3. 登录与会话验证时序

![表单、Mutation、Hono、数据库与 Redis 的交互](图解/06-08-登录表单与会话验收.png)

[时序图源码](图解/源码/06-08-登录表单与会话验收.mmd)

## 4. 项目验收

复验当前项目时，确认 PostgreSQL、Redis 已运行，然后在 [services/api](../../services/api/) 与 [apps/shell](../../apps/shell/) 分别运行现有的 `bun run dev`。登录和查询当前用户无需 RabbitMQ 消费者。

- [x] 进入 [登录页](http://localhost:5173/login)，不自动提交。空字段提交被浏览器拦住。点击「创建账号」仍能进入注册页。
- [x] 使用已注册的练习账号和错误密码测试，预期单次 POST 返回 401，页面显示「用户名或密码错误」，不自动重试。
- [x] 在慢请求期间，输入框和按钮禁用。按回车不追加请求。
- [x] 用该账号的正确密码重试，预期返回 200，跳转到首页。首页目前仍可能显示「登录」，因为页头尚未查询当前用户。
- [x] 在同一个浏览器会话下打开 [当前用户接口](http://localhost:5173/api/users/me)，确认返回 200，并核对 `data.id` 与登录成功响应中的 ID 相同。若 Vite 使用其他端口，请替换为当前地址栏的端口。不要混用 localhost、127.0.0.1 和 Apifox 的独立会话。

| 现象              | 排查方向                                                                       |
| ----------------- | ------------------------------------------------------------------------------ |
| 没有请求          | 确认两个 input 已填写、ButtonAsync 指定了 submit，且表单使用了 mutation.mutate |
| 400               | 检查用户名格式和提交字段，登录无需昵称                                         |
| 401               | 登录时检查账号密码。查当前用户时检查是否同一会话                               |
| 503               | 根据接口提示检查 PostgreSQL 或 Redis                                           |
| 网关返回 502 HTML | 检查 Hono 是否启动及 Vite 代理配置，页面仍应展示 HTTP 状态                     |

**项目验收 · 2026-12-31。** 使用工作区的 Shell 和 Hono 源码，登录测试连接独立的 PostgreSQL 17 与 Redis 8，测试账号与数据随容器清理。TanStack Form 1.33.6 与 Query 5.108.9 配合使用。没有登录或退出项目原有的账号。

- Chrome 通过 Vite 代理验证开发模式和生产构建。页面打开和空字段提交均未发起登录请求。错误密码只请求一次，等待期间重复按回车没有追加请求。正确重试返回 200，跳到首页。登录前当前用户接口为 401，登录后以及刷新后均返回 200，用户 ID 一致。
- 格式错误的用户名返回 400，错误密码返回 401。模拟 503 业务错误、502 HTML 和缺少 ID 的 200 响应，均留在登录页并提示原因。健康检查刷新失败与恢复正常。42 次内存模拟调用覆盖公共请求、登录和健康检查。
- 在 280、320、360、375 和 1280 像素视口下复验通过。当前首页仍显示静态登录入口，注册页仍为占位页。

## 5. 练习，登录表单改用共享 UI

**2026-12-31 · 已完成。** 以下代码与项目中的登录表单一致。第 1.2 节保留最初的表单写法，登录逻辑沿用第 2.3 节。

### 5.1 替换登录表单

[login-form.tsx](../../apps/shell/src/components/auth/login/login-form.tsx) 使用共享 UI。`form.Field` 管理字段状态，内层 `Field` 负责布局。原生 `form` 继续处理提交事件。对照 [shadcn 的 TanStack Form 示例](https://ui.shadcn.com/docs/forms/tanstack-form)。

```tsx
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
```

### 5.2 复验共享控件

在根目录运行 `bun run fmt:check` 和 `bun run lint`，再到 [apps/shell](../../apps/shell/) 运行 `bun run build`。按[第 4 节](#4-项目验收)启动服务，复验真实登录。

- [x] 首页分别选浅色和深色，进入登录页并刷新。两个输入框都能看到 `data-slot="input"`，窄屏无横向滚动。
- [x] 分别点击用户名和密码标签，光标进入对应输入框。留空任意字段时不发登录请求。
- [x] 回车提交时观察网络面板，等待期间整组禁用，重复按回车只产生一次 POST。
- [x] 错误密码返回 401 后可以重试。正确登录返回首页后，在同一站点访问 `/api/users/me` 核对用户 ID。

**项目复验 · 2026-12-31。** Shell 生产构建使用项目中的共享控件。Chrome 通过 Vite 代理对接项目 Hono 代码，使用独立的 PostgreSQL 17 和 Redis 8。验证错误密码返回 401、再次提交成功跳转、刷新后查询当前用户与登录响应的 ID 一致。浅色和深色下的键盘聚焦、标签联动和窄屏显示均通过。

[FieldLabel](../../packages/ui/src/components/field.tsx) 的三处焦点样式已采用 `has-focus-visible`。这组样式适用于标签直接包住 `Field` 的场景。登录表单里标签和输入框并列，输入框显示自己的焦点环。两种结构都经过键盘测试，详见 [ISSUE-050](10-开发问题记录.md#issue-050fieldlabel-焦点类名提示)。

下一步进入 [06-09 登录状态与路由保护](06-09-登录状态与路由保护.md)，将当前用户查询接入 React，处理刷新后恢复会话、更新导航和保护需要登录的路由。
