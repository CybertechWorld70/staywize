import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link2, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hostListings, linkHostAirbnb } from "@/lib/staywize/api.functions";
import { fieldCls } from "@/lib/staywize/ui";

export function HostAirbnbLinks({ enabled }: { enabled: boolean }) {
  const query = useQuery({ queryKey: ["host-listings"], queryFn: () => hostListings(), enabled });
  if (!enabled) return null;
  return <section className="flex flex-col gap-4 border-t pt-6"><h2 className="flex items-center gap-2 text-xl font-bold"><Link2 className="size-5" />Your Airbnb links</h2>{query.isError ? <p role="alert">Your apartments could not be loaded.</p> : query.data?.map((listing) => <HostLink key={`${listing.id}-${listing.airbnb_room_id}`} listing={listing} />)}</section>;
}
function HostLink({ listing }: { listing: { id: number; title: string; airbnb_room_id: string | null } }) {
  const [url, setUrl] = useState(listing.airbnb_room_id ? `https://www.airbnb.com/rooms/${listing.airbnb_room_id}` : "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const save = useServerFn(linkHostAirbnb);
  const qc = useQueryClient();
  return <form className="flex flex-col gap-2" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setMessage("");
    try { const result = await save({ data: { id: listing.id, url } }); setMessage(result.ok ? "Link saved." : result.error); if (result.ok) await qc.invalidateQueries({ queryKey: ["host-listings"] }); }
    catch { setMessage("The link could not be saved."); } finally { setBusy(false); }
  }}><label htmlFor={`host-airbnb-${listing.id}`} className="font-semibold">{listing.title}</label><div className="flex flex-col gap-2 sm:flex-row"><input id={`host-airbnb-${listing.id}`} className={fieldCls} type="url" maxLength={2000} placeholder="Your apartment’s full Airbnb link" value={url} onChange={(event) => setUrl(event.target.value)} /><Button disabled={busy} className="h-12"><Save />Save link</Button></div><p className="text-xs text-muted-foreground">By saving, you confirm this is the same apartment you host on StayWize. Leave empty to remove the link.</p>{message && <p role="status" className="text-sm">{message}</p>}</form>;
}