import { describe, expect, it } from "vitest";
import { normalizeApifyDetails } from "./apify";

describe("Apify apartment import", () => {
  it("retains only apartment facts and never external booking prices or host contacts", () => {
    expect(normalizeApifyDetails({ listingId: "123", name: "Lagos apartment", personCapacity: 6, bedrooms: 3, description: null, amenities: ["Kitchen", "Wifi"], price: 50, host: { phone: "secret" } }, "123")).toEqual({ title: "Lagos apartment", description: "", location: "", guests: 6, bedrooms: 3, amenities: ["Kitchen", "Wifi"] });
  });
  it("rejects results for a different room", () => {
    expect(normalizeApifyDetails({ listingId: "456", name: "Other apartment" }, "123")).toBeNull();
  });
});