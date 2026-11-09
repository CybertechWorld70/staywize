ALTER TABLE public.bids ADD COLUMN requires_host_confirmation boolean NOT NULL DEFAULT false;
CREATE TABLE public.ai_feature_state (feature text PRIMARY KEY, status integer NOT NULL, message text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now());
GRANT ALL ON public.ai_feature_state TO service_role;
ALTER TABLE public.ai_feature_state ENABLE ROW LEVEL SECURITY;
COMMENT ON TABLE public.ai_feature_state IS 'Private durable AI access blocks; read only by verified host server handlers. Provider denials must be cleared only after access is restored.';