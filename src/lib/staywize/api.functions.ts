// StayWize server functions. Guest/host data lives in private tables reachable only from here;
// each authenticated handler resolves the caller from the verified session before any privileged access.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { breakdown, intlCardFee, naira } from "./money";
import { decide, isHostListPriceAllowed, nightsOf } from "./rules";
import { linkedLiveListing, parseAirbnbLink } from "./airbnb";

// Demo switches (server-only env). Default on, like the original: turn off only after providers work live.
const devOtp = () => process.env["DEV_OTP"] !== "0";
const simPayments = () => process.env["SIMULATED_PAYMENTS"] !== "0";

export const getConfig = createServerFn({ method: "GET" }).handler(async () => {
  const { paystack } = await import("./providers");
  return { demo_codes: devOtp(), simulated: simPayments() && !paystack(), real_payments: !!paystack() };
});
const HOLD = 1800, COUNTER = 7200, REVIEW = 43200; // seconds

type Fail = { ok: false; error: string; reasons?: string[] | undefined };
const fail = (error: string, reasons?: string[]): Fail => ({ ok: false, error, reasons });

// Publishable-key client for public reads (live listings, availability); created per request, no session.
function publicDb() {
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
  return createClient<Database>(process.env["SUPABASE_URL"]!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (i, init) => { const h = new Headers(init?.headers); if (h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(i, { ...init, headers: h }); } },
  });
}
const admin = async () => (await import("@/integrations/supabase/client.server")).supabaseAdmin;
const today = () => new Date().toISOString().slice(0, 10);
const inSecs = (s: number) => new Date(Date.now() + s * 1000).toISOString();
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export function normPhone(p: string): string | null {
  const s = String(p).trim();
  const d = s.replace(/\D/g, "");
  if (s.startsWith("+") && d.length >= 8 && d.length <= 15) return "+" + d;
  if (d.startsWith("0") && d.length === 11) return "+234" + d.slice(1);
  if (d.startsWith("234") && d.length === 13) return "+" + d;
  return null;
}

async function sha256(s: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const randHex = (n: number) => [...crypto.getRandomValues(new Uint8Array(n))].map((b) => b.toString(16).padStart(2, "0")).join("");

/* ---------------- sign-in (phone code) ---------------- */

export const requestCode = createServerFn({ method: "POST" })
  .validator((d: { phone: string }) => z.object({ phone: z.string().max(40) }).parse(d))
  .handler(async ({ data }) => {
    const phone = normPhone(data.phone);
    if (!phone) return fail("invalid_phone");
    const db = await admin();
    const { data: r } = await db.from("otps").select("sent").eq("phone", phone).maybeSingle();
    if (r && Date.now() - Date.parse(r.sent) < 60_000) return fail("wait");
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
    const salt = randHex(16);
    await db.from("otps").upsert({ phone, salt, h: await sha256(salt + code), exp: inSecs(300), tries: 0, sent: new Date().toISOString() });
    if (!devOtp()) {
      const { sendSms, sendWhatsAppOtp } = await import("./providers");
      const text = `Your StayWize code is ${code}. It works for 5 minutes. Do not share it.`;
      let sent = false;
      for (const send of [() => sendSms(phone, text), () => sendWhatsAppOtp(phone, code)]) {
        try { if (await send()) { sent = true; break; } } catch (e) { console.error("[otp] send failed", e); }
      }
      if (!sent) return fail("messaging_unavailable");
    }
    return { ok: true as const, dev_code: devOtp() ? code : undefined };
  });

export const verifyCode = createServerFn({ method: "POST" })
  .validator((d: { phone: string; code: string; name?: string }) =>
    z.object({ phone: z.string().max(40), code: z.string().max(10), name: z.string().max(40).optional() }).parse(d))
  .handler(async ({ data }) => {
    const phone = normPhone(data.phone);
    const db = await admin();
    const { data: r } = phone ? await db.from("otps").select("*").eq("phone", phone).maybeSingle() : { data: null };
    if (!phone || !r || Date.parse(r.exp) < Date.now() || r.tries >= 5) return fail("otp_expired");
    if ((await sha256(r.salt + data.code)) !== r.h) {
      await db.from("otps").update({ tries: r.tries + 1 }).eq("phone", phone);
      return fail("otp_wrong");
    }
    await db.from("otps").delete().eq("phone", phone);
    const email = `${phone.slice(1)}@phone.staywize.app`; // internal account address, never emailed
    const { data: prof } = await db.from("profiles").select("id").eq("phone", phone).maybeSingle();
    if (!prof) {
      const { data: created, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { phone } });
      if (error || !created.user) return fail("signin_failed");
      await db.from("profiles").insert({ id: created.user.id, phone, name: (data.name || "Guest").slice(0, 40) });
    }
    const { data: link, error } = await db.auth.admin.generateLink({ type: "magiclink", email });
    if (error || !link.properties?.hashed_token) return fail("signin_failed");
    return { ok: true as const, token_hash: link.properties.hashed_token };
  });

