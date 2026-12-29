type InteractionData = {
  actorId: string;
  receiverId: string;
  postId: string;
};

// 只描述生成通知需要的业务数据，不依赖 RabbitMQ 的消息对象
export type InteractionEvent = {
  eventId: string;
  occurredAt: string;
} & (
  | { type: "post.liked"; data: InteractionData }
  | { type: "post.commented"; data: InteractionData & { commentId: string } }
);

export function buildNotification(event: InteractionEvent) {
  return {
    eventId: event.eventId, // 保留原事件 ID，重投时才能去重
    eventType: event.type,
    actorId: event.data.actorId,
    receiverId: event.data.receiverId,
    postId: event.data.postId,
    commentId: event.type === "post.commented" ? event.data.commentId : null, // 点赞没有评论 ID
    occurredAt: new Date(event.occurredAt), // 保留互动发生时间
  };
}

export type Notification = ReturnType<typeof buildNotification>;
