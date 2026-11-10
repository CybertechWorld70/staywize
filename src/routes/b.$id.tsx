import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { acceptCounter, getBid } from "@/lib/staywize/api.functions";
import { useAuth } from "@/lib/staywize/auth";
import { Breakdown, Card, Countdown, errMsg, N, Pill, Row, Tile } from "@/lib/staywize/ui";

export const Route = createFileRoute("/b/$id")({
  head: () => ({
    meta: [
      { title: "Your price · StayWize" },
      { name: "description", content: "See the host’s answer to your price." },
      { property: "og:title", content: "Your price · StayWize" },
      { property: "og:description", content: "See the host’s answer to your price." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResultPage,
});

const sec = buttonVariants({ variant: "outline", size: "block" });

function ResultPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const { ready, signedIn } = useAuth();
  const q = useQuery({
    queryKey: ["bid", +id],
    queryFn: () => getBid({ data: { id: +id } }),
    enabled: signedIn,
    refetchInterval: (query) => (query.state.data?.status === "pending_host" ? 6000 : false),
  });
  useEffect(() => { if (ready && !signedIn) nav({ to: "/login", search: { next: `/b/${id}` } }); }, [ready, signedIn, id, nav]);
  useEffect(() => { if (q.data?.status === "booked") nav({ to: "/trips" }); }, [q.data?.status, nav]);

  const v = q.data;
  if (!v) return q.isFetched ? <h1 className="text-2xl font-bold">Bid not found</h1> : <p className="text-muted-foreground">Loading…</p>;

  async function accept() {
    const r = await acceptCounter({ data: { id: +id } });
    if (!r.ok) { toast.error(errMsg(r)); qc.invalidateQueries({ queryKey: ["bid", +id] }); return; }
    await qc.invalidateQueries({ queryKey: ["bid", +id] });
    nav({ to: "/pay/$id", params: { id } });
  }

  if (v.status === "accepted") return (
    <>
      <h1 className="text-2xl font-bold">Your price is accepted</h1>
      <p><Pill kind="ok" icon="✓">Accepted</Pill></p>
      <p>The host will take <b>{N(v.price!)} / night</b>. We’re holding it for you.</p>
      {v.requires_host_confirmation && <p className="text-sm">Host confirmed: {v.check_in} to {v.check_out} · {v.guests} guests · availability and agreed price.</p>}
      <Tile><span>Price held for</span><Countdown end={v.expires} /></Tile>
      <Breakdown v={v} />
      <Link to="/pay/$id" params={{ id }} className={buttonVariants({ size: "block" })}>Continue to payment</Link>
    </>
  );
  if (v.status === "countered") return (
    <>
      <Tile><span className="text-xs text-muted-foreground">Round {v.round} of 2</span><Pill kind="wn" icon="⇄">Host countered</Pill></Tile>
      <h1 className="text-2xl font-bold">{v.round > 1 ? "The host’s final offer" : "The host countered your price"}</h1>
      <p>Your price was a little low for these dates. This is the host’s best offer.</p>
      <Card>
        <Row a="Your price" b={`${N(v.bid)} / night`} />
        <Row a={<b>Host counter</b>} b={<b className="text-xl">{N(v.price!)}</b>} />
        <hr />
        <Row a="Total with cleaning fee" b={<b>{N(v.total)}</b>} />
      </Card>
      <Tile><span>Counter ends in</span><Countdown end={v.expires} /></Tile>
      <Button size="block" onClick={accept}>Accept {N(v.price!)} and continue</Button>
      {v.can_rebid && <Link to="/bid/$id" params={{ id: String(v.listing_id) }} search={{ parent: v.id, ci: v.check_in, co: v.check_out, g: v.guests }} className={sec}>Bid again (1 re-bid left)</Link>}
      <Link to="/" className={sec}>See other stays</Link>
    </>
  );
  if (v.status === "pending_host") return (
    <>
      <h1 className="text-2xl font-bold">Waiting for the host</h1>
      <p><Pill kind="in" icon="…">Waiting for host</Pill></p>
      <p>{v.requires_host_confirmation ? `The participating host is checking availability for ${v.check_in} to ${v.check_out}, for ${v.guests} guests, at` : "The host is reviewing your price of"} <b>{N(v.bid)} / night</b>.</p>
      {v.requires_host_confirmation && <p className="text-sm">No booking or payment is available until the host confirms. Cleaning fee: {N(v.cleaning)}. Total if confirmed: {N(v.total)}.</p>}
      <Tile><span>Bid expires in</span><Countdown end={v.expires} /></Tile>
      <Link to="/" className={sec}>Keep browsing</Link>
    </>
  );
  if (v.status === "declined") return (
    <>
      <h1 className="text-2xl font-bold">Not accepted this time</h1>
      <p><Pill kind="ng" icon="–">Not accepted</Pill></p>
      <p>That price is too far below what this host can take for these dates. Here are ways to still get a good price.</p>
      <Link to="/bid/$id" params={{ id: String(v.listing_id) }} search={{ ci: v.check_in, co: v.check_out, g: v.guests }} className={sec}>Try a different price</Link>
      <Link to="/" className={sec}>See other dates or nearby stays</Link>
    </>
  );
  return (
    <>
      <h1 className="text-2xl font-bold">This offer has expired</h1>
      <p><Pill kind="ng" icon="–">Expired</Pill></p>
      <p>Your price wasn’t accepted in time. You can bid again if the dates are still free.</p>
      <Link to="/bid/$id" params={{ id: String(v.listing_id) }} search={{ ci: v.check_in, co: v.check_out, g: v.guests }} className={buttonVariants({ size: "block" })}>Bid again</Link>
    </>
  );
}
