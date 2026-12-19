import { useHealth } from "./queries/health";

function ServerTime() {
  const { data } = useHealth(); // 与 App 使用相同的 QueryClient 和查询键
  if (!data) return null;
  return <p>服务器时间：{new Date(data.timestamp).toLocaleString()}</p>;
}

function App() {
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

        <button onClick={() => refetch()}>重新连接</button>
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
        {error ? "🔴 刷新失败，当前为上次数据" : "🟢 在线"}
      </p>

      <ServerTime />

      <button
        onClick={() => refetch()} // 手动重新请求
        disabled={isFetching} // 请求期间禁用按钮
      >
        {isFetching ? "刷新中..." : "刷新数据"}
      </button>
    </main>
  );
}

export default App;
