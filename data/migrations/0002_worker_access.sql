-- Backend-only access; provision the login password separately from migration SQL.
BEGIN;

CREATE ROLE nutriflow_app NOLOGIN NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
GRANT USAGE ON SCHEMA public TO nutriflow_app;
GRANT SELECT, INSERT, UPDATE ON
    public.user_profiles, public.nutrition_goals, public.meal_drafts,
    public.meal_draft_items, public.meals, public.idempotency_keys
    TO nutriflow_app;
GRANT SELECT, INSERT ON public.meal_draft_candidates TO nutriflow_app;
GRANT SELECT, INSERT, DELETE ON public.meal_items TO nutriflow_app;

-- Use the caller's RLS policies, not the privileges of the view owner.
ALTER VIEW public.meal_totals SET (security_invoker = true);
GRANT SELECT ON public.meal_totals TO nutriflow_app;

-- The Worker sets nutriflow.user_id transaction-locally after validating the JWT.
-- Missing context (including the empty setting after commit) reveals no rows.
CREATE POLICY worker_owner ON public.user_profiles TO nutriflow_app
    USING (user_id = nullif(current_setting('nutriflow.user_id', true), '')::uuid);
CREATE POLICY worker_owner ON public.nutrition_goals TO nutriflow_app
    USING (user_id = nullif(current_setting('nutriflow.user_id', true), '')::uuid);
CREATE POLICY worker_owner ON public.meal_drafts TO nutriflow_app
    USING (user_id = nullif(current_setting('nutriflow.user_id', true), '')::uuid);
CREATE POLICY worker_owner ON public.meals TO nutriflow_app
    USING (user_id = nullif(current_setting('nutriflow.user_id', true), '')::uuid);
CREATE POLICY worker_owner ON public.idempotency_keys TO nutriflow_app
    USING (user_id = nullif(current_setting('nutriflow.user_id', true), '')::uuid);

-- Child rows inherit the visibility of their parent (itself subject to RLS).
CREATE POLICY worker_owner ON public.meal_draft_items TO nutriflow_app
    USING (EXISTS (SELECT 1 FROM public.meal_drafts AS d WHERE d.id = meal_draft_items.draft_id));
CREATE POLICY worker_owner ON public.meal_draft_candidates TO nutriflow_app
    USING (EXISTS (SELECT 1 FROM public.meal_draft_items AS i WHERE i.id = meal_draft_candidates.draft_item_id));
CREATE POLICY worker_owner ON public.meal_items TO nutriflow_app
    USING (EXISTS (SELECT 1 FROM public.meals AS m WHERE m.id = meal_items.meal_id));

COMMIT;
