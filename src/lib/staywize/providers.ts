// Thin adapters for Paystack (payments), Termii (SMS) and WhatsApp Cloud API (login codes).
// Server-only: read keys from process.env inside handlers. Built against provider docs; not yet tested live.
export class ProviderError extends Error {
  constructor(message: string, public status = 0) { super(message); }
}

async function call(method: string, url: string, headers: Record<string, string>, json?: unknown) {
  const r = await fetch(url, { method, headers: { "Content-Type": "application/json", ...headers }, body: json ? JSON.stringify(json) : undefined });
  let body: any = {};
  try { body = await r.json(); } catch { /* empty body */ }
  return { status: r.status, body };
}

export function paystack() {
  const secret = process.env["PAYSTACK_SECRET_KEY"];
  if (!secret) return null;
  const api = async (method: string, path: string, json?: unknown) => {
    const { status, body } = await call(method, "https://api.paystack.co" + path, { Authorization: "Bearer " + secret }, json);
    if (status >= 400 || !body.status) throw new ProviderError(body.message ?? "paystack error", status);
    return body.data;
  };
  return {
    secret,
    initialize: (email: string, amount: number, reference: string, callback_url: string, channels: string[], metadata: object) =>
      api("POST", "/transaction/initialize", { email, amount, currency: "NGN", reference, callback_url, channels, metadata }) as Promise<{ authorization_url: string }>,
    verify: (ref: string) => api("GET", "/transaction/verify/" + encodeURIComponent(ref)) as Promise<{ status: string; amount: number; currency?: string }>,
    refund: (ref: string) => api("POST", "/refund", { transaction: ref }),
    transfer: (amount: number, recipient: string, reference: string, reason: string) =>
      api("POST", "/transfer", { source: "balance", amount, recipient, reference, reason }),
  };
}

/** Paystack signs the raw webhook body with HMAC-SHA512 using the secret key (x-paystack-signature). */
export async function validPaystackSignature(secret: string, raw: string, sig: string) {
  if (!sig) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-512" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (hex.length !== sig.length) return false;
  let d = 0;
  for (let i = 0; i < hex.length; i++) d |= hex.charCodeAt(i) ^ sig.charCodeAt(i);
  return d === 0;
}

export async function sendSms(phone: string, text: string) {
  const key = process.env["TERMII_API_KEY"];
  if (!key) return false;
  const base = process.env["TERMII_BASE_URL"] || "https://api.ng.termii.com";
  const { status, body } = await call("POST", base + "/api/sms/send", {}, {
    to: phone.replace(/^\+/, ""), from: process.env["TERMII_SENDER_ID"] || "StayWize", sms: text, type: "plain",
    channel: process.env["TERMII_CHANNEL"] || "dnd", api_key: key,
  });
  if (status >= 400 || body.error) throw new ProviderError(String(body.message ?? "sms failed"), status);
  return true;
}

export async function sendWhatsAppOtp(phone: string, code: string) {
  const token = process.env["WHATSAPP_TOKEN"], pid = process.env["WHATSAPP_PHONE_ID"];
  if (!token || !pid) return false;
  const { status, body } = await call("POST", `https://graph.facebook.com/v20.0/${pid}/messages`, { Authorization: "Bearer " + token }, {
    messaging_product: "whatsapp", to: phone.replace(/^\+/, ""), type: "template",
    template: { name: process.env["WHATSAPP_OTP_TEMPLATE"] || "staywize_otp", language: { code: "en" }, components: [
      { type: "body", parameters: [{ type: "text", text: code }] },
      { type: "button", sub_type: "url", index: "0", parameters: [{ type: "text", text: code }] }] },
  });
  if (status >= 400 || body.error) throw new ProviderError(String(body.error?.message ?? "whatsapp failed"), status);
  return true;
}
