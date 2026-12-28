import type { LikeEvent } from "../schemas/like-event";

export function handleLike(event: LikeEvent) {
  console.log("收到点赞", event.eventId, event.data);
}
