-- Run after bootstrap and all migrations on a disposable PostgreSQL instance.
BEGIN;
INSERT INTO auth.users (id, email) VALUES
    ('00000000-0000-4000-8000-000000000001', 'alpha@example.test'),
    ('00000000-0000-4000-8000-000000000002', 'bravo@example.test');
INSERT INTO public.user_profiles (user_id, focus)
SELECT id, 'wellness' FROM auth.users;
INSERT INTO public.nutrition_goals (user_id, calories_kcal, effective_from)
SELECT id, 2000, DATE '2026-11-16' FROM auth.users;
INSERT INTO public.meal_drafts (id, user_id, input_text)
SELECT id, id, 'Fixture' FROM auth.users;
INSERT INTO public.meal_draft_items (id, draft_id, position, interpreted_name, display_name, quantity, unit)
SELECT id, id, 0, 'Fixture', 'Fixture', 100, 'g' FROM public.meal_drafts;
INSERT INTO public.meal_draft_candidates (id, draft_item_id, source, source_ref, product_name)
SELECT id, id, 'manual', 'fixture', 'Fixture' FROM public.meal_draft_items;
INSERT INTO public.meals (id, user_id, source_draft_id, name, eaten_at)
SELECT id, id, id, 'Fixture', now() FROM public.meal_drafts;
INSERT INTO public.meal_items (id, meal_id, position, name, quantity, unit, source, calories_kcal, protein_g, carbohydrate_g, fat_g)
SELECT id, id, 0, 'Fixture', 100, 'g', 'manual', 100, 10, 10, 4 FROM public.meals;
INSERT INTO public.idempotency_keys (user_id, operation, key, request_hash)
SELECT id, 'confirm_draft', 'fixture-key', decode('ff', 'hex') FROM auth.users;

SAVEPOINT fixtures;
SET LOCAL ROLE nutriflow_app;
DO $$
DECLARE
    relation text;
    actual integer;
BEGIN
    IF (SELECT rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb
        FROM pg_roles WHERE rolname = current_user) THEN
        RAISE EXCEPTION 'Unexpected elevated role attributes';
    END IF;
    FOREACH relation IN ARRAY ARRAY[
        'user_profiles', 'nutrition_goals', 'meal_drafts', 'meal_draft_items',
        'meal_draft_candidates', 'meals', 'meal_items', 'idempotency_keys', 'meal_totals'
    ] LOOP
        IF has_table_privilege('anon', 'public.' || relation, 'SELECT,INSERT,UPDATE,DELETE')
            OR has_table_privilege('authenticated', 'public.' || relation, 'SELECT,INSERT,UPDATE,DELETE') THEN
            RAISE EXCEPTION 'Browser role has access to %', relation;
        END IF;
        EXECUTE format('SELECT count(*) FROM public.%I', relation) INTO actual;
        IF actual <> 0 THEN RAISE EXCEPTION 'No context must hide %', relation; END IF;
    END LOOP;
    IF has_table_privilege('public.meals', 'DELETE') OR has_table_privilege('public.meal_draft_candidates', 'UPDATE') THEN
        RAISE EXCEPTION 'Worker grants exceed required operations';
    END IF;
END $$;

SELECT set_config('nutriflow.user_id', '00000000-0000-4000-8000-000000000001', true);
DO $$
DECLARE
    relation text;
    actual integer;
BEGIN
    FOREACH relation IN ARRAY ARRAY[
        'user_profiles', 'nutrition_goals', 'meal_drafts', 'meal_draft_items',
        'meal_draft_candidates', 'meals', 'meal_items', 'idempotency_keys', 'meal_totals'
    ] LOOP
        EXECUTE format('SELECT count(*) FROM public.%I', relation) INTO actual;
        IF actual <> 1 THEN RAISE EXCEPTION 'Expected only own rows in %', relation; END IF;
    END LOOP;
    IF NOT EXISTS (
        SELECT 1 FROM public.meal_totals WHERE user_id = '00000000-0000-4000-8000-000000000001'
    ) THEN RAISE EXCEPTION 'Totals must belong to the active owner'; END IF;
    UPDATE public.meal_draft_items SET display_name = 'Corrected'
     WHERE id = '00000000-0000-4000-8000-000000000001';
    IF NOT FOUND THEN RAISE EXCEPTION 'Owner update failed'; END IF;
    INSERT INTO public.meal_draft_candidates (draft_item_id, source, source_ref, product_name)
    VALUES ('00000000-0000-4000-8000-000000000001', 'manual', 'fixture', 'Refreshed')
    ON CONFLICT (draft_item_id, source, source_ref) DO UPDATE SET product_name=EXCLUDED.product_name;
    IF NOT EXISTS (SELECT 1 FROM public.meal_draft_candidates WHERE product_name = 'Refreshed') THEN
        RAISE EXCEPTION 'Owner candidate refresh failed';
    END IF;
    UPDATE public.meal_draft_candidates SET product_name = 'Not permitted'
     WHERE id = '00000000-0000-4000-8000-000000000002';
    IF FOUND THEN RAISE EXCEPTION 'Cross-user candidate refresh permitted'; END IF;
    BEGIN
        UPDATE public.meal_draft_candidates SET source_ref = 'Not permitted'
         WHERE id = '00000000-0000-4000-8000-000000000001';
        RAISE EXCEPTION 'Candidate provenance change permitted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
    UPDATE public.meals SET name = 'Not permitted'
     WHERE id = '00000000-0000-4000-8000-000000000002';
    IF FOUND THEN RAISE EXCEPTION 'Cross-user update permitted'; END IF;
    DELETE FROM public.meal_items WHERE meal_id = '00000000-0000-4000-8000-000000000002';
    IF FOUND THEN RAISE EXCEPTION 'Cross-user delete permitted'; END IF;
    BEGIN
        INSERT INTO public.meal_draft_items (draft_id, position, interpreted_name, display_name, quantity, unit)
        VALUES ('00000000-0000-4000-8000-000000000002', 1, 'Blocked', 'Blocked', 1, 'g');
        RAISE EXCEPTION 'Cross-user insert permitted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END $$;

ROLLBACK TO SAVEPOINT fixtures;
SET LOCAL ROLE nutriflow_app;
DO $$ BEGIN
    IF EXISTS (SELECT 1 FROM public.meal_totals) THEN
        RAISE EXCEPTION 'Rolled-back identity must not reveal totals';
    END IF;
END $$;
ROLLBACK;
