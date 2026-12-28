import { publishConfirmed } from "../connection";
import { commentRoutingKey } from "../routes/comment";
import { commentEventSchema, type CommentEvent } from "../schemas/comment-event";

export async function publishComment(data: CommentEvent["data"]) {
  const event = commentEventSchema.parse({
    eventId: crypto.randomUUID(), // 每次执行模拟一次新的评论
    type: commentRoutingKey,
    occurredAt: new Date().toISOString(),
    data,
  });

  return publishConfirmed(event);
}
