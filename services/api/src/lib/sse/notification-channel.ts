import { z } from "zod";

import { runRedis } from "../redis";
import { sendToUser } from "./connections";

const channel = "huiyinli.notifications"; // 消费者和 API 约定使用同一个 Redis 频道

const notificationSchema = z.strictObject({
  receiverId: z.uuid(), // 仅用于在 API 进程内查找接收者
  notificationId: z.uuid(), // PostgreSQL 新增通知的 ID
  type: z.enum(["post.liked", "post.commented"]),
});

export async function publishNotification(notification: z.infer<typeof notificationSchema>) {
  const count = await runRedis((redis) => redis.publish(channel, JSON.stringify(notification)));
  if (count === undefined) {
    console.warn("通知已入库，实时提醒发布失败");
  } else {
    console.log("收到提醒的 Redis 订阅连接数", count); // 0 也表示发布命令成功
  }
}

export async function subscribeNotifications() {
  const subscriber = await runRedis((redis) => redis.duplicate()); // 订阅独占连接，原连接继续查会话
  if (!subscriber) {
    console.warn("通知订阅不可用，请检查 Redis 后重启 API");
    return;
  }

  try {
    await subscriber.subscribe(channel, (message) => {
      try {
        const { receiverId, notificationId, type } = notificationSchema.parse(JSON.parse(message));
        sendToUser(receiverId, { event: type, data: JSON.stringify({ notificationId }) });
      } catch {
        console.warn("已忽略无效的通知提醒"); // 不打印原始消息
      }
    });

    subscriber.onclose = () => {
      console.warn("通知订阅已断开，请检查 Redis 后重启 API");
    };
    console.log("已订阅通知频道", channel);
  } catch {
    subscriber.close();
    console.warn("订阅失败，请检查 Redis 服务和频道权限后重启 API");
  }
}