async function caller(userId: string) {
  const db = await admin();
  const { data: p } = await db.from("profiles").select("*").eq("id", userId).maybeSingle();
  if (!p) return null;
  const { data: h } = await db.from("host_phones").select("phone").eq("phone", p.phone).maybeSingle();
  return { db, id: p.id, phone: p.phone, name: p.name, isHost: !!h };
}

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    let u = await caller(context.userId);
    if (!u) {
      // Email-code sign-ins: create the guest profile on first visit. The "email:" id never matches host_phones.
      const db = await admin();
      const { data: au } = await db.auth.admin.getUserById(context.userId);
      const email = au.user?.email?.toLowerCase();
      if (!email || email.endsWith("@phone.staywize.app")) return null;
      const name = String((au.user?.user_metadata as { name?: string } | undefined)?.name || "Guest").slice(0, 40);
      await db.from("profiles").upsert({ id: context.userId, phone: `email:${email}`, name }, { onConflict: "id", ignoreDuplicates: true });
      u = await caller(context.userId);
    }
    if (!u) return null;
    const viaEmail = u.phone.startsWith("email:");
    return { name: u.name, phone: viaEmail ? null : u.phone, email: viaEmail ? u.phone.slice(6) : null, is_host: u.isHost };
  });

/* ---------------- listings (public) ---------------- */

const LISTING_COLS = "id,title,area,city,bedrooms,capacity,cleaning,cancel,blurb,list_price,paused,airbnb_room_id";
type ListingRow = { id: number; title: string; area: string; city: string; bedrooms: number; capacity: number; cleaning: number; cancel: string; blurb: string; list_price: number; paused: boolean; airbnb_room_id: string | null };

async function listingView(l: ListingRow, ci?: string, co?: string) {
  const v = { ...l, accepts_bids: !l.paused, available: true, nights: 0, total_at_list: 0 };
  if (ci && co && nightsOf(ci, co) > 0) {
    const { data } = await publicDb().rpc("listing_available", { _lid: l.id, _ci: ci, _co: co });
    v.available = !!data;
    v.nights = nightsOf(ci, co);
    v.total_at_list = v.nights * l.list_price + l.cleaning;
  }
  return v;
}
export type ListingView = Awaited<ReturnType<typeof listingView>>;

const searchSchema = z.object({ city: z.string().max(60).optional(), check_in: isoDate.optional(), check_out: isoDate.optional(), guests: z.number().int().min(1).max(50).optional() });
export const searchListings = createServerFn({ method: "GET" })
  .validator((d: z.infer<typeof searchSchema>) => searchSchema.parse(d))
  .handler(async ({ data }) => {
    const { data: rows } = await publicDb().from("listings").select(LISTING_COLS).order("id");
    const out: ListingView[] = [];
    for (const l of (rows ?? []) as ListingRow[]) {
      if (data.city && !`${l.city} ${l.area}`.toLowerCase().includes(data.city.toLowerCase())) continue;
      if (data.guests && data.guests > l.capacity) continue;
      const v = await listingView(l, data.check_in, data.check_out);
      if (data.check_in && data.check_out && !v.available) continue;
      out.push(v);
    }
    return out;
  });

export const getListing = createServerFn({ method: "GET" })
  .validator((d: { id: number; check_in?: string | undefined; check_out?: string | undefined }) =>
    z.object({ id: z.number().int(), check_in: isoDate.optional(), check_out: isoDate.optional() }).parse(d))
  .handler(async ({ data }) => {
    const { data: l } = await publicDb().from("listings").select(LISTING_COLS).eq("id", data.id).maybeSingle();
    return l ? await listingView(l as ListingRow, data.check_in, data.check_out) : null;
  });

/* ---------------- Airbnb guest lookup and host associations ---------------- */

