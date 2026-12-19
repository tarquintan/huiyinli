import { useEffect, useState } from "react";

interface HealthResponse {
  success: boolean;
  name: string;
  status: string;
  timestamp: number;
}

function App() {
  const [data, setData] = useState<HealthResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    const fetchHealth = async () => {
      try {
        const response = await fetch("/api/health", {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error("请求失败");
        }

        const result: HealthResponse = await response.json();

        if (!result.success || result.status !== "healthy") {
          throw new Error("服务状态异常");
        }

        setData(result);
      } catch {
        if (!controller.signal.aborted) {
          setError("无法连接到后端服务");
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    fetchHealth();

    return () => controller.abort();
  }, []);

  if (loading) return <p>正在连接服务...</p>;

  if (error) return <p>{error}</p>;

  if (!data) return null;

  return (
    <main>
      <h1>{data.name}</h1>
      <p>服务状态：{data.status}</p>
      <p>连接状态：🟢 在线</p>
      <p>服务器时间：{new Date(data.timestamp).toLocaleString()}</p>
    </main>
  );
}

export default App;
