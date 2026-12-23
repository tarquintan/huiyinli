import { RedisClient } from "bun"; // Bun 内置的 Redis 客户端

let sharedRedis: RedisClient | undefined; // 同一个 API 进程内复用

function getRedis(): RedisClient | undefined {
  if (sharedRedis) return sharedRedis; // 已有客户端，直接复用

  // 04-12 连接复用：上一课每次检查都新建连接，本课按需创建，地址对应 Docker 发布到 Mac 的端口
  const password = process.env.REDIS_PASSWORD; // 由开发脚本加载 infra/.env
  const port = process.env.REDIS_PORT || "6379"; // 和 Compose 的本机端口保持一致

  if (!password || !/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    console.error("请检查 infra/.env 中的 REDIS_PASSWORD 和 REDIS_PORT");
    return undefined; // 缺少密码时不尝试匿名连接
  }

  const url = new URL(`redis://127.0.0.1:${port}`);
  url.username = "default"; // 对应 Redis ACL 中的用户
  url.password = password; // 交给 URL 处理，不打印包含密码的地址

  const redis = new RedisClient(url.toString(), {
    connectionTimeout: 2000, // 建立连接的超时时间，单位为毫秒
    idleTimeout: 2000, // 连接后长时间收不到数据就断开
    autoReconnect: false, // 本次检查失败后不在后台反复重连
  });

  redis.onconnect = () => {
    console.info("Redis 连接已建立"); // 练习时观察实际建连次数
  };

  redis.onclose = () => {
    if (sharedRedis === redis) sharedRedis = undefined; // 旧连接关闭时不能清掉新客户端
  };

  sharedRedis = redis; // 在第一个 await 之前保存，并发请求也能复用
  return redis;
}

export async function checkRedis(): Promise<boolean> {
  const reply = await runRedis((redis) => redis.ping(), true); // 本次健康检查最多额外尝试一次
  return reply === "PONG"; // 收到预期回复才算健康
}

// 只有能安全重放的单条命令才显式开启重试
export async function runRedis<T>(
  command: (redis: RedisClient) => Promise<T>,
  canRetry = false,
): Promise<T | undefined> {
  const redis = getRedis();
  if (!redis) return undefined; // 当前 Redis 配置不可用，健康接口返回 503

  const wasConnected = redis.connected; // 记录执行前的状态，实际是否可用仍由命令结果判断

  try {
    return await command(redis); // 第一条命令自动建立连接，await 让 catch 捕获异步错误
  } catch (error) {
    if (sharedRedis === redis) {
      sharedRedis = undefined; // 先移除失败的客户端，下次请求会重新创建
      redis.close(); // 只释放失败的连接，正常返回时保留连接
    }

    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";

    if (canRetry && wasConnected && code === "ERR_REDIS_CONNECTION_CLOSED") {
      return runRedis(command, false); // 旧连接断开，只给本次命令一次重试机会
    }

    console.error("Redis 命令失败", code); // 只在后端记录错误码
    return undefined; // 命令出错，区别于 GET 未命中返回的 null
  }
}
