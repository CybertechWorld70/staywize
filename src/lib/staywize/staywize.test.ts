import { describe, expect, it } from "vitest";
import { breakdown, fmt, intlCardFee, naira, roundUpTo } from "./money";
import { decide, guestView, isHostListPriceAllowed, type Bid, type PricingPolicy } from "./rules";

const TODAY = "2026-10-28";
const bid = (price: number, nights = 3, kw: Partial<Bid> = {}): Bid => ({
  nightlyBid: naira(price), checkIn: "2026-11-20", checkOut: `2026-11-${20 + nights}`, guests: 2, capacity: 4, today: TODAY, ...kw,
});
const PRD: PricingPolicy = { listPrice: naira(120_000), floor: naira(90_000) };
const SAMPLE: PricingPolicy = { listPrice: naira(139_000), floor: naira(111_200) };

describe("money", () => {
  it("PRD payout example", () => {
    const b = breakdown(3, naira(122_320), naira(15_000));
    expect([b.nightlySubtotal, b.successFee, b.guestTotal, b.hostPayout]).toEqual([naira(366_960), naira(29_357), naira(381_960), naira(352_603)]);
  });
  it("host bid card example", () => {
    const b = breakdown(3, naira(98_000), naira(15_000));
    expect([b.successFee, b.hostPayout]).toEqual([naira(23_520), naira(285_480)]);
  });
  it("per-night payouts", () => {
    for (const [p, out] of [[132_050, 121_486], [118_150, 108_698], [111_500, 102_580]] as const) expect(breakdown(1, naira(p)).hostPayout).toBe(naira(out));
  });
  it("checkout total and international card fee", () => {
    const b = breakdown(3, naira(111_500), naira(15_000));
    expect(b.guestTotal).toBe(naira(349_500));
    expect(intlCardFee(b.guestTotal)).toBe(naira(13_731));
  });
  it("round up and format", () => {
    expect(roundUpTo(naira(111_200), naira(500))).toBe(naira(111_500));
    expect(roundUpTo(naira(111_500), naira(500))).toBe(naira(111_500));
    expect(fmt(naira(122_320))).toBe("₦122,320");
  });
  it("rejects zero nights", () => expect(() => breakdown(0, naira(100_000))).toThrow());
});

