import { RedisClient } from "bun"; // Bun 内置的 Redis 客户端

export async function checkRedis(): Promise<boolean> {
  // 本课单独检查一次新连接，地址对应 Docker 发布到 Mac 的端口
  const redis = new RedisClient("redis://127.0.0.1:6379", {
    connectionTimeout: 2000, // 建立连接的超时时间，单位为毫秒
    idleTimeout: 2000, // 连接后长时间收不到数据就断开
    autoReconnect: false, // 本次检查失败后不在后台反复重连
  });

  try {
    const reply = await redis.ping(); // 第一条命令自动建立连接
    return reply === "PONG"; // 收到预期回复才算健康
  } catch (error) {
    const code = error instanceof Error && "code" in error ? error.code : "UNKNOWN";
    console.error("Redis 健康检查失败", code); // 只在后端记录错误码
    return false;
  } finally {
    redis.close(); // 释放本次检查专用的连接
  }
}
