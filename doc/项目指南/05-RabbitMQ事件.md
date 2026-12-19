# 05 回音里｜RabbitMQ 消息生产与消费

**练习目标**：小红点赞后，即使小明不在线，通知服务也能把这次互动保存下来。

![从点赞到通知的时序](图解/05.png)

## 路由约定

使用持久化 Topic Exchange `huiyinli.events`，生产者发布持久化消息。一个队列可绑定多个 Routing Key。

| Routing Key    | 队列                     | 消费行为                                 |
| -------------- | ------------------------ | ---------------------------------------- |
| post.liked     | notification.interaction | 给动态作者保存点赞通知                   |
| post.commented | notification.interaction | 给动态作者保存评论通知                   |
| post.created   | notification.feed        | 给其他在线用户提示有新动态，无须逐人入库 |

```json
{
  "eventId": "evt_10086",
  "type": "post.liked",
  "occurredAt": "2026-12-19T06:20:00Z",
  "data": {
    "actorId": "user_2",
    "receiverId": "user_1",
    "postId": "post_100"
  }
}
```

## 分三次练习

1. **生产和消费**。在 Bun 下用 amqplib 先跑一个生产者和消费者。暂停消费者，发布三条事件，观察管理界面 Ready 数量。恢复消费后确认队列排空。
2. **确认与幂等**。关闭自动确认。先校验事件，再用 (receiver_id, event_id) 唯一约束保存通知。提交成功后手动 ACK。重复投递时复用原 eventId，冲突视为已处理，不重复累计未读或弹窗。未成功保存时不确认成功。
3. **竞争消费**。给同一队列接两个消费者，先设置 prefetch 为 1，比较它们各自收到的事件。关闭一个未 ACK 的消费者，观察重投。需要两种业务各收到一份时，给每种业务建独立队列。

## 失败边界

通知保存成功即可 ACK，SSE 发送失败不回滚通知。V1 中遇到持续的数据库错误时暂停消费者并关闭通道，让未确认消息回队，修复后重启，避免立即反复重投。格式错误的事件应单独记录并隔离，在 V2 接入死信队列。

V1 的数据库提交和消息发布之间存在故障窗口。进程若恰好在两步之间退出，点赞已保存但可能没有通知。《09》用 Outbox 处理这类故障。

**验收**：让同一事件投递两次，数据库只增加一条通知。停掉消费进程再点赞，重启后能查到通知。

参考 [RabbitMQ 工作队列](https://www.rabbitmq.com/tutorials/tutorial-two-javascript)
