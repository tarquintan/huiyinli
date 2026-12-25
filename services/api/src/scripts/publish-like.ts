import { connectRabbitMQ, exchangeName, prepareLikeRoute, routingKey } from "../lib/rabbitmq";

async function publishLike() {
  const connection = await connectRabbitMQ();

  try {
    const channel = await connection.createConfirmChannel(); // 等待 RabbitMQ 确认发布
    await prepareLikeRoute(channel);

    const event = {
      eventId: crypto.randomUUID(), // 每次执行模拟一次新的点赞
      type: routingKey,
      occurredAt: new Date().toISOString(),
      data: { actorId: "user_2", receiverId: "user_1", postId: "post_100" },
    };

    // 默认消息没有被退回，如果返回是被退回则使用该变量进行后续的设置
    let returned = false;
    channel.on("return", () => {
      returned = true; // 本脚本只发一条消息，记录它是否被退回
    });

    channel.publish(exchangeName, routingKey, Buffer.from(JSON.stringify(event)), {
      contentType: "application/json",
      persistent: true, // 消息持久化
      mandatory: true, // 没有匹配的队列时，请 RabbitMQ 退回消息
      messageId: event.eventId,
    });

    await channel.waitForConfirms(); // 发布确认与消费者 ACK 是两件事
    if (returned) {
      console.error("消息未路由，请检查绑定和路由键");
      process.exitCode = 1;
      return;
    }

    console.log("发布已确认", event.eventId);
  } finally {
    await connection.close(); // 一次性脚本结束时关闭连接及其通道
  }
}

await publishLike().catch(() => {
  console.error("发布失败，请检查 infra/.env、RabbitMQ 服务及路由配置");
  process.exitCode = 1;
});
