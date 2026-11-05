import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { validPaystackSignature } from "./providers";

describe("Paystack webhook signature", () => {
  const body = '{"event":"charge.success","data":{"reference":"sw_1"}}';
  const good = createHmac("sha512", "sk_test").update(body).digest("hex");
  it("accepts a body signed with the secret key", async () => {
    expect(await validPaystackSignature("sk_test", body, good)).toBe(true);
  });
  it("rejects a wrong or missing signature", async () => {
    expect(await validPaystackSignature("sk_other", body, good)).toBe(false);
    expect(await validPaystackSignature("sk_test", body, "")).toBe(false);
  });
});