export const lookupAirbnb = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { url: string }) => z.object({ url: z.string().max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const link = parseAirbnbLink(data.url);
    if (!link) return { ok: false as const, retryable: false, error: "Paste the full Airbnb apartment page link: https://www.airbnb.com/rooms/123456. Open short sharing links in Airbnb first, then copy the full address." };
    const { data: row, error } = await publicDb().from("listings").select(`${LISTING_COLS},status`).eq("airbnb_room_id", link.roomId).maybeSingle();
    if (error) { console.error("Airbnb association lookup failed", error); return { ok: false as const, error: "We couldn’t check StayWize listings. Please try again." }; }
    const linked = linkedLiveListing(link.roomId, row as (ListingRow & { status: string; airbnb_room_id: string | null }) | null);
    if (linked) {
      const { status: _status, ...listing } = linked;
      return { ok: true as const, url: link.url, listing, details: { title: listing.title, description: listing.blurb, location: `${listing.area}, ${listing.city}`, guests: listing.capacity, bedrooms: listing.bedrooms, amenities: [] as string[] } };
    }
    const gatewayKey = process.env["LOVABLE_API_KEY"];
    const connectionKey = process.env["APIFY_API_KEY"] || process.env["FIRECRAWL_API_KEY"];
    if (!gatewayKey || !connectionKey) return { ok: false as const, error: "Apartment detail fetching is not connected yet." };
    try {
      const apifyKey = process.env["APIFY_API_KEY"];
      if (apifyKey) {
        const { importApifyDetails } = await import("./apify.server");
        const imported = await importApifyDetails(await admin(), context.userId, link.url, gatewayKey, apifyKey);
        if (!imported.ok) return imported;
        return { ok: true as const, url: link.url, listing: null, details: imported.details };
      }
      const { fetchAirbnbDetails } = await import("./airbnb.server");
      const result = await fetchAirbnbDetails(link.url, gatewayKey, connectionKey);
      if (!result.ok) return result;
      return { ok: true as const, url: link.url, listing: null, details: result.details };
    } catch (error) {
      console.error("Airbnb lookup failed", error);
      return { ok: false as const, error: "Fetching this apartment took too long or failed. Please try again." };
    }
  });

export const hostListings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const u = await caller(context.userId);
    if (!u?.isHost) return [];
    const { data, error } = await u.db.from("listings")
      .select("id,title,area,city,bedrooms,capacity,list_price,paused,blurb,airbnb_room_id,pricing_policies(floor)")
      .eq("host_phone", u.phone).order("id");
    if (error) throw new Error("Could not load your apartments");
    return (data ?? []).map(({ pricing_policies, ...listing }) => {
      const policy = Array.isArray(pricing_policies) ? pricing_policies[0] : pricing_policies;
      return { ...listing, floor: policy?.floor ?? 0 };
    });
  });

export type HostListing = {
  id: number;
  title: string;
  area: string;
  city: string;
  bedrooms: number;
  capacity: number;
  list_price: number;
  paused: boolean;
  blurb: string;
  airbnb_room_id: string | null;
  floor: number;
};

export const updateHostListing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: number; title: string; blurb: string; price_naira: number; paused: boolean }) =>
    z.object({
      id: z.number().int().positive(),
      title: z.string().trim().min(2).max(120),
      blurb: z.string().max(5000),
      price_naira: z.number().int().min(20_000).max(100_000_000),
      paused: z.boolean(),
    }).parse(d))
  .handler(async ({ data, context }) => {
    const u = await caller(context.userId);
    if (!u?.isHost) return fail("host_only");
    const { data: listing, error: readError } = await u.db.from("listings")
      .select("id,pricing_policies(floor)")
      .eq("id", data.id).eq("host_phone", u.phone).maybeSingle();
    if (readError) return fail("listing_update_failed");
    if (!listing) return fail("listing_not_found");
    const policy = Array.isArray(listing.pricing_policies) ? listing.pricing_policies[0] : listing.pricing_policies;
    const price = naira(data.price_naira);
    if (!isHostListPriceAllowed(price, policy?.floor ?? 0)) return fail("listing_price_below_floor");
    const { data: updated, error } = await u.db.from("listings").update({
      title: data.title,
      blurb: data.blurb.trim(),
      list_price: price,
      paused: data.paused,
    }).eq("id", data.id).eq("host_phone", u.phone).select("id").maybeSingle();
    if (error || !updated) return fail("listing_update_failed");
    return { ok: true as const };
  });

