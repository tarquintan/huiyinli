import { publishConfirmed } from "../connection";
import { likeRoutingKey } from "../routes/like";
import { likeEventSchema, type LikeEvent } from "../schemas/like-event";

export async function publishLike(data: LikeEvent["data"]) {
  const event = likeEventSchema.parse({
    eventId: crypto.randomUUID(), // 每次执行模拟一次新的点赞
    type: likeRoutingKey,
    occurredAt: new Date().toISOString(),
    data,
  });

  return publishConfirmed(event);
}
