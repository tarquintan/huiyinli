import { connect, type Channel } from "amqplib";

export const exchangeName = "huiyinli.events";
export const queueName = "notification.interaction";
export const routingKey = "post.liked";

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

export async function prepareLikeRoute(channel: Channel) {
  channel.on("error", () => {
    console.error("RabbitMQ 通道异常，请核对交换机与队列参数");
    process.exitCode = 1;
  });

  await channel.assertExchange(exchangeName, "topic", { durable: true });
  await channel.assertQueue(queueName, {
    durable: true,
    arguments: { "x-queue-type": "classic" }, // 和上一课手动创建的类型一致
  });
  await channel.bindQueue(queueName, exchangeName, routingKey); // 队列、交换机、绑定键
}