export const linkHostAirbnb = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: number; url: string }) => z.object({ id: z.number().int().positive(), url: z.string().max(2000) }).parse(d))
  .handler(async ({ data, context }) => {
    const u = await caller(context.userId);
    if (!u?.isHost) return { ok: false as const, error: "Only the apartment’s StayWize host can link it." };
    const link = data.url.trim() ? parseAirbnbLink(data.url) : null;
    if (data.url.trim() && !link) return { ok: false as const, error: "Enter a full Airbnb room link." };
    const { data: updated, error } = await u.db.from("listings").update({ airbnb_room_id: link?.roomId ?? null }).eq("id", data.id).eq("host_phone", u.phone).select("id").maybeSingle();
    if (error || !updated) return { ok: false as const, error: error?.code === "23505" ? "That Airbnb apartment is already linked to another StayWize listing." : "This apartment could not be updated." };
    return { ok: true as const };
  });

export const draftHostDescription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: number; url: string; resume?: boolean }) => z.object({ id: z.number().int().positive(), url: z.string().max(2000), resume: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const u = await caller(context.userId);
    if (!u?.isHost) return { ok: false as const, error: "Only the apartment’s host can draft its description." };
    const { data: listing } = await u.db.from("listings").select("id").eq("id", data.id).eq("host_phone", u.phone).maybeSingle();
    if (!listing) return { ok: false as const, error: "This apartment does not belong to you." };
    const link = parseAirbnbLink(data.url);
    if (!link) return { ok: false as const, error: "Enter the full Airbnb apartment link, starting with https://www.airbnb.com/rooms/." };
    const { data: blocked, error: stateError } = await u.db.from("ai_feature_state").select("status,message").eq("feature", "host-description").maybeSingle();
    if (stateError) return { ok: false as const, error: "AI drafting is unavailable right now." };
    if (blocked && !(blocked.status === 402 && data.resume)) return { ok: false as const, error: blocked.message, paused: true, resumable: blocked.status === 402 };
    const key = process.env["LOVABLE_API_KEY"], connectionKey = process.env["APIFY_API_KEY"] || process.env["FIRECRAWL_API_KEY"];
    if (!key || !connectionKey) return { ok: false as const, error: "Apartment description drafting is not connected yet." };
    try {
      const apifyKey = process.env["APIFY_API_KEY"];
      const fetched = apifyKey
        ? await (await import("./apify.server")).importApifyDetails(u.db, context.userId, link.url, key, apifyKey)
        : await (await import("./airbnb.server")).fetchAirbnbDetails(link.url, key, connectionKey);
      if (!fetched.ok) return fetched;
      const { draftDescription } = await import("./description.server");
      const result = await draftDescription(fetched.details, key);
      if (!result.ok && [402, 403].includes(result.status)) {
        const workspaceBlock = result.status === 402 || ["credit_limit_reached", "ai_disabled"].includes(result.type ?? "");
        await u.db.from("ai_feature_state").upsert({ feature: "host-description", status: workspaceBlock ? 402 : 403, message: result.error, updated_at: new Date().toISOString() });
        return { ...result, paused: true, resumable: workspaceBlock };
      }
      if (result.ok && blocked) await u.db.from("ai_feature_state").delete().eq("feature", "host-description");
      return result.ok ? { ...result, source: link.url, details: fetched.details } : result;
    } catch {
      return { ok: false as const, error: "Airbnb details could not be fetched. Check the link or try again later." };
    }
  });

export const saveHostDescription = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: number; description: string }) => z.object({ id: z.number().int().positive(), description: z.string().trim().min(1).max(5000) }).parse(d))
  .handler(async ({ data, context }) => {
    const u = await caller(context.userId);
    if (!u?.isHost) return { ok: false as const, error: "Only the apartment’s host can save its description." };
    const { data: updated, error } = await u.db.from("listings").update({ blurb: data.description }).eq("id", data.id).eq("host_phone", u.phone).select("id").maybeSingle();
    return updated && !error ? { ok: true as const } : { ok: false as const, error: "The description could not be saved." };
  });

/* ---------------- bids ---------------- */

type Db = Awaited<ReturnType<typeof admin>>;
type BidRow = { id: number; guest_id: string; listing_id: number; check_in: string; check_out: string; guests: number; bid: number; status: string; price: number | null; round: number; parent: number | null; thread: number | null; expires: string; requires_host_confirmation: boolean };

