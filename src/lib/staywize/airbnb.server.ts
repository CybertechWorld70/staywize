import { airbnbDetailsSchema } from "./airbnb";

export async function fetchAirbnbDetails(url: string, gatewayKey: string, connectionKey: string) {
  const response = await fetch("https://connector-gateway.lovable.dev/firecrawl/v2/scrape", {
    method: "POST",
    signal: AbortSignal.timeout(55000),
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${gatewayKey}`, "X-Connection-Api-Key": connectionKey },
    body: JSON.stringify({ url, onlyMainContent: true, timeout: 45000, formats: [{ type: "json", prompt: "Extract only apartment details explicitly visible on this Airbnb room page: title, description, location, guests, bedrooms, amenities. Do not invent missing values. If the page is unavailable, blocked, a login page or not an apartment, omit title. Do not extract prices, availability, host contact information or reviews.", schema: { type: "object", properties: { title: { type: "string" }, description: { type: "string" }, location: { type: "string" }, guests: { type: ["integer", "null"] }, bedrooms: { type: ["integer", "null"] }, amenities: { type: "array", items: { type: "string" } } } } }] }),
  });
  if (!response.ok) {
    const body = await response.text();
    console.error(`Airbnb detail provider failed [${response.status}]: ${body}`);
    return { ok: false as const, status: response.status, error: "Airbnb details are unavailable right now. Please try again later." };
  }
  const payload = await response.json() as { success?: boolean; error?: string; json?: unknown; data?: { json?: unknown; metadata?: { statusCode?: number } }; metadata?: { statusCode?: number } };
  const status = payload.data?.metadata?.statusCode ?? payload.metadata?.statusCode;
  if (payload.success === false || (status && status >= 400)) {
    console.error("Airbnb detail provider returned an unavailable page", payload.error, status);
    return { ok: false as const, error: "Airbnb did not make this apartment’s details available. Try another full listing link." };
  }
  const parsed = airbnbDetailsSchema.safeParse(payload.data?.json ?? payload.json);
  if (!parsed.success) return { ok: false as const, error: "We couldn’t read apartment details from this link. Try another full Airbnb listing link." };
  return { ok: true as const, details: parsed.data };
}