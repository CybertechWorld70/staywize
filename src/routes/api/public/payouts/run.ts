import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { runPayouts } from "@/lib/staywize/api.functions";

// Daily job: sends due host payouts through Paystack Transfers. Only the scheduler's secret may call it.
export const Route = createFileRoute("/api/public/payouts/run")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        return Response.json(await runPayouts());
      },
    },
  },
});