async function sweep(db: Db) {
  const t = new Date().toISOString();
  await db.from("bids").update({ status: "expired" }).in("status", ["countered", "pending_host", "accepted"]).lt("expires", t);
  await db.from("holds").delete().lt("expires", t);
}
async function free(db: Db, lid: number, ci: string, co: string, skip = 0) {
  const { data } = await db.rpc("listing_available", { _lid: lid, _ci: ci, _co: co, _skip: skip });
  return !!data;
}
async function bidView(db: Db, b: BidRow) {
  const { data: l } = await db.from("listings").select("title,area,city,cleaning,cancel").eq("id", b.listing_id).single();
  const n = nightsOf(b.check_in, b.check_out);
  const p = b.price ?? b.bid;
  const bd = breakdown(n, p, l!.cleaning);
  return {
    id: b.id, status: b.status, round: b.round, listing_id: b.listing_id, title: l!.title, area: l!.area,
    check_in: b.check_in, check_out: b.check_out, nights: n, guests: b.guests, bid: b.bid, price: b.price, nightly: p,
    cleaning: l!.cleaning, total: bd.guestTotal, intl_fee: intlCardFee(bd.guestTotal), expires: Date.parse(b.expires),
    can_rebid: b.status === "countered" && b.round < 2, cancel: l!.cancel, requires_host_confirmation: b.requires_host_confirmation,
  };
}
export type BidView = Awaited<ReturnType<typeof bidView>>;

async function hold(db: Db, b: BidRow, price: number) {
  const exp = inSecs(HOLD);
  await db.from("bids").update({ status: "accepted", price, expires: exp }).eq("id", b.id);
  await db.from("holds").upsert({ bid_id: b.id, listing_id: b.listing_id, check_in: b.check_in, check_out: b.check_out, expires: exp });
}

const bidSchema = z.object({ listing_id: z.number().int(), check_in: isoDate, check_out: isoDate, guests: z.number().int().min(1).max(50), price: z.number().int().min(0).max(100_000_000), parent: z.number().int().optional() });
export const placeBid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: z.infer<typeof bidSchema>) => bidSchema.parse(d))
  .handler(async ({ data, context }) => {
    const u = await caller(context.userId);
    if (!u) return fail("unauthorized");
    const db = u.db;
    await sweep(db);
    const price = naira(data.price);
    const { data: l } = await db.from("listings").select("*, pricing_policies(*)").eq("id", data.listing_id).eq("status", "live").maybeSingle();
    const pol = l && (Array.isArray(l.pricing_policies) ? l.pricing_policies[0] : l.pricing_policies);
    if (!l || !pol) return fail("not_found");
    let parent: BidRow | null = null;
    if (data.parent) {
      const { data: pb } = await db.from("bids").select("*").eq("id", data.parent).eq("guest_id", u.id).maybeSingle();
      parent = pb as BidRow | null;
      if (!parent || parent.status !== "countered" || parent.round >= 2 || price <= parent.bid) return fail("rebid_not_allowed");
    } else {
      const since = new Date(Date.now() - 86_400_000).toISOString();
      const { count: c1 } = await db.from("bids").select("id", { count: "exact", head: true }).eq("guest_id", u.id).eq("listing_id", l.id).gt("created_at", since).is("parent", null);
      const { count: c2 } = await db.from("bids").select("id", { count: "exact", head: true }).eq("guest_id", u.id).gt("created_at", since);
      if ((c1 ?? 0) >= 3 || (c2 ?? 0) >= 10) return fail("bid_limit");
    }
    const d = decide(
      { listPrice: l.list_price, floor: pol.floor, bandPct: pol.band, autoAccept: pol.auto_accept, autoCounter: pol.auto_counter, reviewWide: pol.review_wide, paused: l.paused, version: pol.version },
      { nightlyBid: price, checkIn: data.check_in, checkOut: data.check_out, guests: data.guests, capacity: l.capacity, today: today(), datesAvailable: await free(db, l.id, data.check_in, data.check_out), requiresHostConfirmation: !!l.airbnb_room_id || !!parent?.requires_host_confirmation },
    );
    if (d.outcome === "invalid") return fail("invalid_bid", d.reasons);
    const exp = { accepted: HOLD, countered: COUNTER, pending_host: REVIEW, declined: 0 }[d.outcome];
    const { data: ins } = await db.from("bids").insert({
      guest_id: u.id, listing_id: l.id, policy_version: pol.version, check_in: data.check_in, check_out: data.check_out, guests: data.guests,
      bid: d.clampedToList ? (d.agreedPrice ?? price) : price, status: d.outcome, price: d.agreedPrice ?? price, round: parent ? parent.round + 1 : 1, parent: parent?.id ?? null, requires_host_confirmation: !!l.airbnb_room_id || !!parent?.requires_host_confirmation,
      thread: parent?.thread ?? null, expires: inSecs(exp),
    }).select("*").single();
    let b = ins as BidRow;
    if (!b.thread) await db.from("bids").update({ thread: b.id }).eq("id", b.id);
    await db.from("decisions").insert({ bid_id: b.id, outcome: d.outcome, price: d.agreedPrice, reasons: d.reasons, audit: d.audit, by: "rules" });
    if (d.outcome === "accepted") {
      await hold(db, b, d.agreedPrice!);
      b = (await db.from("bids").select("*").eq("id", b.id).single()).data as BidRow;
    }
    return { ok: true as const, bid: await bidView(db, b) };
  });

