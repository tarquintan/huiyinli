import { consumeInteractions } from "../lib/rabbitmq/consumers/interaction";

try {
  const stop = await consumeInteractions(); // 保留原脚本入口，同时消费点赞和评论
  console.log("等待点赞和评论消息，按 Ctrl+C 停止");
  process.once("SIGINT", stop);
} catch {
  console.error("消费启动失败，请检查 infra/.env、RabbitMQ 服务及路由配置");
  process.exitCode = 1;
}
