import { createFileRoute } from "@tanstack/react-router";

import { CommunityLayout } from "@/components/core/shell/community-layout";

export const Route = createFileRoute("/_community")({
  component: CommunityLayout,
});
