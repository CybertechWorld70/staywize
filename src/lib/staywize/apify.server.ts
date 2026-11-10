import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";
import { airbnbDetailsSchema, parseAirbnbLink } from "./airbnb";
import { normalizeApifyDetails } from "./apify";

const BASE = "https://connector-gateway.lovable.dev/apify";
async function apify(path: string, key: string, connection: string, body?: object) {
  const response = await fetch(`${BASE}${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${key}`, "X-Connection-Api-Key": connection, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    return { ok: false as const, status: response.status, error: payload?.error?.message || `Apartment fetching failed (${response.status}).` };
  }
  return { ok: true as const, payload: await response.json() as unknown };
}

export async function importApifyDetails(db: SupabaseClient<Database>, userId: string, url: string, key: string, connection: string) {
  const link = parseAirbnbLink(url);
  if (!link) return { ok: false as const, error: "Enter a full Airbnb apartment link." };
  const { data: existing, error: readError } = await db.from("airbnb_import_jobs").select("*").eq("user_id", userId).eq("url", link.url).gte("created_at", new Date(Date.now() - 24 * 3600000).toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (readError) return { ok: false as const, error: "Apartment import status is unavailable." };
  if (existing?.status === "succeeded") {
    const parsed = airbnbDetailsSchema.safeParse(existing.details);
    if (parsed.success) return { ok: true as const, details: parsed.data };
  }
  if (existing?.status === "failed") return { ok: false as const, error: existing.error_message || "This apartment could not be fetched. Try another link or come back later.", retryable: false };
  if (existing?.status === "starting") return { ok: false as const, pending: true, error: "Preparing apartment details…" };
  if (!existing) {
    const { data: job, error } = await db.from("airbnb_import_jobs").insert({ user_id: userId, url: link.url }).select("id").single();
    if (!job || error) return { ok: false as const, error: "Could not start apartment fetching." };
    const run = await apify("/acts/malikgen~airbnb-listing-details/runs", key, connection, { listingUrls: [link.url] });
    if (!run.ok) {
      await db.from("airbnb_import_jobs").update({ status: "failed", error_message: run.error }).eq("id", job.id);
      return { ...run, retryable: false };
    }
    const payload = run.payload as { data?: { id?: string; defaultDatasetId?: string } };
    if (!payload.data?.id || !payload.data.defaultDatasetId) {
      await db.from("airbnb_import_jobs").update({ status: "failed", error_message: "The apartment fetch service returned no import status." }).eq("id", job.id);
      return { ok: false as const, error: "The apartment fetch service returned no import status." };
    }
    await db.from("airbnb_import_jobs").update({ status: "running", run_id: payload.data.id, dataset_id: payload.data.defaultDatasetId }).eq("id", job.id);
    return { ok: false as const, pending: true, error: "Fetching apartment details…" };
  }
  if (!existing.run_id || !existing.dataset_id) return { ok: false as const, error: "The apartment import has no fetch status." };
  const run = await apify(`/actor-runs/${encodeURIComponent(existing.run_id)}`, key, connection);
  if (!run.ok) {
    if (run.status >= 400 && run.status < 500 && run.status !== 429) await db.from("airbnb_import_jobs").update({ status: "failed", error_message: run.error }).eq("id", existing.id);
    return { ...run, retryable: run.status === 429 || run.status >= 500 };
  }
  const status = (run.payload as { data?: { status?: string } }).data?.status;
  if (["READY", "RUNNING", "TIMING-OUT", "ABORTING"].includes(status ?? "")) return { ok: false as const, pending: true, error: "Fetching apartment details…" };
  if (status !== "SUCCEEDED") {
    const error = "The apartment fetch did not finish successfully. Try another listing link or come back later.";
    await db.from("airbnb_import_jobs").update({ status: "failed", error_message: error }).eq("id", existing.id);
    return { ok: false as const, error, retryable: false };
  }
  const items = await apify(`/datasets/${encodeURIComponent(existing.dataset_id)}/items?limit=1&fields=listingId,name,description,locationName,personCapacity,bedrooms,amenities`, key, connection);
  if (!items.ok) return { ...items, retryable: items.status === 429 || items.status >= 500 };
  const first = Array.isArray(items.payload) ? items.payload[0] : null;
  const details = first && typeof first === "object" ? normalizeApifyDetails(first, link.roomId) : null;
  if (!details) {
    const error = "Apify could not read this apartment’s details. Check that the Airbnb room page is public, or try another full link.";
    await db.from("airbnb_import_jobs").update({ status: "failed", error_message: error }).eq("id", existing.id);
    return { ok: false as const, error, retryable: false };
  }
  await db.from("airbnb_import_jobs").update({ status: "succeeded", details: details as Json }).eq("id", existing.id);
  return { ok: true as const, details };
}