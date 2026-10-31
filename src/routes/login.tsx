import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { requestCode, verifyCode } from "@/lib/staywize/api.functions";
import { tripSearch } from "@/lib/staywize/search";
import { errMsg, fieldCls, labelCls, Notice } from "@/lib/staywize/ui";

export const Route = createFileRoute("/login")({
  validateSearch: tripSearch.extend({ next: z.string().optional().catch(undefined), price: z.number().int().optional().catch(undefined) }),
  head: () => ({
    meta: [
      { title: "Log in · StayWize" },
      { name: "description", content: "Log in or sign up to StayWize with your phone number." },
      { property: "og:title", content: "Log in · StayWize" },
      { property: "og:description", content: "Log in or sign up to StayWize with your phone number." },
    ],
  }),
  component: LoginPage,
});

function LoginPage() {
  const search = Route.useSearch();
  const nav = useNavigate();
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | undefined>();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function go() {
    setErr("");
    setBusy(true);
    try {
      if (!sent) {
        const r = await requestCode({ data: { phone } });
        if (!r.ok) return setErr(errMsg(r));
        setSent(true);
        setDevCode(r.dev_code);
        setCode(r.dev_code ?? "");
        return;
      }
      const r = await verifyCode({ data: { phone, code, name } });
      if (!r.ok) return setErr(errMsg(r));
      const { error } = await supabase.auth.verifyOtp({ token_hash: r.token_hash, type: "magiclink" });
      if (error) return setErr(errMsg({ error: "signin_failed" }));
      const next = search.next && search.next.startsWith("/") && !search.next.startsWith("//") ? search.next : "/";
      const { next: _n, ...rest } = search;
      nav({ to: next, search: next.startsWith("/bid/") ? rest : {} } as never);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold">Log in or sign up</h1>
      <p className="text-sm text-muted-foreground">We’ll send a 6-digit code to your phone.</p>
      <label className={labelCls} htmlFor="ph">Phone number</label>
      <input id="ph" className={fieldCls} inputMode="tel" autoComplete="tel" placeholder="08012345678" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={sent} />
      <label className={labelCls} htmlFor="nm">First name (new accounts)</label>
      <input id="nm" className={fieldCls} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} />
      {sent && (
        <>
          <label className={labelCls} htmlFor="cdv">6-digit code</label>
          <input id="cdv" className={`${fieldCls} h-[52px] text-[22px] font-bold`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} />
          {devCode && <Notice tone="note">Demo mode: your code is {devCode}. In the live product it arrives by SMS or WhatsApp.</Notice>}
        </>
      )}
      {err && <Notice tone="error">{err}</Notice>}
      <Button size="block" disabled={busy} onClick={go}>{sent ? "Verify and continue" : "Send code"}</Button>
    </>
  );
}
