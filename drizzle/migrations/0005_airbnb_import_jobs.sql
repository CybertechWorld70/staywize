CREATE TABLE public.airbnb_import_jobs (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL, url text NOT NULL, run_id text, dataset_id text, status text NOT NULL DEFAULT 'starting', details jsonb, error_message text, created_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.airbnb_import_jobs TO service_role;
ALTER TABLE public.airbnb_import_jobs ENABLE ROW LEVEL SECURITY;
CREATE INDEX airbnb_import_jobs_owner_url ON public.airbnb_import_jobs(user_id,url,created_at DESC);
COMMENT ON TABLE public.airbnb_import_jobs IS 'Private per-user Apify import state; verified server callers only. Poll an existing run, never restart on a page refresh.';