import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowUpRight, Compass, Home, LogOut, MessagesSquare, Search, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { signOut, useAuth } from "@/lib/staywize/auth";

function Brand() {
  return (
    <Link to="/" aria-label="StayWize home" className="flex items-center gap-2 text-primary">
      <Compass className="size-7" strokeWidth={2.2} />
      <span className="font-display text-[28px] font-bold leading-none tracking-tight">staywize.</span>
    </Link>
  );
}

const navCls = "flex min-h-11 items-center gap-3 rounded-lg px-3 text-[15px] text-foreground/80 transition-colors hover:bg-primary-soft hover:text-primary [&.active]:bg-primary-soft [&.active]:font-semibold [&.active]:text-primary";

function SideNav() {
  const { signedIn, user } = useAuth();
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      <p className="mb-2 px-3 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">Your next getaway</p>
      <Link to="/" className={navCls} activeOptions={{ exact: true }}><Search className="size-4" />Find stays</Link>
      <Link to={signedIn ? "/trips" : "/login"} className={navCls}><MessagesSquare className="size-4" />My trips & offers</Link>
      {user?.is_host && <Link to="/host" className={navCls}><Home className="size-4" />Host dashboard</Link>}
      <Link to={signedIn ? "/trips" : "/login"} className={navCls}><UserRound className="size-4" />My account</Link>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { signedIn, user } = useAuth();
  const nav = useNavigate();
  const name = user?.name || "Guest traveller";
  return (
    <div className="min-h-dvh bg-background lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="hidden border-r bg-canvas lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:gap-10 lg:px-5 lg:py-8">
        <Brand />
        <SideNav />
        <div className="mt-auto flex flex-col gap-4">
          <div className="rounded-xl bg-primary-soft p-4">
            <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.16em] text-primary"><span className="size-1.5 rounded-full bg-primary" />Pilot</p>
            <p className="mt-2 text-xs text-muted-foreground">Good stays. Thoughtful offers.</p>
          </div>
          <div className="flex items-center gap-3 border-t pt-4">
            <span className="grid size-9 place-items-center rounded-full bg-primary-soft text-sm font-semibold text-primary">{name[0]}</span>
            <span className="min-w-0"><b className="block truncate text-sm">{name}</b><span className="text-xs text-muted-foreground">Make yourself at home</span></span>
          </div>
        </div>
      </aside>
      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b bg-background/95 px-4 py-3 backdrop-blur lg:px-10 lg:py-5">
          <div className="lg:hidden"><Brand /></div>
          <p className="hidden text-sm text-muted-foreground lg:block">A little flexibility. A better stay.</p>
          <div className="flex items-center gap-2">
            <span className="hidden rounded-md bg-primary-soft px-2 py-1 text-[11px] font-semibold text-primary sm:inline">Pilot</span>
            {user?.is_host && <Link to="/host" className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-primary lg:hidden">Host</Link>}
            {signedIn && <Link to="/trips" className="inline-flex min-h-10 items-center px-2 text-sm font-semibold text-primary lg:hidden">Trips</Link>}
            {signedIn ? (
              <button className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium hover:bg-muted"
                onClick={async () => { await signOut(); nav({ to: "/" }); }}>Log out <LogOut className="size-4" /></button>
            ) : (
              <Link to="/login" className="inline-flex min-h-10 items-center gap-2 rounded-lg border px-4 text-sm font-medium hover:bg-muted">Sign in <ArrowUpRight className="size-4" /></Link>
            )}
          </div>
        </header>
        <main className="mx-auto flex w-full max-w-[1180px] flex-col gap-4 px-4 py-8 lg:px-12 lg:py-12">{children}</main>
      </div>
    </div>
  );
}

/** Narrow column for task pages (bid, pay, login) so forms stay easy to read. */
export function Narrow({ children }: { children: ReactNode }) {
  return <div className="mx-auto flex w-full max-w-[560px] flex-col gap-3">{children}</div>;
}
