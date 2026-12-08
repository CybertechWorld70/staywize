import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BedDouble, LoaderCircle, MapPin, Save, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ListingPhoto } from "@/lib/staywize/photos";
import { errMsg, N, Pill } from "@/lib/staywize/ui";
import { updateHostListing, type HostListing } from "@/lib/staywize/api.functions";

export function HostListingManager({ listings }: { listings: HostListing[] }) {
  return (
    <section className="flex flex-col gap-4 border-t pt-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold">Manage apartments</h2>
          <p className="text-sm text-muted-foreground">Update your listing details and offer settings.</p>
        </div>
        <span className="text-sm text-muted-foreground">{listings.length} {listings.length === 1 ? "apartment" : "apartments"}</span>
      </div>
      {listings.length ? (
        <div className="grid gap-4 xl:grid-cols-2">
          {listings.map((listing) => <ListingEditor key={listing.id} listing={listing} />)}
        </div>
      ) : (
        <p className="rounded-lg border bg-card p-4 text-sm text-muted-foreground">No apartments are linked to this host account.</p>
      )}
    </section>
  );
}

function ListingEditor({ listing }: { listing: HostListing }) {
  const queryClient = useQueryClient();
  const saveListing = useServerFn(updateHostListing);
  const [title, setTitle] = useState(listing.title);
  const [blurb, setBlurb] = useState(listing.blurb);
  const [price, setPrice] = useState(String(Math.floor(listing.list_price / 100)));
  const [paused, setPaused] = useState(listing.paused);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; text: string } | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const priceNaira = Number(price);
    if (!Number.isSafeInteger(priceNaira) || priceNaira <= 0) {
      setFeedback({ tone: "error", text: "Enter a whole-naira nightly price." });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      const result = await saveListing({ data: { id: listing.id, title, blurb, price_naira: priceNaira, paused } });
      if (!result.ok) {
        setFeedback({ tone: "error", text: errMsg(result) });
        return;
      }
      setFeedback({ tone: "success", text: "Apartment updated." });
      await queryClient.invalidateQueries({ queryKey: ["host-listings"] });
      await queryClient.invalidateQueries({ queryKey: ["listings"] });
    } catch {
      setFeedback({ tone: "error", text: "Apartment details could not be saved. Check the fields and try again." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="overflow-hidden rounded-lg border bg-card">
      <div className="grid gap-4 p-4 sm:grid-cols-[150px_minmax(0,1fr)]">
        <ListingPhoto id={listing.id} title={listing.title} className="aspect-[4/3] w-full rounded-md" />
        <div className="flex min-w-0 flex-col gap-2">
          <h3 className="break-words text-lg font-bold">{listing.title}</h3>
          <p className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="size-4 shrink-0" />{listing.area}, {listing.city}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1"><BedDouble className="size-4" />{listing.bedrooms} bedrooms</span>
            <span className="inline-flex items-center gap-1"><Users className="size-4" />Sleeps {listing.capacity}</span>
          </div>
          <div className="pt-1">
            <Pill kind={paused ? "wn" : "ok"} icon={paused ? "Ⅱ" : "✓"}>{paused ? "Offers paused" : "Accepting offers"}</Pill>
          </div>
        </div>
      </div>
      <form className="grid gap-4 border-t p-4" onSubmit={submit}>
        <label className="grid gap-1.5 text-sm font-medium" htmlFor={`listing-title-${listing.id}`}>
          Listing name
          <Input id={`listing-title-${listing.id}`} value={title} maxLength={120} required disabled={saving} onChange={(event) => setTitle(event.target.value)} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium" htmlFor={`listing-price-${listing.id}`}>
          Nightly list price (₦)
          <Input id={`listing-price-${listing.id}`} type="number" inputMode="numeric" min={20_000} max={100_000_000} step={1} value={price} required disabled={saving} onChange={(event) => setPrice(event.target.value)} />
          <span className="text-xs font-normal text-muted-foreground">Your minimum accepted price is {N(listing.floor)} per night.</span>
        </label>
        <label className="grid gap-1.5 text-sm font-medium" htmlFor={`listing-description-${listing.id}`}>
          Description
          <textarea id={`listing-description-${listing.id}`} className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" maxLength={5000} value={blurb} disabled={saving} onChange={(event) => setBlurb(event.target.value)} />
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="size-4 accent-primary" checked={paused} disabled={saving} onChange={(event) => setPaused(event.target.checked)} />
          Pause new offers
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving}>
            {saving ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Save />}
            Save apartment
          </Button>
          {feedback && <span role={feedback.tone === "error" ? "alert" : "status"} className={feedback.tone === "error" ? "text-sm text-destructive" : "text-sm text-success"}>{feedback.text}</span>}
        </div>
      </form>
    </article>
  );
}