import { useQuery } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { getBid, getConfig, payBid } from "@/lib/staywize/api.functions";
import { useAuth } from "@/lib/staywize/auth";
import { Breakdown, CANCEL, Countdown, errMsg, N, Notice, Tile } from "@/lib/staywize/ui";

export const Route = createFileRoute("/pay/$id")({
  head: () => ({
    meta: [
      { title: "Pay to confirm · StayWize" },
      { name: "description", content: "Confirm your stay with card or bank transfer." },
      { property: "og:title", content: "Pay to confirm · StayWize" },
      { property: "og:description", content: "Confirm your stay with card or bank transfer." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PayPage,
});

const METHODS = [
  { v: "card", t: "Nigerian card", d: "No extra fee" },
  { v: "bank", t: "Bank transfer", d: "No extra fee" },
  { v: "intl", t: "International card", d: "" },
] as const;

function PayPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const { ready, signedIn } = useAuth();
  const q = useQuery({ queryKey: ["bid", +id], queryFn: () => getBid({ data: { id: +id } }), enabled: signedIn });
  const cfg = useQuery({ queryKey: ["config"], queryFn: () => getConfig() });
  const [method, setMethod] = useState<"card" | "bank" | "intl">("card");
  const [failDemo, setFailDemo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { if (ready && !signedIn) nav({ to: "/login", search: { next: `/pay/${id}` } }); }, [ready, signedIn, id, nav]);
  const v = q.data;
  useEffect(() => { if (v && v.status !== "accepted" && !busy) nav({ to: "/b/$id", params: { id } }); }, [v, busy, id, nav]);
  if (!v || v.status !== "accepted") return <p className="text-muted-foreground">Loading…</p>;

  async function pay() {
    setBusy(true);
    setErr("");
    const r = await payBid({ data: { id: +id, method, fail: failDemo } });
    if (!r.ok) { setBusy(false); setErr(errMsg(r)); q.refetch(); return; }
    if ("authorization_url" in r) { window.location.href = r.authorization_url; return; }
    nav({ to: "/done/$ref", params: { ref: r.booking } });
  }

  return (
    <>
      {err && <Notice tone="error">{err}</Notice>}
      <Tile><b>Price held for</b><Countdown end={v.expires} /></Tile>
      <h1 className="text-2xl font-bold">Pay to confirm</h1>
      <Tile><span><b>{v.title}</b><br /><span className="text-xs text-muted-foreground">{v.check_in} to {v.check_out} · {v.nights} nights · {v.guests} guests</span></span></Tile>
      <Breakdown v={v} />
      <p className="text-xs text-muted-foreground"><b>Cancellation:</b> {CANCEL[v.cancel]}</p>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-xs text-muted-foreground">Pay with</legend>
        {METHODS.map((m) => (
          <label key={m.v} className="flex min-h-11 items-start gap-2.5 rounded-lg border-[1.5px] p-3 has-[:checked]:border-primary">
            <input type="radio" name="m" value={m.v} checked={method === m.v} onChange={() => setMethod(m.v)} className="mt-1 accent-primary" />
            <span><b>{m.t}</b><br /><span className="text-xs text-muted-foreground">{m.v === "intl" ? `Service fee +${N(v.intl_fee)}` : m.d}</span></span>
          </label>
        ))}
      </fieldset>
      <p className="text-xs text-muted-foreground">Your payment is protected until you confirm arrival. The exact address and host phone appear after you pay.</p>
      {cfg.data?.simulated && (
        <label className="text-xs text-muted-foreground"><input type="checkbox" checked={failDemo} onChange={(e) => setFailDemo(e.target.checked)} /> Demo: make this payment fail</label>
      )}
      <Button size="block" disabled={busy} onClick={pay}>{busy ? "Processing…" : `Pay ${N(v.total + (method === "intl" ? v.intl_fee : 0))}`}</Button>
    </>
  );
}
