ALTER TABLE public.listings ADD COLUMN airbnb_room_id text;
CREATE UNIQUE INDEX listings_airbnb_room_id_unique ON public.listings (airbnb_room_id) WHERE airbnb_room_id IS NOT NULL;
ALTER TABLE public.listings ADD CONSTRAINT listings_airbnb_room_id_format CHECK (airbnb_room_id IS NULL OR airbnb_room_id ~ '^[0-9]{1,30}$');
GRANT SELECT (airbnb_room_id) ON public.listings TO anon, authenticated;
COMMENT ON COLUMN public.listings.airbnb_room_id IS 'Airbnb room identifier explicitly linked by the owning StayWize host; scraping does not create bookable listings.';