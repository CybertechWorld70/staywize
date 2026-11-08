import { queryOptions, useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowUpRight, CalendarDays, Check, MapPin, ShieldCheck, Sparkles, Users } from "lucide-react";
import hero from "@/assets/hero-stay.jpg";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { getConfig, searchListings } from "@/lib/staywize/api.functions";
import { tripSearch, withDefaults } from "@/lib/staywize/search";
import { Card, N, Pill, daysFromNow } from "@/lib/staywize/ui";
import { ListingPhoto } from "@/lib/staywize/photos";
import { AirbnbLookup } from "@/components/AirbnbLookup";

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
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Home,
});

function Home() {
  const q = withDefaults(Route.useSearch());
  const nav = useNavigate({ from: "/" });
  const { data: listings } = useSuspenseQuery(listingsQuery(q));
  const cfg = useQuery({ queryKey: ["config"], queryFn: () => getConfig() });
  const [f, setF] = useState(q);
  const box = "flex min-w-0 flex-col gap-1 px-4 py-2";
  const lab = "flex items-center gap-1.5 text-xs font-semibold";
  const inp = "w-full min-w-0 bg-transparent text-sm text-muted-foreground outline-none";
  return (
    <div className="flex flex-col gap-10">
      <section className="flex flex-col gap-4">
        <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">Less on the stay. More on the journey.</p>
        <h1 className="text-4xl font-extrabold leading-[1.05] sm:text-6xl">Your next stay,<br /><span className="text-primary">on your terms.</span></h1>
        <p className="text-muted-foreground">Find a place you love. Make an offer that feels right.</p>
        <form onSubmit={(e) => { e.preventDefault(); nav({ search: { city: f.city || undefined, ci: f.ci, co: f.co, g: f.g } }); }}
          className="mt-2 grid gap-1 rounded-xl border bg-card p-2 shadow-sm md:grid-cols-[1.6fr_1fr_1fr_0.6fr_auto] md:items-center md:divide-x">
          <div className={box}><label htmlFor="city" className={lab}><MapPin className="size-3.5" />Where to?</label>
            <select id="city" className={inp} value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })}>
              <option value="">All cities</option>
              {["Lagos", "Abuja", "Port Harcourt"].map((c) => <option key={c}>{c}</option>)}
            </select></div>
          <div className={box}><label htmlFor="ci" className={lab}><CalendarDays className="size-3.5" />Check-in</label>
            <input id="ci" type="date" className={inp} value={f.ci} min={daysFromNow(0)} onChange={(e) => setF({ ...f, ci: e.target.value })} /></div>
          <div className={box}><label htmlFor="co" className={lab}><CalendarDays className="size-3.5" />Check-out</label>
            <input id="co" type="date" className={inp} value={f.co} min={daysFromNow(1)} onChange={(e) => setF({ ...f, co: e.target.value })} /></div>
          <div className={box}><label htmlFor="g" className={lab}><Users className="size-3.5" />Guests</label>
            <input id="g" type="number" min={1} max={12} className={inp} value={f.g} onChange={(e) => setF({ ...f, g: Math.max(1, +e.target.value || 1) })} /></div>
          <Button className="h-12 rounded-lg px-5 text-[15px]">Find stays <ArrowUpRight /></Button>
        </form>
        {cfg.data?.demo_codes && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><ShieldCheck className="size-3.5" />Demo mode: sample listings{cfg.data.simulated ? ", simulated payments" : ""} and login codes shown on screen.</p>}
      </section>

      <AirbnbLookup search={{ ci: q.ci, co: q.co, g: q.g }} />

      <section className="grid overflow-hidden rounded-2xl border lg:grid-cols-[1.6fr_1fr]">
        <div className="relative">
          <img src={hero} alt="Sunlit living room with a balcony over the lagoon" width={1536} height={1024} className="h-full max-h-[460px] w-full object-cover" />
          <span className="absolute left-4 top-4 rounded bg-foreground/70 px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-background">Travel inspiration · Lagos</span>
          <span className="absolute bottom-4 left-4 rounded bg-foreground/70 px-2 py-1 text-[10px] text-background">Illustrative image, not a live listing</span>
        </div>
        <div className="flex flex-col justify-center gap-4 bg-primary-soft p-8">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">A little room to ask</p>
          <h2 className="text-3xl font-bold leading-tight">A beautiful stay.<br />A thoughtful offer.</h2>
          <p className="text-sm text-muted-foreground">A balcony for slow mornings. A neighbourhood to get lost in. A budget with room for the rest of your trip.</p>
          <hr />
          <div className="flex items-start justify-between gap-3"><b className="font-display text-lg leading-snug">What would this stay<br />be worth to you?</b><Sparkles className="size-6 text-primary" /></div>
          <a href="#stays" className={buttonVariants({ size: "block" })}>Browse stays <ArrowUpRight /></a>
          <p className="text-center text-xs text-muted-foreground">You send the offer. The host decides.</p>
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div><p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-muted-foreground">From wishlist to what if</p>
            <h2 className="mt-2 text-3xl font-bold">Make your next move.</h2></div>
          <p className="text-sm text-muted-foreground">A more personal way to plan</p>
        </div>
        <div className="grid gap-6 md:grid-cols-3">
          {[[MapPin, "Pick a place", "Choose a stay in Lagos, Abuja or Port Harcourt that fits your dates."],
            [Sparkles, "Name your price", "Tell the host what you’d like to pay per night. Get an answer in seconds."],
            [Check, "Pay and go", "Once a price is agreed, it’s held for 30 minutes while you pay."]].map(([I, t, d], i) => {
            const Icon = I as typeof MapPin;
            return (
              <div key={i} className="flex flex-col gap-2 border-t pt-4">
                <div className="flex justify-between"><Icon className="size-6 text-primary" /><span className="text-xs text-muted-foreground">0{i + 1}</span></div>
                <b className="text-lg">{t as string}</b><p className="text-sm text-muted-foreground">{d as string}</p>
              </div>
            );
          })}
        </div>
      </section>

      <section id="stays" className="flex scroll-mt-24 flex-col gap-5">
        <h2 className="text-3xl font-bold">Stays for your dates</h2>
        {listings.length ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {listings.map((l) => (
              <Link key={l.id} to="/l/$id" params={{ id: String(l.id) }} search={{ ci: q.ci, co: q.co, g: q.g }}
                className="flex flex-col gap-2 rounded-xl border bg-card p-3 transition-colors hover:border-primary">
                <ListingPhoto id={l.id} title={l.title} className="aspect-[4/3] w-full rounded-lg" />
                <b className="mt-1">{l.title}</b>
                <span className="text-xs text-muted-foreground">{l.area}, {l.city} · {l.bedrooms} bed · sleeps {l.capacity}</span>
                <div className="flex items-center justify-between">
                  <span className="tabular text-lg font-bold">{N(l.list_price)} <span className="text-xs font-normal text-muted-foreground">/ night</span></span>
                  {l.accepts_bids && <Pill kind="in" icon="◎">Accepts offers</Pill>}
                </div>
                <span className="text-xs text-muted-foreground">{l.nights} nights from {N(l.total_at_list)} total</span>
              </Link>
            ))}
          </div>
        ) : (
          <Card><b>No stays for those dates</b><span className="text-xs text-muted-foreground">Try other dates or another city.</span></Card>
        )}
      </section>
    </div>
  );
}
