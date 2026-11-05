import { createFileRoute } from "@tanstack/react-router";
import { finalizePaystack } from "@/lib/staywize/api.functions";

// Paystack sends the guest back here after checkout. We confirm with Paystack itself before booking.
export const Route = createFileRoute("/api/public/paystack/return")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const u = new URL(request.url);
        const ref = u.searchParams.get("reference") || u.searchParams.get("trxref") || "";
        const r = ref ? await finalizePaystack(ref) : { booking: null, bid: null };
        const to = r.booking ? `/done/${r.booking}` : r.bid ? `/b/${r.bid}` : "/";
        return new Response(null, { status: 302, headers: { Location: to } });
      },
    },
  },
});
