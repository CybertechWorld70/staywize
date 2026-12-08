// StayWize negotiation rules engine. The ONLY component that may accept, counter or decline a price.
// Pure functions, integer kobo, dates as ISO "YYYY-MM-DD" strings (compared as UTC days).
import { naira, roundUpTo } from "./money";

export const MIN_BOOKING_VALUE = naira(100_000);
export const COUNTER_STEP = naira(500);
export const PLATFORM_MIN_FLOOR = naira(20_000);

export type Outcome = "accepted" | "countered" | "pending_host" | "declined" | "invalid";

export type PricingPolicy = {
  listPrice: number;
  floor: number;
  bandPct?: number;
  autoAccept?: boolean;
  autoCounter?: boolean;
  reviewWide?: boolean;
  reviewWideMinPctOfList?: number;
  losDiscounts?: [number, number][];
  lastMinuteDays?: number;
  lastMinutePct?: number;
  gapNightPct?: number;
  capPct?: number;
  minStay?: number;
  maxStay?: number;
  blackout?: [string, string][];
  paused?: boolean;
  version?: number;
};

export type Bid = {
  nightlyBid: number;
  checkIn: string;
  checkOut: string;
  guests: number;
  capacity: number;
  today: string;
  datesAvailable?: boolean;
  isGapNight?: boolean;
  requiresHostConfirmation?: boolean;
};

export type Decision = {
  outcome: Outcome;
  agreedPrice: number | null;
  clampedToList: boolean;
  reasons: string[];
  audit: Record<string, number | string>; // internal only
};

export const dayNum = (iso: string) => Math.round(Date.parse(iso + "T00:00:00Z") / 86_400_000);
export const nightsOf = (ci: string, co: string) => dayNum(co) - dayNum(ci);

function full(p: PricingPolicy) {
  return {
    bandPct: 10, autoAccept: true, autoCounter: true, reviewWide: false, reviewWideMinPctOfList: 70,
    losDiscounts: [[3, 0], [7, 5], [30, 12]] as [number, number][], lastMinuteDays: 3, lastMinutePct: 5,
    gapNightPct: 5, capPct: 30, minStay: 1, maxStay: 30, blackout: [] as [string, string][], paused: false, version: 1,
    ...p,
  };
}

export function validatePolicy(policy: PricingPolicy): string[] {
  const p = full(policy);
  const e: string[] = [];
  if (p.floor > p.listPrice) e.push("floor_above_list");
  if (p.floor < PLATFORM_MIN_FLOOR) e.push("floor_below_platform_minimum");
  if (p.bandPct < 0 || p.bandPct > 20) e.push("band_out_of_range");
  if (p.capPct < 0 || p.capPct > 30) e.push("cap_out_of_range");
  return e;
}

export function isHostListPriceAllowed(listPriceKobo: number, floorKobo: number): boolean {
  return Number.isSafeInteger(listPriceKobo) && Number.isSafeInteger(floorKobo) &&
    listPriceKobo >= PLATFORM_MIN_FLOOR && listPriceKobo >= floorKobo;
}

export function totalDiscountPct(policy: PricingPolicy, bid: Bid): number {
  const p = full(policy);
  const n = nightsOf(bid.checkIn, bid.checkOut);
  const los = Math.max(0, ...p.losDiscounts.filter(([min]) => n >= min).map(([, pct]) => pct));
  const lastMinute = dayNum(bid.checkIn) - dayNum(bid.today) <= p.lastMinuteDays ? p.lastMinutePct : 0;
  const gap = bid.isGapNight && n <= 2 ? p.gapNightPct : 0;
  return Math.min(los + lastMinute + gap, p.capPct);
}

export function effectiveFloor(policy: PricingPolicy, discountPct: number): number {
  const kobo = -Math.floor(-(policy.floor * (100 - discountPct)) / 100);
  return roundUpTo(kobo, 100);
}

export function validateBid(policy: PricingPolicy, bid: Bid): string[] {
  const p = full(policy);
  const e: string[] = [];
  if (p.paused) e.push("bidding_paused");
  if (bid.nightlyBid <= 0) e.push("invalid_price");
  const ci = dayNum(bid.checkIn), co = dayNum(bid.checkOut);
  if (!(co > ci)) { e.push("invalid_dates"); return e; }
  const n = co - ci;
  if (ci < dayNum(bid.today)) e.push("check_in_in_past");
  if (n < p.minStay || n > p.maxStay) e.push("stay_length_not_allowed");
  if (bid.guests > bid.capacity || bid.guests < 1) e.push("guests_over_capacity");
  if (p.blackout.some(([s, end]) => ci <= dayNum(end) && co > dayNum(s))) e.push("blackout_dates");
  if (bid.datesAvailable === false) e.push("dates_unavailable");
  if (bid.nightlyBid > 0 && bid.nightlyBid * n < MIN_BOOKING_VALUE) e.push("below_minimum_booking_value");
  return e;
}

const D = (outcome: Outcome, agreedPrice: number | null, extra: Partial<Decision> = {}): Decision => ({
  outcome, agreedPrice, clampedToList: false, reasons: [], audit: {}, ...extra,
});

export function decide(policy: PricingPolicy, bid: Bid): Decision {
  const p = full(policy);
  const problems = [...validatePolicy(p), ...validateBid(p, bid)];
  if (problems.length) return D("invalid", null, { reasons: problems });

  if (bid.requiresHostConfirmation) return D("pending_host", Math.min(bid.nightlyBid, p.listPrice), { reasons: ["host_confirmation_required"], clampedToList: bid.nightlyBid > p.listPrice, audit: { policy_version: p.version } });

  if (bid.nightlyBid >= p.listPrice)
    return D("accepted", p.listPrice, { clampedToList: bid.nightlyBid > p.listPrice, audit: { policy_version: p.version, step: "clamp" } });

  const disc = totalDiscountPct(p, bid);
  const fEff = effectiveFloor(p, disc);
  const audit = { policy_version: p.version, discount_pct: disc, effective_floor: fEff };
  const inBand = bid.nightlyBid * 100 >= fEff * (100 - p.bandPct);

  if (bid.nightlyBid >= fEff) {
    if (p.autoAccept) return D("accepted", bid.nightlyBid, { audit });
    return D("pending_host", bid.nightlyBid, { reasons: ["manual_review"], audit });
  }
  if (inBand) {
    if (p.autoCounter && p.autoAccept) return D("countered", Math.min(roundUpTo(fEff, COUNTER_STEP), p.listPrice), { audit });
    return D("pending_host", bid.nightlyBid, { reasons: ["manual_review"], audit });
  }
  if (p.reviewWide && bid.nightlyBid * 100 >= p.listPrice * p.reviewWideMinPctOfList)
    return D("pending_host", bid.nightlyBid, { reasons: ["manual_review_wide"], audit });
  return D("declined", null, { reasons: ["below_acceptable_range"], audit });
}

/** What a guest may see. Never includes floor values or discounts. */
export const guestView = (d: Decision) => ({
  outcome: d.outcome, price_per_night: d.agreedPrice, clamped_to_list: d.clampedToList, reasons: d.reasons,
});
