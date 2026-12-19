import { createFileRoute } from "@tanstack/react-router";

import { SettingsOverview } from "@/components/settings/overview/settings-overview";

export const Route = createFileRoute("/_community/settings/")({
  component: SettingsOverview,
});
