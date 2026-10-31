import { Link, useNavigate } from "@tanstack/react-router";
import logo from "@/assets/staywize-logo.svg?raw";
import { signOut, useAuth } from "@/lib/staywize/auth";

const linkCls = "inline-flex min-h-11 items-center px-2 text-sm font-semibold text-primary";

export function AppHeader() {
  const { signedIn, user } = useAuth();
  const nav = useNavigate();
  return (
    <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-background px-4 py-2.5">
      <Link to="/" aria-label="StayWize home" className="block h-[26px] w-auto text-primary [&_svg]:h-[26px] [&_svg]:w-auto"
        dangerouslySetInnerHTML={{ __html: logo }} />
      <nav aria-label="Main" className="flex flex-wrap justify-end gap-1">
        <Link to="/" className={linkCls}>Stays</Link>
        {signedIn && <Link to="/trips" className={linkCls}>Trips</Link>}
        {user?.is_host && <Link to="/host" className={linkCls}>Host</Link>}
        {signedIn ? (
          <button className={linkCls} onClick={async () => { await signOut(); nav({ to: "/" }); }}>Log out</button>
        ) : (
          <Link to="/login" className={linkCls}>Log in</Link>
        )}
      </nav>
    </header>
  );
}
