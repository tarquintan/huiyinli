import { publishLike } from "../lib/rabbitmq/producers/like";
import { runDatabaseScript } from "../runtime";
import { getDemoUserIds } from "./helpers/get-demo-user-ids";

try {
  await runDatabaseScript(async (db) => {
    const { actorId, receiverId } = await getDemoUserIds(db); // 先查库，再发布
    const eventId = await publishLike({
      actorId,
      receiverId,
      postId: "post_100",
    });
    console.log("发布已确认", eventId);
  }); // 只关闭本次脚本的数据库连接池
} catch {
  console.error("发布失败，请检查练习用户、数据库和 RabbitMQ 配置");
  process.exitCode = 1;
}
