import { z } from "zod";

import { commentRoutingKey } from "../routes/comment";

export const commentEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal(commentRoutingKey),
  occurredAt: z.iso.datetime(),
  data: z.object({
    actorId: z.string().min(1),
    receiverId: z.string().min(1),
    postId: z.string().min(1),
    commentId: z.string().min(1), // 同一条动态可以有多条评论
  }),
});

export type CommentEvent = z.infer<typeof commentEventSchema>;
