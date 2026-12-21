-- A3 local preparation only. Not applied to production.
-- Separate aggregate: no references to personal meals, drafts, goals or totals.
BEGIN;
CREATE TABLE public.educational_recipes (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_ref text NOT NULL UNIQUE,
  version integer NOT NULL CHECK (version > 0),
  state jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT education_state_shape CHECK (
    COALESCE(jsonb_typeof(state) = 'object' AND state->>'id' = id::text
    AND state->>'version' = version::text
    AND state->'activity'->>'id' = activity_ref
    AND state ? 'confirmed', false)
  )
);
ALTER TABLE public.educational_recipes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.educational_recipes FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.educational_recipes TO nutriflow_app;
GRANT UPDATE (state, version, updated_at) ON public.educational_recipes TO nutriflow_app;
CREATE POLICY worker_owner ON public.educational_recipes TO nutriflow_app
  USING (user_id = nullif(current_setting('nutriflow.user_id', true), '')::uuid)
  WITH CHECK (user_id = nullif(current_setting('nutriflow.user_id', true), '')::uuid);

CREATE FUNCTION public.protect_educational_confirmation() RETURNS trigger
LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
BEGIN
  IF OLD.state->'confirmed' <> 'null'::jsonb AND
    (NEW.state - ARRAY['version','delivery','feedback','error']) IS DISTINCT FROM
    (OLD.state - ARRAY['version','delivery','feedback','error']) THEN
    RAISE EXCEPTION 'Confirmed educational analysis is immutable' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER educational_confirmation_immutable BEFORE UPDATE ON public.educational_recipes
FOR EACH ROW EXECUTE FUNCTION public.protect_educational_confirmation();
COMMIT;
