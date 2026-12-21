-- A3 isolated development only. No production execution is authorised.
BEGIN;
CREATE TABLE public.educational_partner_grants (
  activity_ref text PRIMARY KEY REFERENCES public.educational_recipes(activity_ref) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  adult_ref text NOT NULL,
  grant_ref text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL
);
ALTER TABLE public.educational_partner_grants ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.educational_partner_grants FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT ON public.educational_partner_grants TO nutriflow_app;
GRANT UPDATE (grant_ref, expires_at) ON public.educational_partner_grants TO nutriflow_app;
CREATE POLICY worker_owner ON public.educational_partner_grants TO nutriflow_app
USING (user_id = nullif(current_setting('nutriflow.user_id', true), '')::uuid)
WITH CHECK (user_id = nullif(current_setting('nutriflow.user_id', true), '')::uuid);

CREATE FUNCTION public.educational_partner_snapshot(p_analysis text, p_grant text)
RETURNS TABLE(state jsonb, grant_ref text, adult_ref text, expires_at timestamptz)
LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  SELECT r.state, g.grant_ref, g.adult_ref, g.expires_at
  FROM public.educational_recipes r JOIN public.educational_partner_grants g
    ON g.activity_ref=r.activity_ref AND g.user_id=r.user_id
  WHERE g.grant_ref=p_grant AND g.expires_at>now()
    AND r.state->'confirmed'->>'id'=p_analysis
    AND r.state->'activity'->>'partnerMode'='real'
    AND r.state->'activity'->>'teacherRef'=g.adult_ref
$$;
REVOKE ALL ON FUNCTION public.educational_partner_snapshot(text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.educational_partner_snapshot(text,text) TO nutriflow_app;
COMMIT;
