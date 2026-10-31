// Money helpers. Integer kobo only (1 naira = 100 kobo); no fractional maths.
// Display amounts are whole naira, so computed fees round half up to the nearest naira.
export const KOBO = 100;
export const SUCCESS_FEE_PCT = 8; // 8% of nightly subtotal, charged to the host only
export const INTL_CARD_TENTHS_PCT = 39; // 3.9%
export const INTL_CARD_FLAT = 100 * KOBO; // plus ₦100

const floorDiv = (a: number, b: number) => Math.floor(a / b);

export const naira = (n: number) => n * KOBO;

export function fmt(kobo: number): string {
  const sign = kobo < 0 ? "-" : "";
  const whole = floorDiv(Math.abs(kobo), KOBO);
  return `${sign}\u20a6${whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")}`;
}

export const roundNairaHalfUp = (kobo: number) => floorDiv(kobo + 50, 100) * 100;
export const roundUpTo = (value: number, step: number) => -floorDiv(-value, step) * step;

export type Breakdown = {
  nights: number;
  nightlyPrice: number;
  nightlySubtotal: number;
  cleaningFee: number;
  extraFees: number;
  guestTotal: number;
  successFee: number;
  hostPayout: number;
};

export function breakdown(nights: number, nightlyPrice: number, cleaningFee = 0, extraFees = 0): Breakdown {
  if (nights < 1 || nightlyPrice < 0) throw new Error("nights must be at least 1 and the price cannot be negative");
  const subtotal = nights * nightlyPrice;
  const fee = roundNairaHalfUp(floorDiv(subtotal * SUCCESS_FEE_PCT + 50, 100));
  const total = subtotal + cleaningFee + extraFees;
  return { nights, nightlyPrice, nightlySubtotal: subtotal, cleaningFee, extraFees, guestTotal: total, successFee: fee, hostPayout: total - fee };
}

export const intlCardFee = (guestTotal: number) =>
  roundNairaHalfUp(floorDiv(guestTotal * INTL_CARD_TENTHS_PCT + 500, 1000) + INTL_CARD_FLAT);