describe("rules", () => {
  it("keeps host list prices at or above the configured minimum", () => {
    expect(isHostListPriceAllowed(naira(120_000), naira(120_000))).toBe(true);
    expect(isHostListPriceAllowed(naira(119_999), naira(120_000))).toBe(false);
  });
  it("keeps host list prices at or above the platform minimum", () => {
    expect(isHostListPriceAllowed(naira(20_000), 0)).toBe(true);
    expect(isHostListPriceAllowed(naira(19_999), 0)).toBe(false);
  });
  it("Airbnb-linked stays wait for host confirmation even at list price", () => {
    const d = decide(PRD, bid(120_000, 3, { requiresHostConfirmation: true }));
    expect([d.outcome, d.agreedPrice]).toEqual(["pending_host", naira(120_000)]);
  });
  it("host confirmation cannot override unavailable dates", () => {
    expect(decide(PRD, bid(120_000, 3, { requiresHostConfirmation: true, datesAvailable: false })).reasons).toContain("dates_unavailable");
  });
  it("PRD 6.3 table", () => {
    const cases: [number, number, string, number | null][] = [
      [3, 95_000, "accepted", 95_000], [3, 85_000, "countered", 90_000], [3, 60_000, "declined", null],
      [7, 86_000, "accepted", 86_000], [7, 80_000, "countered", 85_500],
    ];
    for (const [n, p, o, a] of cases) {
      const d = decide(PRD, bid(p, n));
      expect([d.outcome, d.agreedPrice]).toEqual([o, a === null ? null : naira(a)]);
    }
  });
  it("minimum booking value ₦100,000", () => expect(decide(PRD, bid(40_000, 2)).reasons).toContain("below_minimum_booking_value"));
  it("sample deal boundaries", () => {
    const wide = { ...SAMPLE, reviewWide: true };
    expect(decide(SAMPLE, bid(111_200)).outcome).toBe("accepted");
    const d = decide(SAMPLE, bid(105_000));
    expect([d.outcome, d.agreedPrice]).toEqual(["countered", naira(111_500)]);
    expect(decide(SAMPLE, bid(100_080)).outcome).toBe("countered");
    expect(decide(SAMPLE, bid(100_079)).outcome).toBe("declined");
    expect(decide(wide, bid(100_079)).outcome).toBe("pending_host");
    expect(decide(wide, bid(97_300)).outcome).toBe("pending_host");
    expect(decide(wide, bid(97_299)).outcome).toBe("declined");
  });
  it("clamps bids above list", () => {
    const d = decide(SAMPLE, bid(150_000));
    expect([d.outcome, d.agreedPrice, d.clampedToList]).toEqual(["accepted", naira(139_000), true]);
  });
  it("counter never exceeds list", () => {
    const p = { listPrice: naira(100_000), floor: naira(99_800), bandPct: 20 };
    const d = decide(p, bid(90_000));
    expect(d.outcome).toBe("countered");
    expect(d.agreedPrice!).toBeLessThanOrEqual(p.listPrice);
  });
  it("last-minute discount lowers floor", () => {
    expect(decide(PRD, { ...bid(86_000), checkIn: "2026-10-30", checkOut: "2026-11-02" }).outcome).toBe("accepted");
    expect(decide(PRD, bid(84_000)).outcome).toBe("countered");
  });
  it("gap night only for short stays", () => {
    const p = { listPrice: naira(120_000), floor: naira(100_000), gapNightPct: 10, bandPct: 0 };
    expect(decide(p, bid(90_000, 2, { isGapNight: true })).outcome).toBe("accepted");
    expect(decide(p, bid(90_000, 2)).outcome).toBe("declined");
  });
  it("combined reduction cap 30%", () => {
    const p: PricingPolicy = { listPrice: naira(200_000), floor: naira(100_000), bandPct: 0, capPct: 30, losDiscounts: [[7, 20]], lastMinutePct: 20, lastMinuteDays: 60 };
    const d = decide(p, bid(70_000, 7));
    expect([d.audit["discount_pct"], d.outcome]).toEqual([30, "accepted"]);
    expect(decide(p, bid(69_900, 7)).outcome).toBe("declined");
  });
  it("auto-accept off sends to host", () => {
    const p = { ...SAMPLE, autoAccept: false };
    expect(decide(p, bid(115_000)).outcome).toBe("pending_host");
    expect(decide(p, bid(105_000)).outcome).toBe("pending_host");
    expect(decide(p, bid(90_000)).outcome).toBe("declined");
  });
  it("validation failures", () => {
    expect(decide({ ...SAMPLE, paused: true }, bid(120_000)).reasons).toContain("bidding_paused");
    expect(decide({ ...SAMPLE, minStay: 4 }, bid(120_000)).reasons).toContain("stay_length_not_allowed");
    expect(decide({ ...SAMPLE, blackout: [["2026-11-21", "2026-11-22"]] }, bid(120_000)).reasons).toContain("blackout_dates");
    expect(decide(SAMPLE, bid(120_000, 3, { datesAvailable: false })).reasons).toContain("dates_unavailable");
    expect(decide(SAMPLE, bid(120_000, 3, { guests: 6 })).reasons).toContain("guests_over_capacity");
    expect(decide(SAMPLE, { ...bid(120_000), checkIn: "2026-10-01", checkOut: "2026-10-04" }).reasons).toContain("check_in_in_past");
    expect(decide({ ...SAMPLE, blackout: [["2026-11-23", "2026-11-25"]] }, bid(120_000)).reasons).not.toContain("blackout_dates");
    expect(decide({ listPrice: naira(100_000), floor: naira(120_000) }, bid(100_000)).reasons).toContain("floor_above_list");
  });
  it("guest view never leaks the floor", () => {
    const t = JSON.stringify(guestView(decide(SAMPLE, bid(105_000))));
    for (const s of [String(naira(111_200)), "effective_floor", "discount"]) expect(t).not.toContain(s);
  });
});
