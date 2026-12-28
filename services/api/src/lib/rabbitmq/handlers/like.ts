import { saveNotification } from "../../notifications/save-notification";
import type { LikeEvent } from "../schemas/like-event";

export function handleLike(event: LikeEvent) {
  console.log("收到点赞", event.eventId, event.data);
  return saveNotification(event); // 将写库的 Promise 交给消费者等待
}
