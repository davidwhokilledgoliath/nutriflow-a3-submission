-- Record the official Portuguese nutrition source separately from USDA and OFF.
ALTER TYPE public.nutrition_source ADD VALUE IF NOT EXISTS 'portfir_insa';
