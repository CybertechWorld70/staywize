/** Poll only an active user request; never restart an Actor or replay an AI generation. */
export async function waitForApartment<T extends { ok: boolean }>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const value = await call();
    if (!("pending" in value) || value.pending !== true || attempt >= 35) return value;
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
}