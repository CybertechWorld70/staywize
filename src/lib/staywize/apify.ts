import { airbnbDetailsSchema } from "./airbnb";

/** Only display-safe apartment facts are retained; prices, contacts and coordinates are discarded. */
export function normalizeApifyDetails(item: Record<string, unknown>, roomId: string) {
  if (String(item["listingId"] ?? "") !== roomId) return null;
  const parsed = airbnbDetailsSchema.safeParse({
    title: item["name"],
    description: typeof item["description"] === "string" ? item["description"].slice(0, 5000) : "",
    location: typeof item["locationName"] === "string" ? item["locationName"].slice(0, 250) : "",
    guests: item["personCapacity"] ?? null,
    bedrooms: item["bedrooms"] ?? null,
    amenities: Array.isArray(item["amenities"]) ? item["amenities"].filter((a): a is string => typeof a === "string").map(a => a.slice(0, 100)).slice(0, 40) : [],
  });
  return parsed.success ? parsed.data : null;
}