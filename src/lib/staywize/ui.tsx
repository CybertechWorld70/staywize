import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import { fmt } from "./money";

export const N = fmt;

export const MSG = {
  below_minimum_booking_value: "Bookings must be at least ₦100,000 in total. Add a night or raise your price.",
  dates_unavailable: "Those dates were just taken. Try other dates.",
  bid_limit: "You have reached today’s bid limit for this stay. Try other dates or stays, or come back tomorrow.",
  otp_wrong: "That code isn’t right. Try again.",
  otp_expired: "That code has expired. Request a new one.",
  wait: "Please wait a minute before asking for another code.",
  invalid_phone: "Enter a valid phone number, for example 08012345678.",
  payment_failed: "Your payment didn’t go through. Try again or choose another method. If money was taken, it returns to you automatically.",
  hold_ended: "Your price hold has ended. You can bid again if the dates are still free.",
  stay_length_not_allowed: "This stay length isn’t allowed for this listing.",
  guests_over_capacity: "That is more guests than this place sleeps.",
  check_in_in_past: "Check-in can’t be in the past.",
  invalid_dates: "Check-out must be after check-in.",
  bidding_paused: "This host has paused bidding. You can still book at the list price later.",
  rebid_not_allowed: "You can only raise your price once, and it must be higher than your last one.",
  invalid_counter: "Your counter must be above the guest’s bid and no higher than your list price.",
  listing_price_below_floor: "Your nightly price can’t be lower than your minimum accepted price.",
  listing_update_failed: "Your apartment details could not be saved. Please try again.",
  listing_not_found: "This apartment could not be found in your listings.",
  messaging_unavailable: "We couldn’t send your code right now. Please try again in a few minutes.",
  payment_unavailable: "Payments are unavailable right now. Please try again shortly.",
  signin_failed: "We couldn’t sign you in. Please try again.",
} as Record<string, string> & { invalid_dates: string; below_minimum_booking_value: string };
export const errMsg = (r: { error: string; reasons?: string[] | undefined }) =>
  (r.reasons?.[0] && MSG[r.reasons[0]]) || MSG[r.error] || "Something went wrong. Please try again.";

export const CANCEL: Record<string, string> = {
  flexible: "Flexible: full refund up to 2 days before check-in.",
  moderate: "Moderate: full refund up to 5 days before check-in; 50% up to 2 days before.",
  strict: "Strict: 50% refund up to 7 days before check-in.",
};

export const daysFromNow = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString().slice(0, 10);
};

const PILL = {
  ok: "bg-success-soft text-success",
  wn: "bg-warning-soft text-warning",
  in: "bg-info-soft text-info",
  ng: "bg-muted text-muted-foreground",
} as const;
export function Pill({ kind, icon, children }: { kind: keyof typeof PILL; icon: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold", PILL[kind])}>
      <span aria-hidden>{icon}</span>
      {children}
    </span>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("flex flex-col gap-2 rounded-xl border bg-card p-4", className)}>{children}</div>;
}
export function Row({ a, b, className }: { a: ReactNode; b: ReactNode; className?: string }) {
  return (
    <div className={cn("tabular flex items-center justify-between gap-2", className)}>
      <span>{a}</span>
      <span>{b}</span>
    </div>
  );
}
export function Tile({ children }: { children: ReactNode }) {
  return <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2.5">{children}</div>;
}
export function Notice({ tone, children }: { tone: "error" | "note"; children: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : undefined}
      className={cn("rounded-lg px-3 py-2.5 text-sm", tone === "error" ? "bg-destructive-soft text-destructive" : "bg-warning-soft text-warning")}>
      {children}
    </div>
  );
}
export function Breakdown({ v }: { v: { nights: number; nightly: number; cleaning: number; total: number } }) {
  return (
    <Card>
      <Row a={`${v.nights} nights × ${N(v.nightly)}`} b={N(v.nights * v.nightly)} />
      <Row a="Cleaning fee (set by host)" b={N(v.cleaning)} />
      <hr />
      <Row a={<b>Total</b>} b={<b>{N(v.total)}</b>} />
    </Card>
  );
}

function fmtLeft(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h} h ${String(m).padStart(2, "0")} min` : `${String(m).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}
export function Countdown({ end }: { end: number }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return <b>…</b>;
  return <b className="tabular">{end - now > 0 ? fmtLeft(end - now) : "Expired"}</b>;
}

export const fieldCls = "h-12 w-full min-w-0 rounded-lg border-[1.5px] border-input bg-background px-3 text-base";
export const labelCls = "text-xs text-muted-foreground";
