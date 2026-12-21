-- Read-only aggregate. Reports possible kJ/kcal mix-ups without exposing accounts or meals.
WITH values_per_100 AS (
    SELECT 'confirmed' AS scope, source,
           COALESCE(calories_kcal_per_100, calories_kcal * factor) AS kcal,
           COALESCE(protein_g_per_100, protein_g * factor) AS protein,
           COALESCE(carbohydrate_g_per_100, carbohydrate_g * factor) AS carbs,
           COALESCE(fat_g_per_100, fat_g * factor) AS fat
    FROM public.meal_items
    CROSS JOIN LATERAL (SELECT CASE lower(btrim(unit))
        WHEN 'g' THEN 100 / quantity WHEN 'ml' THEN 100 / quantity
        WHEN 'kg' THEN 0.1 / quantity WHEN 'l' THEN 0.1 / quantity END AS factor) AS scaling
    UNION ALL
    SELECT 'draft', source, calories_kcal_per_100, protein_g_per_100, carbohydrate_g_per_100, fat_g_per_100
    FROM public.meal_draft_candidates
), checked AS (
    SELECT *, 4 * (protein + carbs) + 9 * fat AS macro_kcal
    FROM values_per_100
)
SELECT count(*) FILTER (WHERE scope = 'confirmed')::int AS confirmed_checked,
       count(*) FILTER (WHERE scope = 'confirmed' AND kcal = 738 AND abs(protein - 16) <= 0.1
           AND abs(carbs - 3.1) <= 0.1 AND abs(fat - 11.2) <= 0.1)::int AS matching_confirmed,
       count(*) FILTER (WHERE scope = 'confirmed' AND source = 'open_food_facts' AND kcal > 360
           AND macro_kcal > 0 AND abs(kcal / 4.184 - macro_kcal) <= macro_kcal * 0.1)::int AS suspects_confirmed,
       count(*) FILTER (WHERE scope = 'draft' AND source = 'open_food_facts' AND kcal > 360
           AND macro_kcal > 0 AND abs(kcal / 4.184 - macro_kcal) <= macro_kcal * 0.1)::int AS suspects_drafts
FROM checked;
