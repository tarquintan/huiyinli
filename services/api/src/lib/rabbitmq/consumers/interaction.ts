import { z } from "zod";

import { connectRabbitMQ, prepareInteractionRoutes, queueName } from "../connection";
import { handleComment } from "../handlers/comment";
import { handleLike } from "../handlers/like";
import { likeRoutingKey } from "../routes/like";
import { commentEventSchema } from "../schemas/comment-event";
import { likeEventSchema } from "../schemas/like-event";

const interactionSchema = z.discriminatedUnion(
  "type", // 根据哪个字段进行区分
  [
    likeEventSchema, // 点赞事件校验规则
    commentEventSchema, // 评论事件校验规则
  ],
);

export async function consumeInteractions() {
  const connection = await connectRabbitMQ();

  function stop() {
    void connection.close().catch(() => {
      process.exitCode = 1;
    });
  }

  try {
    const channel = await connection.createChannel();
    await prepareInteractionRoutes(channel); // binding 交换机和队列的相关规则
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
          const event = interactionSchema.parse(JSON.parse(message.content.toString("utf8")));
          if (event.type !== message.fields.routingKey) {
            throw new Error("路由键与事件类型不一致");
          }

          console.log("redelivered =", message.fields.redelivered); // 本次是否为重新投递

          // 同一订阅接收两类事件，等待对应的处理函数成功后再确认
          if (event.type === likeRoutingKey) {
            handleLike(event);
          } else {
            handleComment(event);
          }

          // 仅用于本课练习，跳过 ACK 并保持连接，方便观察 Unacked
          if (process.env.DEMO_PAUSE_BEFORE_ACK === "1") {
            console.log("已处理，尚未 ACK。按 Ctrl+C 关闭连接");
            return;
          }

          channel.ack(message); // 本课处理到打印为止，后续改为通知入库成功后确认
        } catch {
          console.error("处理失败，停止消费并保留未确认消息");
          process.exitCode = 1;
          stop(); // 关闭连接后未确认消息会重新入队，避免立即循环重试
        }
      },
      { noAck: false }, // 手动确认
    );

    return stop;
  } catch (error) {
    stop();
    throw error;
  }
}
