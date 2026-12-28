import { db } from "@huiyinli/db";

import { publishLike } from "../lib/rabbitmq/producers/like";
import { getDemoUserIds } from "./helpers/get-demo-user-ids";

try {
  const { actorId, receiverId } = await getDemoUserIds(); // 先查库，再发布
  const eventId = await publishLike({
    actorId,
    receiverId,
    postId: "post_100",
  });
  console.log("发布已确认", eventId);
} catch {
  console.error("发布失败，请检查练习用户、数据库和 RabbitMQ 配置");
  process.exitCode = 1;
} finally {
  await db?.$client.end(); // 只关闭本次脚本的数据库连接池
}
