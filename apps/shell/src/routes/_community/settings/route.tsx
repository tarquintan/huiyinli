import { createFileRoute } from "@tanstack/react-router";

import { SettingsLayout } from "@/components/settings/shell/settings-layout";

export const Route = createFileRoute("/_community/settings")({
  component: SettingsLayout,
});