async function mine(db: Db, userId: string, id: number) {
  await sweep(db);
  const { data } = await db.from("bids").select("*").eq("id", id).eq("guest_id", userId).maybeSingle();
  return data as BidRow | null;
}

export const getBid = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: number }) => z.object({ id: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const b = await mine(db, context.userId, data.id);
    return b ? await bidView(db, b) : null;
  });

export const acceptCounter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: number }) => z.object({ id: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const b = await mine(db, context.userId, data.id);
    if (!b || b.status !== "countered") return fail("not_allowed");
    if (!(await free(db, b.listing_id, b.check_in, b.check_out, b.id))) return fail("dates_unavailable");
    await hold(db, b, b.price!);
    return { ok: true as const };
  });

/* ---------------- payment (simulated) + ledger ---------------- */

type Entry = [account: string, dir: "debit" | "credit", amount: number];
async function post(db: Db, rows: Entry[], ref: string) {
  const sum = (dir: string) => rows.filter((r) => r[1] === dir).reduce((a, r) => a + r[2], 0);
  if (sum("debit") !== sum("credit")) throw new Error("unbalanced ledger");
  const txn = randHex(8);
  const ins = rows.filter((r) => r[2]).map(([account, dir, amount]) => ({ txn, account, dir, amount, ref }));
  if (ins.length) await db.from("ledger").insert(ins);
}
function nextBusinessDay(d = new Date()) {
  const x = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));
  while (x.getUTCDay() === 0 || x.getUTCDay() === 6) x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
}

export const payBid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: number; method: "card" | "bank" | "intl"; fail?: boolean }) =>
    z.object({ id: z.number().int(), method: z.enum(["card", "bank", "intl"]), fail: z.boolean().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const b = await mine(db, context.userId, data.id);
    if (!b) return fail("not_found");
    if (b.status === "booked") {
      const { data: k } = await db.from("bookings").select("ref,total,intl_fee").eq("bid_id", b.id).single();
      return { ok: true as const, booking: k!.ref, total: k!.total + k!.intl_fee };
    }
    if (b.status !== "accepted") return fail(b.status === "expired" ? "hold_ended" : "not_allowed");
    const v = await bidView(db, b);
    const intl = data.method === "intl" ? v.intl_fee : 0;
    const { paystack } = await import("./providers");
    const ps = paystack();
    if (ps) { // real payment: the guest completes it on Paystack's page, then the webhook or return page books it
      const ref = "sw_" + randHex(8);
      await db.from("payments").insert({ bid_id: b.id, method: data.method, amount: v.total + intl, status: "pending", ref });
      const base = process.env["APP_BASE_URL"] || "";
      try {
        const d = await ps.initialize(`u${context.userId.slice(0, 8)}@users.staywize.app`, v.total + intl, ref,
          base + "/api/public/paystack/return", data.method === "bank" ? ["bank_transfer"] : ["card"], { bid_id: b.id });
        await db.from("bids").update({ expires: inSecs(HOLD) }).eq("id", b.id);
        await db.from("holds").update({ expires: inSecs(HOLD) }).eq("bid_id", b.id);
        return { ok: true as const, authorization_url: d.authorization_url };
      } catch { return fail("payment_unavailable"); }
    }
    if (!simPayments()) return fail("payments_not_configured");
    if (data.fail) {
      await db.from("payments").insert({ booking_id: null, bid_id: b.id, method: data.method, amount: v.total + intl, status: "failed", ref: "sim-" + randHex(4) });
      return fail("payment_failed");
    }
    const ref = await book(db, b, data.method, v.total + intl, "sim-" + randHex(4));
    if (!ref) return fail("not_allowed");
    return { ok: true as const, booking: ref, total: v.total + intl };
  });

