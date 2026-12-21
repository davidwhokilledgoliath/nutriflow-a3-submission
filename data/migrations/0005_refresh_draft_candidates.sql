-- The existing worker_owner RLS policy restricts updates to candidates of the caller's drafts.
GRANT UPDATE (product_name, brand, serving_basis, calories_kcal_per_100, protein_g_per_100,
              carbohydrate_g_per_100, fat_g_per_100, confidence, retrieved_at, source_snapshot)
    ON public.meal_draft_candidates TO nutriflow_app;
