import type { Channel } from "amqplib";

export const likeRoutingKey = "post.liked";

export function bindLikeRoute(channel: Channel, queueName: string, exchangeName: string) {
  return channel.bindQueue(queueName, exchangeName, likeRoutingKey); // 队列、交换机、绑定键
}
