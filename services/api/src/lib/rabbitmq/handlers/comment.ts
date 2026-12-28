import type { CommentEvent } from "../schemas/comment-event";

export function handleComment(event: CommentEvent) {
  console.log("收到评论", event.eventId, event.data);
}
