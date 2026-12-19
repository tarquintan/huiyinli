import { createFileRoute } from "@tanstack/react-router";

import { ProfilePage } from "@/components/settings/profile/profile-page";

export const Route = createFileRoute("/_community/settings/profile/")({
  component: ProfilePage,
});
