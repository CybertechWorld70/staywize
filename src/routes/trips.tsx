import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { confirmArrival, listBookings } from "@/lib/staywize/api.functions";
import { useAuth } from "@/lib/staywize/auth";
import { Card, errMsg, N, Pill, Row } from "@/lib/staywize/ui";

export const Route = createFileRoute("/trips")({
  head: () => ({
    meta: [
      { title: "My trips · StayWize" },
      { name: "description", content: "Your StayWize bookings and arrivals." },
      { property: "og:title", content: "My trips · StayWize" },
      { property: "og:description", content: "Your StayWize bookings and arrivals." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: TripsPage,
});

function TripsPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { ready, signedIn } = useAuth();
  const q = useQuery({ queryKey: ["bookings"], queryFn: () => listBookings(), enabled: signedIn });
  useEffect(() => { if (ready && !signedIn) nav({ to: "/login", search: { next: "/trips" } }); }, [ready, signedIn, nav]);

  async function arrived(id: number) {
    const r = await confirmArrival({ data: { id } });
    if (!r.ok) { toast.error(errMsg(r)); return; }
    toast.success(`Arrival confirmed. Host payout is scheduled for ${r.payout_on}.`);
    qc.invalidateQueries({ queryKey: ["bookings"] });
  }

  const rows = q.data;
  return (
    <>
      <h1 className="text-2xl font-bold">My trips</h1>
      {!rows ? <p className="text-muted-foreground">Loading…</p> : rows.length ? rows.map((k) => (
        <Card key={k.id}>
          <b>{k.title}</b>
          <span className="text-xs text-muted-foreground">{k.area} · {k.check_in} to {k.check_out} · {k.ref}</span>
          <Row a={k.role === "host" ? "You receive" : "Paid"} b={N(k.role === "host" ? k.total - k.fee : k.total + k.intl_fee)} />
          <p><Pill kind={k.status === "confirmed" ? "ok" : "ng"} icon="✓">{k.status === "checked_in" ? "Arrived" : "Confirmed"}</Pill></p>
          {k.role === "guest" && k.status === "confirmed" && <Button variant="outline" size="block" onClick={() => arrived(k.id)}>I’ve arrived</Button>}
        </Card>
      )) : (
        <>
          <Card><b>No trips yet</b><span className="text-xs text-muted-foreground">Find a stay and name your price.</span></Card>
          <Link to="/" className={buttonVariants({ size: "block" })}>Find a stay</Link>
        </>
      )}
    </>
  );
}
