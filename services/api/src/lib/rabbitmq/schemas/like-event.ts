import { z } from "zod";

import { likeRoutingKey } from "../routes/like";

export const likeEventSchema = z.object({
  eventId: z.string().min(1),
  type: z.literal(likeRoutingKey),
  occurredAt: z.iso.datetime(),
  data: z.object({
    actorId: z.string().min(1),
    receiverId: z.string().min(1),
    postId: z.string().min(1),
  }),
});

export type LikeEvent = z.infer<typeof likeEventSchema>;
