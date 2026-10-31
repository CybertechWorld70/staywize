import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { searchListings } from "@/lib/staywize/api.functions";
import { DEMO_OTP } from "@/lib/staywize/api.functions";
import { tripSearch, withDefaults } from "@/lib/staywize/search";
import { Card, fieldCls, labelCls, N, Notice, Pill, daysFromNow } from "@/lib/staywize/ui";

const listingsQuery = (s: ReturnType<typeof withDefaults>) =>
  queryOptions({
    queryKey: ["listings", s],
    queryFn: () => searchListings({ data: { city: s.city || undefined, check_in: s.ci, check_out: s.co, guests: s.g } }),
  });

export const Route = createFileRoute("/")({
  validateSearch: tripSearch,
  loaderDeps: ({ search }) => withDefaults(search),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(listingsQuery(deps)),
  head: () => ({
    meta: [
      { title: "StayWize: name your price for a stay" },
      { name: "description", content: "Pick a short-let stay, tell the host what you’d like to pay, and get an answer in seconds." },
      { property: "og:title", content: "StayWize: name your price for a stay" },
      { property: "og:description", content: "Pick a short-let stay, tell the host what you’d like to pay, and get an answer in seconds." },
    ],
  }),
  component: Home,
});

function Home() {
  const q = withDefaults(Route.useSearch());
  const nav = useNavigate({ from: "/" });
  const { data: listings } = useSuspenseQuery(listingsQuery(q));
  const [f, setF] = useState(q);
  return (
    <>
      <h1 className="text-2xl font-bold">Name your price for a stay</h1>
      <p className="text-sm text-muted-foreground">Pick a place, tell the host what you’d like to pay, and get an answer in seconds.</p>
      <form className="contents" onSubmit={(e) => { e.preventDefault(); nav({ search: { city: f.city || undefined, ci: f.ci, co: f.co, g: f.g } }); }}>
        <Card>
          <label className={labelCls} htmlFor="city">Where</label>
          <select id="city" className={fieldCls} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}>
            <option value="">All cities</option>
            {["Lagos", "Abuja", "Port Harcourt"].map((c) => <option key={c}>{c}</option>)}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <div className="min-w-0"><label className={labelCls} htmlFor="ci">Check-in</label>
              <input id="ci" type="date" className={fieldCls} value={f.ci} min={daysFromNow(0)} onChange={(e) => setF({ ...f, ci: e.target.value })} /></div>
            <div className="min-w-0"><label className={labelCls} htmlFor="co">Check-out</label>
              <input id="co" type="date" className={fieldCls} value={f.co} min={daysFromNow(1)} onChange={(e) => setF({ ...f, co: e.target.value })} /></div>
          </div>
          <label className={labelCls} htmlFor="g">Guests</label>
          <input id="g" type="number" min={1} max={12} className={fieldCls} value={f.g} onChange={(e) => setF({ ...f, g: Math.max(1, +e.target.value || 1) })} />
          <Button size="block">Search</Button>
        </Card>
      </form>
      {DEMO_OTP && <Notice tone="note">Demo mode: sample listings, simulated payments, and login codes shown on screen.</Notice>}
      {listings.length ? listings.map((l) => (
        <Link key={l.id} to="/l/$id" params={{ id: String(l.id) }} search={{ ci: q.ci, co: q.co, g: q.g }}
          className="flex flex-col gap-2 rounded-xl border bg-card p-4 transition-colors hover:border-primary">
          <div className="photo-tile grid aspect-video place-items-center rounded-lg text-xs text-muted-foreground" role="img" aria-label="Photo placeholder">Photo</div>
          <b>{l.title}</b>
          <span className="text-xs text-muted-foreground">{l.area}, {l.city} · {l.bedrooms} bed · sleeps {l.capacity}</span>
          <div className="flex items-center justify-between">
            <span className="tabular text-xl font-bold">{N(l.list_price)} <span className="text-xs font-normal text-muted-foreground">/ night</span></span>
            {l.accepts_bids && <Pill kind="in" icon="◎">Accepts bids</Pill>}
          </div>
          <span className="text-xs text-muted-foreground">{l.nights} nights from {N(l.total_at_list)} total</span>
        </Link>
      )) : (
        <Card><b>No stays for those dates</b><span className="text-xs text-muted-foreground">Try other dates or another city.</span></Card>
      )}
    </>
  );
}
