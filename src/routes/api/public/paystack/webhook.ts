import { createFileRoute } from "@tanstack/react-router";
import { finalizePaystack } from "@/lib/staywize/api.functions";
import { validPaystackSignature } from "@/lib/staywize/providers";

// Paystack webhook: only signed requests are processed; the payment is then re-verified with Paystack.
export const Route = createFileRoute("/api/public/paystack/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const secret = process.env["PAYSTACK_SECRET_KEY"];
        const raw = await request.text();
        if (!secret || !(await validPaystackSignature(secret, raw, request.headers.get("x-paystack-signature") ?? "")))
          return Response.json({ error: "bad_signature" }, { status: 401 });
        let e: { event?: string; data?: { reference?: string } } = {};
        try { e = JSON.parse(raw || "{}"); } catch { /* ignore */ }
        if (e.event === "charge.success" && e.data?.reference) await finalizePaystack(e.data.reference);
        return Response.json({ ok: true });
      },
    },
  },
});
