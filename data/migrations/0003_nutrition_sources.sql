-- Preserve provenance and distinguish an empty search from an unavailable provider.
BEGIN;

ALTER TYPE public.nutrition_source ADD VALUE IF NOT EXISTS 'usda_food_data_central';

ALTER TABLE public.meal_draft_items
    ADD COLUMN IF NOT EXISTS nutrition_lookup_status text
    CHECK (nutrition_lookup_status IN ('matched', 'no_match', 'unavailable', 'incomplete'));

COMMIT;
