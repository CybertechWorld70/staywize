import { z } from "zod";

/** Only canonical room pages are fetchable; tracking and trip parameters never reach the provider. */
export function parseAirbnbLink(value: string) {
  try {
    const url = new URL(value.trim());
    const host = url.hostname.replace(/^www\./, "");
    if (url.protocol !== "https:" || url.username || url.password || url.port || !["airbnb.com", "airbnb.co.uk", "airbnb.ca", "airbnb.com.au", "airbnb.ie"].includes(host)) return null;
    const match = /^\/rooms\/(\d{1,30})\/?$/.exec(url.pathname);
    if (!match?.[1]) return null;
    return { roomId: match[1], url: `https://www.airbnb.com/rooms/${match[1]}` };
  } catch { return null; }
}

export const airbnbDetailsSchema = z.object({
  title: z.string().min(3).max(250),
  description: z.string().max(5000).optional().default(""),
  location: z.string().max(250).optional().default(""),
  guests: z.number().int().min(1).max(100).nullable().optional(),
  bedrooms: z.number().int().min(0).max(100).nullable().optional(),
  amenities: z.array(z.string().max(100)).max(40).optional().default([]),
});

export function linkedLiveListing<T extends { status: string; airbnb_room_id: string | null }>(roomId: string, listing: T | null) {
  return listing?.status === "live" && listing.airbnb_room_id === roomId ? listing : null;
}