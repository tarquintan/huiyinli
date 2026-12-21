import { Button } from "@huiyinli/ui/components/button";
import { ButtonAsync } from "@huiyinli/ui/components/button-async";
import { cn } from "@huiyinli/ui/lib/utils";

import { ServerTime } from "@/components/health/status/server-time";
import { useHealth } from "@/hooks/use-health";

export function HealthPage() {
  const {
    data, // 接口返回的数据，自动推导为 HealthResponse | undefined
    error, // 请求失败时的错误对象
    isPending, // 当前还没有成功获取数据，处于等待状态
    isFetching, // 当前是否正在执行请求，包括后台刷新
    refetch, // 手动重新请求
  } = useHealth();

  if (isPending) {
    return <p>正在连接服务...</p>; // 首次加载
  }

  if (error && !data) {
    return (
      <div>
        <p>{error.message}</p>

        <Button variant="outline" onClick={() => refetch()}>
          重新连接
        </Button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <main>
      <h1>{data.name}</h1>

      <p>服务状态：{data.status}</p>

      <p>
        连接状态：
        <span
          className={cn(
            "inline-block rounded-md px-2 py-1 text-sm font-medium",
            // 状态标签的公共样式

            error
              ? "bg-status-error text-status-error-foreground"
              : "bg-status-success text-status-success-foreground",
            // 根据请求结果选择对应的语义化颜色
          )}
        >
          {error ? "刷新失败，当前为上次数据" : "在线"}
        </span>
      </p>

      <ServerTime />

      <ButtonAsync
        className="min-w-28" // 切换文案和图标时保持按钮宽度
        status={isFetching ? "pending" : error ? "error" : "idle"} // TanStack Query 请求状态
        pendingText="刷新中..."
        errorText="重试刷新"
        onClick={() => refetch()} // 手动刷新接口
      >
        刷新数据
      </ButtonAsync>
    </main>
  );
}
