import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { answerBid, hostBids } from "@/lib/staywize/api.functions";
import { useAuth } from "@/lib/staywize/auth";
import { Card, Countdown, errMsg, N, Row, Tile } from "@/lib/staywize/ui";
import { HostAirbnbLinks } from "@/components/HostAirbnbLinks";

export const Route = createFileRoute("/host")({
  head: () => ({
    meta: [
      { title: "Host inbox · StayWize" },
      { name: "description", content: "Answer guest bids: accept, counter or decline." },
      { property: "og:title", content: "Host inbox · StayWize" },
      { property: "og:description", content: "Answer guest bids: accept, counter or decline." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HostPage,
});

function HostPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const { ready, user } = useAuth();
  const q = useQuery({ queryKey: ["host-bids"], queryFn: () => hostBids(), enabled: !!user?.is_host });
  useEffect(() => { if (ready && !user?.is_host) nav({ to: "/" }); }, [ready, user, nav]);

  async function act(id: number, action: "accept" | "counter" | "decline") {
    let price: number | undefined;
    if (action === "counter") {
      const p = window.prompt("Counter price per night, in naira");
      if (!p) return;
      price = Number(p.replace(/\D/g, ""));
    }
    const r = await answerBid({ data: { id, action, price } });
    if (!r.ok) toast.error(errMsg(r));
    qc.invalidateQueries({ queryKey: ["host-bids"] });
  }

  const bids = q.data?.ok ? q.data.bids : null;
  return (
    <>
      <h1 className="text-2xl font-bold">Bids that need your answer</h1>
      {!bids ? <p className="text-muted-foreground">Loading…</p> : bids.length ? bids.map((b) => (
        <Card key={b.id}>
          <Tile><b>Answer within</b><Countdown end={b.expires} /></Tile>
          <b>{b.title}</b>
          {b.requires_host_confirmation && <p className="text-sm font-semibold text-primary">Airbnb stay confirmation: verify dates, availability and price</p>}
          <span className="text-xs text-muted-foreground">{b.check_in} to {b.check_out} · {b.nights} nights · {b.guests} guests · {b.guest_first}</span>
          <Row a="Guest bid" b={<b className="text-xl">{N(b.bid)}</b>} />
          <Row a="Your list price" b={N(b.list_price)} />
          <Row a="Your lowest price" b={N(b.floor)} />
          <Row a="You receive after 8% fee" b={<b>{N(b.payout)}</b>} />
          <Button size="block" onClick={() => act(b.id, "accept")}>{b.requires_host_confirmation ? "Confirm availability and" : "Accept"} {N(b.bid)}</Button>
          <Button variant="outline" size="block" onClick={() => act(b.id, "counter")}>Counter</Button>
          <Button variant="outline" size="block" onClick={() => act(b.id, "decline")}>Decline</Button>
        </Card>
      )) : (
        <Card><b>No bids to answer</b><span className="text-xs text-muted-foreground">When a guest’s price needs your decision, it will appear here.</span></Card>
      )}
      <p className="text-xs text-muted-foreground">Demo host login: 08000000001</p>
      <HostAirbnbLinks enabled={!!user?.is_host} />
    </>
  );
}
