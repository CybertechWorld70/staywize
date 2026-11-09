import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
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
      { name: "description", content: "Log in or sign up to StayWize with a code sent to your phone or email." },
      { property: "og:title", content: "Log in · StayWize" },
      { property: "og:description", content: "Log in or sign up to StayWize with a code sent to your phone or email." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: LoginPage,
});

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function LoginPage() {
  const search = Route.useSearch();
  const nav = useNavigate();
  const [mode, setMode] = useState<"phone" | "email">("phone");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [devCode, setDevCode] = useState<string | undefined>();
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  function finish() {
    const next = search.next && search.next.startsWith("/") && !search.next.startsWith("//") ? search.next : "/";
    const { next: _n, ...rest } = search;
    nav({ to: next, search: next.startsWith("/bid/") ? rest : {} } as never);
  }

  // Someone who opened the email link lands back here already signed in.
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { if (data.session) finish(); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function switchMode(m: "phone" | "email") {
    setMode(m); setSent(false); setCode(""); setDevCode(undefined); setErr("");
  }

  async function goPhone() {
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
    finish();
  }

  async function goEmail() {
    const addr = email.trim().toLowerCase();
    if (!EMAIL_RE.test(addr) || addr.endsWith("@phone.staywize.app")) return setErr("Enter a valid email address.");
    if (!sent) {
      const redirect = `${window.location.origin}/login${search.next ? `?next=${encodeURIComponent(search.next)}` : ""}`;
      const { error } = await supabase.auth.signInWithOtp({
        email: addr,
        options: { shouldCreateUser: true, emailRedirectTo: redirect, data: { name: (name || "Guest").slice(0, 40) } },
      });
      if (error) return setErr(/rate|seconds/i.test(error.message) ? "Please wait a minute before asking for another code." : "We couldn’t send the email. Please try again.");
      setSent(true);
      return;
    }
    const { error } = await supabase.auth.verifyOtp({ email: addr, token: code.trim(), type: "email" });
    if (error) return setErr("That code is wrong or has expired.");
    finish();
  }

  async function go() {
    setErr("");
    setBusy(true);
    try { await (mode === "phone" ? goPhone() : goEmail()); } finally { setBusy(false); }
  }

  const tab = (m: "phone" | "email", label: string) => (
    <button type="button" onClick={() => switchMode(m)} aria-pressed={mode === m}
      className={`h-10 flex-1 rounded-md text-sm font-semibold transition-colors ${mode === m ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>
  );

  return (
    <>
      <h1 className="text-2xl font-bold">Log in or sign up</h1>
      <p className="text-sm text-muted-foreground">We’ll send you a 6-digit code. No password needed.</p>
      <div className="flex gap-1 rounded-lg bg-muted p-1">{tab("phone", "Phone")}{tab("email", "Email")}</div>
      {mode === "phone" ? (
        <>
          <label className={labelCls} htmlFor="ph">Phone number</label>
          <input id="ph" className={fieldCls} inputMode="tel" autoComplete="tel" placeholder="08012345678" value={phone} onChange={(e) => setPhone(e.target.value)} disabled={sent} />
        </>
      ) : (
        <>
          <label className={labelCls} htmlFor="em">Email address</label>
          <input id="em" type="email" className={fieldCls} autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} disabled={sent} />
        </>
      )}
      <label className={labelCls} htmlFor="nm">First name (new accounts)</label>
      <input id="nm" className={fieldCls} autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} disabled={sent && mode === "email"} />
      {sent && (
        <>
          <label className={labelCls} htmlFor="cdv">6-digit code</label>
          <input id="cdv" className={`${fieldCls} h-[52px] text-[22px] font-bold`} inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={(e) => setCode(e.target.value)} />
          {mode === "phone" && devCode && <Notice tone="note">Demo mode: your code is {devCode}. In the live product it arrives by SMS or WhatsApp.</Notice>}
          {mode === "email" && <Notice tone="note">Check your inbox (and spam). Enter the code from the email, or just tap the sign-in link in it.</Notice>}
        </>
      )}
      {err && <Notice tone="error">{err}</Notice>}
      <Button size="block" disabled={busy} onClick={go}>{sent ? "Verify and continue" : "Send code"}</Button>
      {sent && <button type="button" className="text-xs text-muted-foreground underline" onClick={() => switchMode(mode)}>Use a different {mode === "phone" ? "number" : "email"}</button>}
    </>
  );
}
