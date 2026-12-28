import { connect, type Channel } from "amqplib";

import { bindCommentRoute } from "./routes/comment";
import { bindLikeRoute } from "./routes/like";
import type { CommentEvent } from "./schemas/comment-event";
import type { LikeEvent } from "./schemas/like-event";

const exchangeName = "huiyinli.events";
export const queueName = "notification.interaction"; // 两种互动共用一个队列

export async function connectRabbitMQ() {
  const username = process.env.RABBITMQ_DEFAULT_USER;
  const password = process.env.RABBITMQ_DEFAULT_PASS;

  if (!username || !password) {
    throw new Error("缺少 RabbitMQ 登录信息，请检查 infra/.env");
  }

  const connection = await connect({
    hostname: "127.0.0.1",
    port: 5672, // AMQP 消息端口，管理页使用 15672
    username,
    password, // 分开传入账号和密码，避免拼接连接地址
    vhost: "/", // 与管理页里的虚拟主机一致
  });

  connection.on("error", () => {
    console.error("RabbitMQ 连接异常，请检查容器状态");
    process.exitCode = 1;
  });

  return connection;
}

export async function prepareInteractionRoutes(channel: Channel) {
  channel.on("error", () => {
    console.error("RabbitMQ 通道异常，请核对交换机与队列参数");
    process.exitCode = 1;
  });

  await channel.assertExchange(exchangeName, "topic", { durable: true });
  await channel.assertQueue(queueName, {
    durable: true,
    arguments: { "x-queue-type": "classic" }, // 和上一课手动创建的类型一致
  });
  // 两次绑定都返回 Promise，收到确认后再继续发布或订阅
  await bindLikeRoute(channel, queueName, exchangeName);
  await bindCommentRoute(channel, queueName, exchangeName);
}

// 两种生产者共用一次性确认通道，每次调用只发布一个事件
export async function publishConfirmed(event: LikeEvent | CommentEvent) {
  const connection = await connectRabbitMQ();

  try {
    const channel = await connection.createConfirmChannel(); // 等待 RabbitMQ 确认发布
    await prepareInteractionRoutes(channel);

    // 默认消息没有被退回，如果返回是被退回则使用该变量进行后续的设置
    let returned = false;
    channel.on("return", () => {
      returned = true; // 本脚本只发一条消息，记录它是否被退回
    });

    channel.publish(exchangeName, event.type, Buffer.from(JSON.stringify(event)), {
      contentType: "application/json",
      persistent: true, // 消息持久化
      mandatory: true, // 没有匹配的队列时，请 RabbitMQ 退回消息
      messageId: event.eventId,
    });

    // 让 rabbitMQ 确认已经接收到发布的消息，rabbitMQ 返回确认之后，程序继续运行
    await channel.waitForConfirms();
    if (returned) throw new Error("消息未路由，请检查绑定和路由键");

    return event.eventId;
  } finally {
    await connection.close(); // 一次性脚本结束时关闭连接及其通道
  }
}
