BEGIN;

INSERT INTO auth.users (id, email)
VALUES ('00000000-0000-4000-8000-000000000001', 'fixture@example.test');

INSERT INTO public.user_profiles (user_id, display_name, focus, timezone, onboarding_completed_at)
VALUES ('00000000-0000-4000-8000-000000000001', 'Fixture', 'wellness', 'Europe/Lisbon', now());

INSERT INTO public.nutrition_goals
    (user_id, calories_kcal, protein_g, carbohydrate_g, fat_g, effective_from)
VALUES
    ('00000000-0000-4000-8000-000000000001', 2000, 100, 250, 65, DATE '2026-11-16');

DO $$
DECLARE
    table_count integer;
BEGIN
    SELECT count(*) INTO table_count
      FROM information_schema.tables
     WHERE table_schema = 'public'
       AND table_name IN (
         'user_profiles', 'nutrition_goals', 'meal_drafts', 'meal_draft_items',
         'meal_draft_candidates', 'meals', 'meal_items', 'idempotency_keys'
       );
    IF table_count <> 8 THEN
      RAISE EXCEPTION 'Expected 8 NutriFlow tables, found %', table_count;
    END IF;
END $$;

ROLLBACK;

