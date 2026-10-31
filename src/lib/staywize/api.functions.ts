// StayWize server functions. Guest/host data lives in private tables reachable only from here;
// each authenticated handler resolves the caller from the verified session before any privileged access.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { breakdown, intlCardFee, naira } from "./money";
import { decide, nightsOf } from "./rules";

export const DEMO_OTP = true; // stage 1: login code shown on screen (no SMS provider yet)
export const SIMULATED_PAYMENTS = true; // stage 1: no real money moves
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
  .inputValidator((d: { phone: string }) => z.object({ phone: z.string().max(40) }).parse(d))
  .handler(async ({ data }) => {
    const phone = normPhone(data.phone);
    if (!phone) return fail("invalid_phone");
    const db = await admin();
    const { data: r } = await db.from("otps").select("sent").eq("phone", phone).maybeSingle();
    if (r && Date.now() - Date.parse(r.sent) < 60_000) return fail("wait");
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0]! % 1_000_000).padStart(6, "0");
    const salt = randHex(16);
    await db.from("otps").upsert({ phone, salt, h: await sha256(salt + code), exp: inSecs(300), tries: 0, sent: new Date().toISOString() });
    return { ok: true as const, dev_code: DEMO_OTP ? code : undefined };
  });

export const verifyCode = createServerFn({ method: "POST" })
  .inputValidator((d: { phone: string; code: string; name?: string }) =>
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
    const u = await caller(context.userId);
    return u ? { name: u.name, phone: u.phone, is_host: u.isHost } : null;
  });

/* ---------------- listings (public) ---------------- */

const LISTING_COLS = "id,title,area,city,bedrooms,capacity,cleaning,cancel,blurb,list_price,paused";
type ListingRow = { id: number; title: string; area: string; city: string; bedrooms: number; capacity: number; cleaning: number; cancel: string; blurb: string; list_price: number; paused: boolean };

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
  .inputValidator((d: z.infer<typeof searchSchema>) => searchSchema.parse(d))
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
  .inputValidator((d: { id: number; check_in?: string | undefined; check_out?: string | undefined }) =>
    z.object({ id: z.number().int(), check_in: isoDate.optional(), check_out: isoDate.optional() }).parse(d))
  .handler(async ({ data }) => {
    const { data: l } = await publicDb().from("listings").select(LISTING_COLS).eq("id", data.id).maybeSingle();
    return l ? await listingView(l as ListingRow, data.check_in, data.check_out) : null;
  });

/* ---------------- bids ---------------- */

type Db = Awaited<ReturnType<typeof admin>>;
type BidRow = { id: number; guest_id: string; listing_id: number; check_in: string; check_out: string; guests: number; bid: number; status: string; price: number | null; round: number; parent: number | null; thread: number | null; expires: string };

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
    can_rebid: b.status === "countered" && b.round < 2, cancel: l!.cancel,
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
  .inputValidator((d: z.infer<typeof bidSchema>) => bidSchema.parse(d))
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
      { nightlyBid: price, checkIn: data.check_in, checkOut: data.check_out, guests: data.guests, capacity: l.capacity, today: today(), datesAvailable: await free(db, l.id, data.check_in, data.check_out) },
    );
    if (d.outcome === "invalid") return fail("invalid_bid", d.reasons);
    const exp = { accepted: HOLD, countered: COUNTER, pending_host: REVIEW, declined: 0 }[d.outcome];
    const { data: ins } = await db.from("bids").insert({
      guest_id: u.id, listing_id: l.id, policy_version: pol.version, check_in: data.check_in, check_out: data.check_out, guests: data.guests,
      bid: price, status: d.outcome, price: d.agreedPrice ?? price, round: parent ? parent.round + 1 : 1, parent: parent?.id ?? null,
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
  .inputValidator((d: { id: number }) => z.object({ id: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const b = await mine(db, context.userId, data.id);
    return b ? await bidView(db, b) : null;
  });

export const acceptCounter = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: number }) => z.object({ id: z.number().int() }).parse(d))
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
  .inputValidator((d: { id: number; method: "card" | "bank" | "intl"; fail?: boolean }) =>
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
    if (!SIMULATED_PAYMENTS) return fail("payments_not_configured");
    const v = await bidView(db, b);
    const intl = data.method === "intl" ? v.intl_fee : 0;
    if (data.fail) {
      await db.from("payments").insert({ booking_id: null, method: data.method, amount: v.total + intl, status: "failed", ref: "sim-" + randHex(4) });
      return fail("payment_failed");
    }
    const { data: l } = await db.from("listings").select("host_phone,cleaning,cancel").eq("id", b.listing_id).single();
    const bd = breakdown(v.nights, v.nightly, l!.cleaning);
    const ref = "SW-" + (100000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 900000));
    const { data: k, error } = await db.from("bookings").insert({
      ref, bid_id: b.id, guest_id: context.userId, listing_id: b.listing_id, host_phone: l!.host_phone, check_in: b.check_in, check_out: b.check_out,
      nights: v.nights, price: v.nightly, cleaning: l!.cleaning, total: bd.guestTotal, fee: bd.successFee, intl_fee: intl, status: "confirmed", cancel: l!.cancel,
    }).select("id").single();
    if (error || !k) return fail("not_allowed");
    await db.from("payments").insert({ booking_id: k.id, method: data.method, amount: bd.guestTotal + intl, status: "succeeded", ref: "sim-" + randHex(4) });
    await post(db, [
      ["provider_clearing", "debit", bd.guestTotal + intl],
      ["host_payable", "credit", bd.guestTotal - bd.successFee],
      ["platform_revenue", "credit", bd.successFee],
      ["card_fee_recovery", "credit", intl],
    ], ref);
    await db.from("bids").update({ status: "booked" }).eq("id", b.id);
    await db.from("holds").delete().eq("bid_id", b.id);
    return { ok: true as const, booking: ref, total: bd.guestTotal + intl };
  });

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
  .inputValidator((d: { id: number }) => z.object({ id: z.number().int() }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await admin();
    const { data: k } = await db.from("bookings").select("*").eq("id", data.id).eq("guest_id", context.userId).maybeSingle();
    if (!k || k.status !== "confirmed") return fail("not_allowed");
    if (today() < k.check_in && !DEMO_OTP) return fail("too_early");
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
  .inputValidator((d: { id: number; action: "accept" | "counter" | "decline"; price?: number | undefined }) =>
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
