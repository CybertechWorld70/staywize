import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { z } from "zod";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { placeBid } from "@/lib/staywize/api.functions";
import { useAuth } from "@/lib/staywize/auth";
import { nightsOf } from "@/lib/staywize/rules";
import { tripSearch, withDefaults } from "@/lib/staywize/search";
import { Breakdown, errMsg, fieldCls, labelCls, MSG, N, Tile } from "@/lib/staywize/ui";
import { listingQuery } from "./l.$id";

export const Route = createFileRoute("/bid/$id")({
  validateSearch: tripSearch.extend({ parent: z.number().int().optional().catch(undefined), price: z.number().int().optional().catch(undefined) }),
  loader: ({ context, params }) => context.queryClient.ensureQueryData(listingQuery(+params.id)),
  head: () => ({
    meta: [
      { title: "Name your price · StayWize" },
      { name: "description", content: "Tell the host what you’d like to pay per night and get an answer in seconds." },
      { property: "og:title", content: "Name your price · StayWize" },
      { property: "og:description", content: "Tell the host what you’d like to pay per night and get an answer in seconds." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: BidPage,
});

const fmtInput = (n: number) => (n ? "₦" + n.toLocaleString("en-NG") : "");

function BidPage() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  const s = withDefaults(search);
  const nav = useNavigate();
  const sendBid = useServerFn(placeBid);
  const { signedIn } = useAuth();
  const { data: l } = useSuspenseQuery(listingQuery(+id));
  const [ci, setCi] = useState(s.ci);
  const [co, setCo] = useState(s.co);
  const [guests, setGuests] = useState(s.g);
  const [price, setPrice] = useState(search.price ?? 0);
  const [busy, setBusy] = useState(false);
  const [serverErr, setServerErr] = useState("");
  if (!l) return null;

  const n = nightsOf(ci, co);
  let msg = "";
  if (n < 1) msg = MSG.invalid_dates;
  else if (price && price * n < 100_000) msg = MSG.below_minimum_booking_value;
  else if (price * 100 > l.list_price) msg = `That is above the list price of ${N(l.list_price)}. You can book at the list price instead.`;
  const ok = price > 0 && n >= 1 && price * n >= 100_000;

  async function send() {
    if (!signedIn) {
      nav({ to: "/login", search: { next: `/bid/${id}`, ci, co, g: s.g, price } });
      return;
    }
    setBusy(true);
    setServerErr("");
    let r;
    try { r = await sendBid({ data: { listing_id: +id, check_in: ci, check_out: co, guests, price, parent: search.parent } }); }
    catch { setBusy(false); setServerErr("Your request could not be sent. Please try again."); return; }
    if (!r.ok) { setBusy(false); setServerErr(errMsg(r)); return; }
    nav({ to: "/b/$id", params: { id: String(r.bid.id) } });
  }

  return (
    <>
      <Link to="/l/$id" params={{ id }} search={{ ci, co, g: s.g }} className="self-start text-sm font-semibold text-primary">← Back</Link>
      <h1 className="text-2xl font-bold">{search.parent ? "Raise your price" : l.airbnb_room_id ? "Confirm your stay with the host" : "Name your price"}</h1>
      <Tile><span><b>{l.title}</b><br /><span className="text-xs text-muted-foreground">List price {N(l.list_price)} / night</span></span></Tile>
      <div className="grid grid-cols-2 gap-2">
        <div className="min-w-0"><label className={labelCls} htmlFor="ci">Check-in</label>
          <input id="ci" type="date" className={fieldCls} value={ci} onChange={(e) => setCi(e.target.value)} /></div>
        <div className="min-w-0"><label className={labelCls} htmlFor="co">Check-out</label>
          <input id="co" type="date" className={fieldCls} value={co} onChange={(e) => setCo(e.target.value)} /></div>
      </div>
      {l.airbnb_room_id && <p className="text-sm text-muted-foreground">The host must confirm these dates, your price and availability before you can pay.</p>}
      {l.airbnb_room_id && <><label className={labelCls} htmlFor="guest-count">Guests</label><input id="guest-count" type="number" min={1} max={l.capacity} className={fieldCls} value={guests} onChange={(e) => setGuests(Number(e.target.value))} /></>}
      <label className={labelCls} htmlFor="pr">Your price per night</label>
      <input id="pr" className={`${fieldCls} h-[52px] text-[22px] font-bold`} inputMode="numeric" autoComplete="off" placeholder="₦"
        value={fmtInput(price)} onChange={(e) => setPrice(Number(e.target.value.replace(/\D/g, "").slice(0, 7)) || 0)} />
      <div className="flex flex-wrap gap-2">
        {[10, 15, 20].map((p) => (
          <button key={p} type="button" className="min-h-11 rounded-full border-[1.5px] border-input bg-background px-3.5 text-[13px] font-semibold"
            onClick={() => setPrice(Math.round(((l.list_price / 100) * (1 - p / 100)) / 100) * 100)}>{p}% off</button>
        ))}
      </div>
      {price > 0 && n > 0 && <Breakdown v={{ nights: n, nightly: price * 100, cleaning: l.cleaning, total: (price * n) * 100 + l.cleaning }} />}
      {(msg || serverErr) && <p role="alert" className="rounded-lg bg-destructive-soft px-3 py-2.5 text-sm text-destructive">{serverErr || msg}</p>}
      <p className="text-xs text-muted-foreground">Hosts see your first name, verification level and review score. Your phone number and surname stay hidden until you book. You pay nothing until you accept an answer.</p>
      <Button size="block" disabled={!ok || busy} onClick={send}>{l.airbnb_room_id ? "Request host confirmation" : "Send my price"}</Button>
    </>
  );
}
