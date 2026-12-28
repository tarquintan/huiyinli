import type { Channel } from "amqplib";

export const commentRoutingKey = "post.commented";

export function bindCommentRoute(channel: Channel, queueName: string, exchangeName: string) {
  return channel.bindQueue(queueName, exchangeName, commentRoutingKey); // 队列、交换机、绑定键
}
