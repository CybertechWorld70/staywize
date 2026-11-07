import p1 from "@/assets/listing-1.jpg";
import p2 from "@/assets/listing-2.jpg";
import p3 from "@/assets/listing-3.jpg";
import p4 from "@/assets/listing-4.jpg";

// Illustrative photos for the demo listings, keyed by listing id.
const PHOTOS: Record<number, string> = { 1: p1, 2: p2, 3: p3, 4: p4 };

export function ListingPhoto({ id, title, className }: { id: number; title: string; className: string }) {
  const src = PHOTOS[id];
  if (!src) return <div className={`photo-tile grid place-items-center text-xs text-muted-foreground ${className}`} role="img" aria-label="Photo placeholder">Photo coming soon</div>;
  return <img src={src} alt={title} width={1024} height={768} loading="lazy" className={`object-cover ${className}`} />;
}
