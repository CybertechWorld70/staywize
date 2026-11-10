import { queryOptions, useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import { getListing } from "@/lib/staywize/api.functions";
import { tripSearch, withDefaults } from "@/lib/staywize/search";
import { CANCEL, N, Notice, Pill } from "@/lib/staywize/ui";
import { ListingPhoto } from "@/lib/staywize/photos";

export const listingQuery = (id: number, ci?: string, co?: string) =>
  queryOptions({ queryKey: ["listing", id, ci, co], queryFn: () => getListing({ data: { id, check_in: ci, check_out: co } }) });

export const Route = createFileRoute("/l/$id")({
  validateSearch: tripSearch,
  loaderDeps: ({ search }) => withDefaults(search),
  loader: async ({ context, params, deps }) => {
    const l = await context.queryClient.ensureQueryData(listingQuery(+params.id, deps.ci, deps.co));
    if (!l) throw notFound();
    return { title: l.title, area: l.area, city: l.city };
  },
  head: ({ loaderData }) => ({
    meta: loaderData ? [
      { title: `${loaderData.title} · StayWize` },
      { name: "description", content: `Name your price for ${loaderData.title} in ${loaderData.area}, ${loaderData.city}.` },
      { property: "og:title", content: `${loaderData.title} · StayWize` },
      { property: "og:description", content: `Name your price for ${loaderData.title} in ${loaderData.area}, ${loaderData.city}.` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ] : [],
  }),
  component: ListingPage,
});

function ListingPage() {
  const { id } = Route.useParams();
  const s = withDefaults(Route.useSearch());
  const { data: l } = useSuspenseQuery(listingQuery(+id, s.ci, s.co));
  if (!l) return null;
  return (
    <>
      <Link to="/" search={{ ci: s.ci, co: s.co, g: s.g }} className="self-start text-sm font-semibold text-primary">← Back</Link>
      <ListingPhoto id={l.id} title={l.title} className="aspect-video w-full rounded-lg" />
      <h1 className="text-2xl font-bold">{l.title}</h1>
      <p className="text-xs text-muted-foreground">{l.area}, {l.city} · {l.bedrooms} bed · sleeps {l.capacity}</p>
      <p className="flex gap-2"><Pill kind="ok" icon="✓">Verified host</Pill>{l.accepts_bids && <Pill kind="in" icon="◎">Accepts bids</Pill>}</p>
      <p>{l.blurb}</p>
      <div className="flex items-center justify-between">
        <span className="tabular text-xl font-bold">{N(l.list_price)} <span className="text-xs font-normal text-muted-foreground">/ night</span></span>
        <span className="text-xs text-muted-foreground">{s.ci} to {s.co}</span>
      </div>
      <p className="text-xs text-muted-foreground"><b>Cancellation:</b> {CANCEL[l.cancel]}</p>
      {l.available ? (l.accepts_bids && (
        <Link to="/bid/$id" params={{ id }} search={{ ci: s.ci, co: s.co, g: s.g }} className={buttonVariants({ size: "block" })}>{l.airbnb_room_id ? "Confirm dates and price with host" : "Name your price"}</Link>
      )) : <Notice tone="error">Not available for those dates.</Notice>}
    </>
  );
}
