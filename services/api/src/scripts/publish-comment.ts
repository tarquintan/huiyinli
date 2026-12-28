import { publishComment } from "../lib/rabbitmq/producers/comment";

try {
  const eventId = await publishComment({
    actorId: "user_2",
    receiverId: "user_1",
    postId: "post_100",
    commentId: "comment_001",
  });
  console.log("发布已确认", eventId);
} catch {
  console.error("发布失败，请检查 infra/.env、RabbitMQ 服务及路由配置");
  process.exitCode = 1;
}
