import { useHealth } from "@/hooks/use-health";

export function ServerTime() {
  const { data } = useHealth(); // 与 HealthPage 使用相同的 QueryClient 和查询键
  if (!data) return null;
  return <p>服务器时间：{new Date(data.timestamp).toLocaleString()}</p>;
}
