import { z } from "zod";

import { connectRabbitMQ, prepareLikeRoute, queueName, routingKey } from "../lib/rabbitmq";

const likeEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal(routingKey),
  occurredAt: z.iso.datetime(),
  data: z.object({
    actorId: z.string().min(1),
    receiverId: z.string().min(1),
    postId: z.string().min(1),
  }),
});

async function consumeLikes() {
  const connection = await connectRabbitMQ();

  function stop() {
    void connection.close().catch(() => {
      process.exitCode = 1;
    });
  }

  try {
    const channel = await connection.createChannel();
    await prepareLikeRoute(channel); // binding 交换机和队列的相关规则
    await channel.prefetch(1); // 同一时间最多保留一条未确认消息

    await channel.consume(
      queueName,
      (message) => {
        if (!message) {
          console.error("RabbitMQ 已取消订阅");
          stop();
          return;
        }

        try {
          const event = likeEventSchema.parse(JSON.parse(message.content.toString("utf8")));
          console.log("收到点赞", event.eventId, event.data);
          channel.ack(message); // 本课处理到打印为止，后续改为通知入库成功后确认
        } catch {
          console.error("处理失败，停止消费并保留未确认消息");
          process.exitCode = 1;
          stop(); // 关闭连接后未确认消息会重新入队，避免立即循环重试
        }
      },
      { noAck: false }, // 手动确认
    );

    console.log("等待点赞消息，按 Ctrl+C 停止");
    process.once("SIGINT", stop);
  } catch (error) {
    stop();
    throw error;
  }
}

await consumeLikes().catch(() => {
  console.error("消费启动失败，请检查 infra/.env、RabbitMQ 服务及路由配置");
  process.exitCode = 1;
});
