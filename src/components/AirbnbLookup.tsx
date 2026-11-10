import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Link2, LoaderCircle, RotateCcw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { lookupAirbnb } from "@/lib/staywize/api.functions";
import { useAuth } from "@/lib/staywize/auth";
import { fieldCls, N, Notice } from "@/lib/staywize/ui";
import type { TripSearch } from "@/lib/staywize/search";
import { parseAirbnbLink } from "@/lib/staywize/airbnb";
import { waitForApartment } from "@/lib/staywize/import-poll";

export function AirbnbLookup({ search }: { search: TripSearch }) {
  const { signedIn, ready } = useAuth();
  const lookup = useServerFn(lookupAirbnb);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [retryable, setRetryable] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof lookupAirbnb>> | null>(null);
  async function submit(event?: React.FormEvent) {
    event?.preventDefault(); setError(""); setResult(null); setRetryable(false);
    if (!parseAirbnbLink(url)) { setError("This is not a full Airbnb apartment link. Open the apartment in Airbnb and copy its full https://www.airbnb.com/rooms/ address; short sharing links are not supported."); return; }
    setBusy(true);
    try { const value = await waitForApartment(() => lookup({ data: { url } })); if (!value.ok) { setError("pending" in value && value.pending ? "Apartment details are still being fetched. Try again to check the same import’s progress." : value.error); setRetryable(!("retryable" in value) || value.retryable !== false); } else setResult(value); }
    catch { setError("We couldn’t fetch this apartment. Your link is kept below—try again, or check that the apartment page is still public on Airbnb."); setRetryable(true); }
    finally { setBusy(false); }
  }
  return <section className="flex flex-col gap-4 border-y py-6" aria-labelledby="airbnb-heading">
    <div className="flex items-center gap-2"><Link2 className="size-5 text-primary" /><h2 id="airbnb-heading" className="text-2xl font-bold">Have an Airbnb link?</h2></div>
    <form onSubmit={submit} className="flex flex-col gap-3 sm:flex-row">
      <div className="min-w-0 flex-1"><label htmlFor="airbnb-url" className="sr-only">Airbnb listing link</label><input id="airbnb-url" type="text" inputMode="url" required maxLength={2000} aria-invalid={!!error} aria-describedby={error ? "airbnb-error" : undefined} placeholder="https://www.airbnb.com/rooms/…" className={fieldCls} value={url} disabled={busy} onChange={(e) => { setUrl(e.target.value); setResult(null); setError(""); setRetryable(false); }} /></div>
      {signedIn ? <Button disabled={busy || !url.trim()} className="h-12">{busy ? <><LoaderCircle className="animate-spin motion-reduce:animate-none" />Fetching details…</> : <>Fetch apartment <ArrowUpRight /></>}</Button> : <Link to="/login" search={{ next: "/#airbnb-heading" }} className={buttonVariants({ variant: "outline", className: "h-12" })}>{ready ? "Sign in to fetch" : "Checking sign-in…"}</Link>}
    </form>
    {error && <div id="airbnb-error"><Notice tone="error">{error}</Notice><div className="mt-2 flex flex-wrap gap-2">{retryable && <Button type="button" variant="outline" disabled={busy} onClick={() => submit()}><RotateCcw />Try again</Button>}<Button type="button" variant="ghost" disabled={busy} onClick={() => document.getElementById("airbnb-url")?.focus()}>Edit link</Button></div></div>}
    {result?.ok && <article className="flex flex-col gap-3 border-l-2 border-primary pl-4">
      <p className="text-xs font-semibold uppercase text-muted-foreground">{result.listing ? "Participating StayWize apartment" : "Airbnb apartment details"}</p>
      <h3 className="text-xl font-bold">{result.details.title}</h3>
      <p className="text-sm text-muted-foreground">{[result.details.location, result.details.guests != null ? `${result.details.guests} guests` : "", result.details.bedrooms != null ? `${result.details.bedrooms} bedrooms` : ""].filter(Boolean).join(" · ")}</p>
      <p className="whitespace-pre-line text-sm">{result.details.description}</p>
      {result.details.amenities.length > 0 && <p className="text-sm text-muted-foreground">{result.details.amenities.join(" · ")}</p>}
      {result.listing ? <><b>{N(result.listing.list_price)} / night on StayWize</b><Notice tone="note">Dates, price and availability need confirmation from the participating host before payment.</Notice><Link to="/bid/$id" params={{ id: String(result.listing.id) }} search={{ ...search, price: result.listing.list_price / 100 }} className={buttonVariants({ className: "self-start" })}>Confirm with host <ArrowUpRight /></Link></> : <Notice tone="note">This host has not linked this apartment to StayWize. Booking is unavailable here until the host participates; Airbnb prices and availability are not confirmed.</Notice>}
      <a href={result.url} target="_blank" rel="noopener noreferrer" className="self-start text-sm font-semibold text-primary">View on Airbnb ↗</a>
    </article>}
  </section>;
}