import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HostListingManager } from "@/components/HostListingManager";
import { answerBid, hostBids, hostListings, listBookings } from "@/lib/staywize/api.functions";
import { useAuth } from "@/lib/staywize/auth";
import { Card, Countdown, errMsg, N, Pill, Row, Tile } from "@/lib/staywize/ui";
import { HostAirbnbLinks } from "@/components/HostAirbnbLinks";

export const Route = createFileRoute("/host")({
  head: () => ({
    meta: [
      { title: "Host dashboard · StayWize" },
      { name: "description", content: "Manage StayWize apartments, respond to booking requests and review guest stays." },
      { property: "og:title", content: "Host dashboard · StayWize" },
      { property: "og:description", content: "Manage StayWize apartments, respond to booking requests and review guest stays." },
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
  const enabled = !!user?.is_host;
  const listingsQuery = useQuery({ queryKey: ["host-listings"], queryFn: () => hostListings(), enabled });
  const bidsQuery = useQuery({ queryKey: ["host-bids"], queryFn: () => hostBids(), enabled });
  const bookingsQuery = useQuery({ queryKey: ["bookings"], queryFn: () => listBookings(), enabled });
  const answer = useServerFn(answerBid);
  const [counterPrices, setCounterPrices] = useState<Record<number, string>>({});
  const [busyId, setBusyId] = useState<number | null>(null);
  useEffect(() => { if (ready && !user?.is_host) nav({ to: "/" }); }, [ready, user, nav]);

  async function act(id: number, action: "accept" | "counter" | "decline") {
    let counterPrice: number | undefined;
    if (action === "counter") {
      counterPrice = Number(counterPrices[id]);
      if (!Number.isSafeInteger(counterPrice) || counterPrice <= 0) {
        toast.error("Enter a whole-naira counter-offer.");
        return;
      }
    }
    setBusyId(id);
    try {
      const r = action === "counter"
        ? await answer({ data: { id, action, price: counterPrice } })
        : await answer({ data: { id, action } });
      if (!r.ok) { toast.error(errMsg(r)); return; }
      toast.success(action === "accept" ? "Booking request accepted." : action === "counter" ? "Counter-offer sent." : "Booking request declined.");
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["host-bids"] }),
        qc.invalidateQueries({ queryKey: ["bookings"] }),
      ]);
    } catch {
      toast.error("Your reply could not be sent. Please try again.");
    } finally {
      setBusyId(null);
    }
  }

  const listings = listingsQuery.data;
  const bids = bidsQuery.data?.ok ? bidsQuery.data.bids : null;
  const stays = (bookingsQuery.data ?? []).filter((booking) => booking.role === "host" && (booking.status === "confirmed" || booking.status === "checked_in"));
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-primary">StayWize · Host</p>
          <h1 className="text-3xl font-bold">Host dashboard</h1>
          <p className="mt-1 text-sm text-muted-foreground">Apartments, booking requests and guest stays.</p>
        </div>
        <span className="text-sm text-muted-foreground">Welcome, {user?.name}</span>
      </header>

      <section aria-label="Host overview" className="grid grid-cols-3 gap-3 border-y py-4">
        <div><p className="text-xs text-muted-foreground">Apartments</p><p className="mt-1 text-2xl font-bold tabular">{listings === undefined ? "—" : listings.length}</p></div>
        <div><p className="text-xs text-muted-foreground">Need your reply</p><p className="mt-1 text-2xl font-bold tabular">{bids === null ? "—" : bids.length}</p></div>
        <div><p className="text-xs text-muted-foreground">Confirmed stays</p><p className="mt-1 text-2xl font-bold tabular">{bookingsQuery.data === undefined ? "—" : stays.length}</p></div>
      </section>

      {listingsQuery.isError ? <p role="alert" className="text-sm text-destructive">Your apartments could not be loaded.</p> : listings === undefined ? <p className="text-sm text-muted-foreground">Loading apartments…</p> : <HostListingManager listings={listings} />}

      <section className="flex flex-col gap-4 border-t pt-6">
        <div>
          <h2 className="text-xl font-bold">Pending booking requests</h2>
          <p className="text-sm text-muted-foreground">Review each guest’s dates and offer.</p>
        </div>
        {bidsQuery.isError || (bidsQuery.data && !bidsQuery.data.ok) ? (
          <p role="alert" className="text-sm text-destructive">Booking requests could not be loaded.</p>
        ) : bids === null ? (
          <p className="text-sm text-muted-foreground">Loading booking requests…</p>
        ) : bids.length ? (
          <div className="grid gap-3 xl:grid-cols-2">
            {bids.map((b) => (
              <Card key={b.id} className="gap-3 rounded-lg shadow-none">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-primary">{b.guest_first} · {b.guests} guests</p>
                    <h3 className="mt-1 break-words text-lg font-bold">{b.title}</h3>
                    <p className="text-sm text-muted-foreground">{b.check_in} to {b.check_out} · {b.nights} nights</p>
                  </div>
                  <Tile><span className="text-xs">Reply by</span><Countdown end={b.expires} /></Tile>
                </div>
                {b.requires_host_confirmation && <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">Confirm the dates, availability and price before accepting this Airbnb-linked stay.</p>}
                <Row a="Guest offer per night" b={<b className="text-lg">{N(b.bid)}</b>} />
                <Row a="Your list price" b={N(b.list_price)} />
                <Row a="Your minimum accepted price" b={N(b.floor)} />
                <Row a="Your payout if accepted" b={<b>{N(b.payout)}</b>} />
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button size="block" disabled={busyId !== null} onClick={() => act(b.id, "accept")}>
                    {busyId === b.id ? "Sending…" : b.requires_host_confirmation ? `Confirm and accept ${N(b.bid)}` : `Accept ${N(b.bid)}`}
                  </Button>
                  <Button variant="outline" size="block" disabled={busyId !== null} onClick={() => act(b.id, "decline")}>Decline request</Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                  <label className="grid gap-1.5 text-sm font-medium" htmlFor={`counter-${b.id}`}>
                    Counter-offer per night (₦)
                    <Input id={`counter-${b.id}`} type="number" inputMode="numeric" min={1} max={100_000_000} step={1} value={counterPrices[b.id] ?? ""} disabled={busyId !== null} onChange={(event) => setCounterPrices((current) => ({ ...current, [b.id]: event.target.value }))} />
                  </label>
                  <Button variant="secondary" disabled={busyId !== null} onClick={() => act(b.id, "counter")}>Send counter</Button>
                </div>
              </Card>
            ))}
          </div>
        ) : (
          <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">No pending booking requests.</p>
        )}
      </section>

      <section className="flex flex-col gap-4 border-t pt-6">
        <div>
          <h2 className="text-xl font-bold">Confirmed stays</h2>
          <p className="text-sm text-muted-foreground">Recent guest bookings for your apartments.</p>
        </div>
        {bookingsQuery.isError ? <p role="alert" className="text-sm text-destructive">Your bookings could not be loaded.</p> : bookingsQuery.data === undefined ? <p className="text-sm text-muted-foreground">Loading bookings…</p> : stays.length ? (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {stays.slice(0, 6).map((booking) => (
              <Card key={booking.id} className="gap-2 rounded-lg shadow-none">
                <div className="flex items-start justify-between gap-2"><b className="min-w-0 break-words">{booking.title}</b><Pill kind={booking.status === "checked_in" ? "in" : "ok"} icon="✓">{booking.status === "checked_in" ? "Guest arrived" : "Confirmed"}</Pill></div>
                <span className="text-sm text-muted-foreground">{booking.check_in} to {booking.check_out} · {booking.area}</span>
                <span className="text-xs text-muted-foreground">Reservation {booking.ref}</span>
                <Row a="Your payout" b={<b>{N(booking.total - booking.fee)}</b>} />
              </Card>
            ))}
          </div>
        ) : (
          <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">No confirmed stays yet.</p>
        )}
      </section>

      <HostAirbnbLinks enabled={!!user?.is_host} />
    </>
  );
}