/** Create the booking, payment record and balanced ledger entries exactly once per bid. */
async function book(db: Db, b: BidRow, method: string, paid: number, pref: string): Promise<string | null> {
  const { data: ex } = await db.from("bookings").select("ref").eq("bid_id", b.id).maybeSingle();
  if (ex) return ex.ref;
  if (b.status !== "accepted" && !(await free(db, b.listing_id, b.check_in, b.check_out, b.id))) {
    await db.from("payments").update({ status: "refund_due" }).eq("ref", pref); // paid after the hold ended and the dates went
    try { await (await import("./providers")).paystack()?.refund(pref); } catch { /* retried manually */ }
    return null;
  }
  const v = await bidView(db, b);
  const { data: l } = await db.from("listings").select("host_phone,cleaning,cancel").eq("id", b.listing_id).single();
  const bd = breakdown(v.nights, v.nightly, l!.cleaning);
  const intl = paid - bd.guestTotal;
  const ref = "SW-" + (100000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 900000));
  const { data: k, error } = await db.from("bookings").insert({
    ref, bid_id: b.id, guest_id: b.guest_id, listing_id: b.listing_id, host_phone: l!.host_phone, check_in: b.check_in, check_out: b.check_out,
    nights: v.nights, price: v.nightly, cleaning: l!.cleaning, total: bd.guestTotal, fee: bd.successFee, intl_fee: intl, status: "confirmed", cancel: l!.cancel,
  }).select("id").single();
  if (error || !k) return null;
  const { data: upd } = await db.from("payments").update({ booking_id: k.id, status: "succeeded" }).eq("ref", pref).select("id");
  if (!upd?.length) await db.from("payments").insert({ booking_id: k.id, bid_id: b.id, method, amount: paid, status: "succeeded", ref: pref });
  await post(db, [
    ["provider_clearing", "debit", paid],
    ["host_payable", "credit", bd.guestTotal - bd.successFee],
    ["platform_revenue", "credit", bd.successFee],
    ["card_fee_recovery", "credit", intl],
  ], ref);
  await db.from("bids").update({ status: "booked" }).eq("id", b.id);
  await db.from("holds").delete().eq("bid_id", b.id);
  return ref;
}

/** Confirm a Paystack payment with Paystack itself, then book. Safe to call many times (webhook and return page). */
export async function finalizePaystack(pref: string): Promise<{ booking: string | null; bid: number | null }> {
  const db = await admin();
  const { data: p } = await db.from("payments").select("*").eq("ref", pref).maybeSingle();
  if (!p) return { booking: null, bid: null };
  if (p.status === "succeeded" && p.booking_id) {
    const { data: k } = await db.from("bookings").select("ref").eq("id", p.booking_id).single();
    return { booking: k?.ref ?? null, bid: p.bid_id };
  }
  const ps = (await import("./providers")).paystack();
  let d;
  try { d = await ps!.verify(pref); } catch { return { booking: null, bid: p.bid_id }; }
  if (d.status !== "success" || d.amount !== p.amount || (d.currency ?? "NGN") !== "NGN") return { booking: null, bid: p.bid_id };
  const { data: b } = await db.from("bids").select("*").eq("id", p.bid_id!).single();
  return { booking: await book(db, b as BidRow, p.method, p.amount, pref), bid: p.bid_id };
}

/** Send scheduled host payouts through Paystack Transfers (called by the daily job). */
export async function runPayouts() {
  const db = await admin();
  const ps = (await import("./providers")).paystack();
  if (!ps) return { sent: 0, skipped: 0, failed: 0 };
  const { data: due } = await db.from("payouts").select("*").eq("status", "scheduled").lte("scheduled", today());
  let sent = 0, skipped = 0, failed = 0;
  for (const p of due ?? []) {
    const { data: h } = await db.from("host_phones").select("recipient_code").eq("phone", p.host_phone).maybeSingle();
    if (!h?.recipient_code) { skipped++; continue; }
    try { await ps.transfer(p.amount, h.recipient_code, `swpayout-${String(p.id).padStart(8, "0")}`, "StayWize payout"); }
    catch { await db.from("payouts").update({ status: "failed" }).eq("id", p.id); failed++; continue; }
    await db.from("payouts").update({ status: "sent" }).eq("id", p.id);
    await post(db, [["payout_clearing", "debit", p.amount], ["provider_clearing", "credit", p.amount]], `payout-${p.id}`);
    sent++;
  }
  return { sent, skipped, failed };
}

