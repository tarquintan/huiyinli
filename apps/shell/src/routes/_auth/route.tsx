import { createFileRoute } from "@tanstack/react-router";

import { AuthLayout } from "@/components/auth/shell/auth-layout";

export const Route = createFileRoute("/_auth")({
  component: AuthLayout,
});
