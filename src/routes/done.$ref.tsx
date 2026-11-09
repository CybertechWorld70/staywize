import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { buttonVariants } from "@/components/ui/button";
import { listBookings } from "@/lib/staywize/api.functions";
import { useAuth } from "@/lib/staywize/auth";
import { Card, N, Pill, Row } from "@/lib/staywize/ui";

export const Route = createFileRoute("/done/$ref")({
  head: () => ({
    meta: [
      { title: "You’re booked · StayWize" },
      { name: "description", content: "Your StayWize booking is confirmed." },
      { property: "og:title", content: "You’re booked · StayWize" },
      { property: "og:description", content: "Your StayWize booking is confirmed." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DonePage,
});

function DonePage() {
  const { ref } = Route.useParams();
  const { signedIn } = useAuth();
  const q = useQuery({ queryKey: ["bookings"], queryFn: () => listBookings(), enabled: signedIn });
  const k = q.data?.find((x) => x.ref === ref);
  return (
    <>
      <h1 className="text-2xl font-bold">You’re booked</h1>
      <p><Pill kind="ok" icon="✓">Confirmed</Pill></p>
      <p>Booking reference <b>{ref}</b>. The address and host phone number are now in your booking.</p>
      {k && (
        <Card>
          <b>{k.title}</b>
          <span className="text-xs text-muted-foreground">{k.check_in} to {k.check_out} · {k.nights} nights</span>
          <Row a="Paid" b={N(k.total + k.intl_fee)} />
        </Card>
      )}
      <Link to="/trips" className={buttonVariants({ size: "block" })}>Go to my trips</Link>
    </>
  );
}
