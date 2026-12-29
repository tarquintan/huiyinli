import type { SaveNotification } from "../../../modules/notifications";
import type { CommentEvent } from "../schemas/comment-event";

export function handleComment(event: CommentEvent, saveNotification: SaveNotification) {
  console.log("收到评论", event.eventId, event.data);
  return saveNotification(event); // 将写库的 Promise 交给消费者等待
}
