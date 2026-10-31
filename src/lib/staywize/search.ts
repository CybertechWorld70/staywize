import { z } from "zod";
import { daysFromNow } from "./ui";

const iso = /^\d{4}-\d{2}-\d{2}$/;
/** Trip search kept in the URL so it survives navigation between pages. */
export const tripSearch = z.object({
  city: z.string().optional().catch(undefined),
  ci: z.string().regex(iso).optional().catch(undefined),
  co: z.string().regex(iso).optional().catch(undefined),
  g: z.number().int().min(1).max(12).optional().catch(undefined),
});
export type TripSearch = z.infer<typeof tripSearch>;
export const withDefaults = (s: TripSearch) => ({ city: s.city ?? "", ci: s.ci ?? daysFromNow(21), co: s.co ?? daysFromNow(24), g: s.g ?? 2 });
