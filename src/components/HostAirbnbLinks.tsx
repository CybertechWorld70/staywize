import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Link2, Save, Sparkles, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { hostListings, linkHostAirbnb, draftHostDescription, saveHostDescription } from "@/lib/staywize/api.functions";
import { fieldCls } from "@/lib/staywize/ui";
import { waitForApartment } from "@/lib/staywize/import-poll";

export function HostAirbnbLinks({ enabled }: { enabled: boolean }) {
  const query = useQuery({ queryKey: ["host-listings"], queryFn: () => hostListings(), enabled });
  if (!enabled) return null;
  return <section className="flex flex-col gap-4 border-t pt-6"><h2 className="flex items-center gap-2 text-xl font-bold"><Link2 className="size-5" />Your Airbnb links</h2>{query.isError ? <p role="alert">Your apartments could not be loaded.</p> : query.data?.map((listing) => <HostLink key={listing.id} listing={listing} />)}</section>;
}
function HostLink({ listing }: { listing: { id: number; title: string; airbnb_room_id: string | null; blurb: string } }) {
  const [url, setUrl] = useState(listing.airbnb_room_id ? `https://www.airbnb.com/rooms/${listing.airbnb_room_id}` : "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const save = useServerFn(linkHostAirbnb);
  const draft = useServerFn(draftHostDescription);
  const saveDescription = useServerFn(saveHostDescription);
  const [description, setDescription] = useState<string | null>(null);
  const [resumable, setResumable] = useState(false);
  async function generate(resume = false) {
    setBusy(true); setMessage("");
    try {
      const result = await waitForApartment(() => draft({ data: { id: listing.id, url, resume } }));
      if (result.ok) { setDescription(result.description); setResumable(false); }
      else { setMessage(result.error); setResumable("resumable" in result && result.resumable === true); }
    } catch { setMessage("The description could not be drafted. Please try again later."); }
    finally { setBusy(false); }
  }
  const qc = useQueryClient();
  return <form className="flex flex-col gap-2" onSubmit={async (event) => {
    event.preventDefault(); setBusy(true); setMessage("");
    try { const result = await save({ data: { id: listing.id, url } }); setMessage(result.ok ? "Link saved." : result.error); if (result.ok) await qc.invalidateQueries({ queryKey: ["host-listings"] }); }
    catch { setMessage("The link could not be saved."); } finally { setBusy(false); }
  }}><label htmlFor={`host-airbnb-${listing.id}`} className="font-semibold">{listing.title}</label><div className="flex flex-col gap-2 sm:flex-row"><input id={`host-airbnb-${listing.id}`} className={fieldCls} type="url" maxLength={2000} placeholder="Your apartment’s full Airbnb link" value={url} disabled={busy} onChange={(event) => { setUrl(event.target.value); setDescription(null); setMessage(""); }} /><Button disabled={busy} className="h-12"><Save />Save link</Button></div><p className="text-xs text-muted-foreground">By saving, you confirm this is the same apartment you host on StayWize. Leave empty to remove the link.</p>
    <Button type="button" variant="outline" className="self-start" disabled={busy || !url.trim() || resumable} onClick={() => generate()}>{busy ? <LoaderCircle className="animate-spin motion-reduce:animate-none" /> : <Sparkles />}Draft description with AI</Button>
    {resumable && <Button type="button" variant="outline" disabled={busy} onClick={() => generate(true)}>Resume after credits are restored</Button>}
    {description !== null && <><label htmlFor={`description-${listing.id}`} className="font-semibold">Review description</label><textarea id={`description-${listing.id}`} className="min-h-48 w-full rounded-lg border border-input bg-background p-3 text-sm" maxLength={5000} value={description} disabled={busy} onChange={(e) => setDescription(e.target.value)} /><div className="flex flex-wrap gap-2"><Button type="button" disabled={busy || !description.trim()} onClick={async () => { setBusy(true); setMessage(""); try { const result = await saveDescription({ data: { id: listing.id, description } }); setMessage(result.ok ? "Description saved." : result.error); if (result.ok) { setDescription(null); await qc.invalidateQueries(); } } catch { setMessage("The description could not be saved."); } finally { setBusy(false); } }}><Save />Save description</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => setDescription(null)}>Discard draft</Button></div></>}
    {message && <p role="status" className="text-sm">{message}</p>}</form>;
}