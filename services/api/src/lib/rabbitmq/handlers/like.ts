import type { SaveNotification } from "../../../modules/notifications";
import type { LikeEvent } from "../schemas/like-event";

export function handleLike(event: LikeEvent, saveNotification: SaveNotification) {
  console.log("收到点赞", event.eventId, event.data);
  return saveNotification(event); // 将写库的 Promise 交给消费者等待
}