/* ---------------- bookings ---------------- */

export const listBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const u = await caller(context.userId);
    if (!u) return [];
    const { data } = await u.db.from("bookings").select("*")
      .or(`guest_id.eq.${u.id},host_phone.eq.${u.phone}`).order("id", { ascending: false });
    const ids = [...new Set((data ?? []).map((k) => k.listing_id))];
    const { data: ls } = ids.length ? await u.db.from("listings").select("id,title,area").in("id", ids) : { data: [] };
    const byId = new Map((ls ?? []).map((l) => [l.id, l]));
    return (data ?? []).map(({ host_phone: _h, guest_id, ...k }) => ({
      ...k, title: byId.get(k.listing_id)?.title ?? "", area: byId.get(k.listing_id)?.area ?? "",
      role: guest_id === u.id ? ("guest" as const) : ("host" as const),
    }));
  });

export const confirmArrival = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: number }) => z.object({ id: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: k } = await db.from("bookings").select("*").eq("id", data.id).eq("guest_id", context.userId).maybeSingle();
    if (!k || k.status !== "confirmed") return fail("not_allowed");
    if (today() < k.check_in && !devOtp()) return fail("too_early");
    const amount = k.total - k.fee;
    const on = nextBusinessDay();
    await db.from("bookings").update({ status: "checked_in" }).eq("id", k.id);
    await db.from("payouts").insert({ booking_id: k.id, host_phone: k.host_phone, amount, status: "scheduled", scheduled: on });
    await post(db, [["host_payable", "debit", amount], ["payout_clearing", "credit", amount]], k.ref);
    return { ok: true as const, payout_on: on };
  });

/* ---------------- host inbox ---------------- */

export const hostBids = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const u = await caller(context.userId);
    if (!u?.isHost) return fail("host_only");
    await sweep(u.db);
    const { data: ls } = await u.db.from("listings").select("id,list_price,cleaning,pricing_policies(floor)").eq("host_phone", u.phone);
    const byId = new Map((ls ?? []).map((l) => [l.id, l]));
    if (!byId.size) return { ok: true as const, bids: [] };
    const { data: bs } = await u.db.from("bids").select("*").in("listing_id", [...byId.keys()]).eq("status", "pending_host").order("expires");
    const out = [];
    for (const b of (bs ?? []) as BidRow[]) {
      const l = byId.get(b.listing_id)!;
      const pol = Array.isArray(l.pricing_policies) ? l.pricing_policies[0] : l.pricing_policies;
      const v = await bidView(u.db, b);
      const bd = breakdown(v.nights, b.bid, l.cleaning);
      const { data: g } = await u.db.from("profiles").select("name").eq("id", b.guest_id).maybeSingle();
      out.push({ ...v, list_price: l.list_price, floor: pol?.floor ?? 0, payout: bd.hostPayout, fee: bd.successFee, guest_first: (g?.name || "Guest").split(" ")[0] });
    }
    return { ok: true as const, bids: out };
  });

export const answerBid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: { id: number; action: "accept" | "counter" | "decline"; price?: number | undefined }) =>
    z.object({ id: z.number().int(), action: z.enum(["accept", "counter", "decline"]), price: z.number().int().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    const u = await caller(context.userId);
    if (!u?.isHost) return fail("host_only");
    const db = u.db;
    await sweep(db);
    const { data: b } = await db.from("bids").select("*, listings!inner(host_phone,list_price)").eq("id", data.id).eq("listings.host_phone", u.phone).maybeSingle();
    if (!b || b.status !== "pending_host") return fail("not_allowed");
    const row = b as unknown as BidRow & { listings: { list_price: number } };
    if (data.action === "accept") {
      if (!(await free(db, row.listing_id, row.check_in, row.check_out, row.id))) return fail("dates_unavailable");
      await hold(db, row, row.bid);
    } else if (data.action === "counter") {
      const p = naira(data.price ?? 0);
      if (!(row.bid < p && p <= row.listings.list_price)) return fail("invalid_counter");
      await db.from("bids").update({ status: "countered", price: p, expires: inSecs(COUNTER) }).eq("id", row.id);
    } else {
      await db.from("bids").update({ status: "declined" }).eq("id", row.id);
    }
    await db.from("decisions").insert({ bid_id: row.id, outcome: data.action, price: row.bid, reasons: [], audit: {}, by: "host" });
    return { ok: true as const };
  });
