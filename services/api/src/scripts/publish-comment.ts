import { db } from "@huiyinli/db";

import { publishComment } from "../lib/rabbitmq/producers/comment";
import { getDemoUserIds } from "./helpers/get-demo-user-ids";

try {
  const { actorId, receiverId } = await getDemoUserIds(); // 先查库，再发布
  const eventId = await publishComment({
    actorId,
    receiverId,
    postId: "post_100",
    commentId: "comment_001",
  });
  console.log("发布已确认", eventId);
} catch {
  console.error("发布失败，请检查练习用户、数据库和 RabbitMQ 配置");
  process.exitCode = 1;
} finally {
  await db?.$client.end(); // 只关闭本次脚本的数据库连接池
}
