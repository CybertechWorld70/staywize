<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## StayWize rules
- Pricing decisions and money maths live only in src/lib/staywize/rules.ts and money.ts (pure, integer kobo); keep src/lib/staywize/staywize.test.ts passing — they encode the product rules.
- Bids, bookings, ledger and floors live in private tables reached only through src/lib/staywize/api.functions.ts, which verifies the caller first — so floors never leak to guests.
- Phone-code sign-in maps each phone to an internal Cloud account; host status comes from the host_phones table, never from client input.
- Payment/SMS/WhatsApp provider calls live only in src/lib/staywize/providers.ts and switch on from server env keys; demo mode stays on until DEV_OTP=0 / SIMULATED_PAYMENTS=0, so nothing goes live by accident.
- Email-code sign-in uses Cloud auth OTP; getMe creates the guest profile with an "email:<addr>" id so it can never match host_phones (hosts stay phone-only).
- Airbnb previews use authenticated Firecrawl calls with canonical allowlisted room URLs; only an owning host's explicit room association can resolve to an existing live StayWize listing, so external details never establish booking inventory or prices.
- Airbnb-linked listings require explicit host review through the existing bid/hold flow; enforce this in the rules engine and server, not guest input, to prevent bypassing confirmation.
- AI descriptions use server-only Responses helpers and fetched details, with host ownership verified in api.functions.ts; drafts never alter links or listing copy until the host saves, and durable provider denials stop new calls.
- Airbnb detail imports use the connected Apify URL-details Actor when configured, otherwise Firecrawl; private per-user jobs cache safe facts and poll existing runs so refreshes never restart paid fetches. Never fall back after a provider denial or failure.
- Host dashboard listing controls live in `src/components/HostListingManager.tsx`; every write stays in `api.functions.ts` and rechecks the verified host’s listing ownership.
