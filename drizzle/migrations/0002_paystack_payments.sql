ALTER TABLE public.payments ADD COLUMN IF NOT EXISTS bid_id integer;
ALTER TABLE public.host_phones ADD COLUMN IF NOT EXISTS recipient_code text;
ALTER TABLE public.host_phones ADD COLUMN IF NOT EXISTS account_name text;