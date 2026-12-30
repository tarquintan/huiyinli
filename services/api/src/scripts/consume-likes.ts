import { closeDatabase } from "@huiyinli/db";

import { consumeInteractions } from "../lib/rabbitmq/consumers/interaction";
import { publishNotification } from "../lib/sse/notification-channel";
import { createConsumerRuntime } from "../runtime";

try {
  const { notifications } = await createConsumerRuntime();
  const { stop, closed } = await consumeInteractions(async (event) => {
    const notificationId = await notifications.saveNotification(event); // 写库异常交给原消费者处理
    if (notificationId) {
      await publishNotification({
        receiverId: event.data.receiverId,
        notificationId,
        type: event.type,
      });
    }
    return notificationId; // 重投命中唯一约束时返回 null，原消费者照常 ACK
  }); // 保留原脚本入口，同时消费点赞和评论
  console.log("等待点赞和评论消息，按 Ctrl+C 停止");
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  await closed; // 订阅成功后保持运行，等待连接关闭和在途写入结束
  process.off("SIGINT", stop);
  process.off("SIGTERM", stop);
} catch {
  console.error("消费启动失败，请检查 infra/.env、数据库、RabbitMQ 服务及路由配置");
  process.exitCode = 1;
} finally {
  // 该消费者独立运行，连接结束时再关闭本进程的数据库连接池
  await closeDatabase().catch(() => {
    process.exitCode = 1;
  });
}
