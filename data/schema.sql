-- NutriFlow MVP - modelo logico PostgreSQL 16+ / Supabase.
-- A migracao executavel inicial esta em data/migrations/0001_supabase_initial.sql.
-- Supabase gere auth.users; a aplicacao nao armazena hashes de passwords.

CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TYPE user_focus AS ENUM ('wellness', 'fitness');
CREATE TYPE meal_type AS ENUM ('breakfast', 'lunch', 'dinner', 'snack', 'other');
CREATE TYPE draft_status AS ENUM ('interpreting', 'review', 'confirmed', 'failed', 'expired');
CREATE TYPE nutrition_source AS ENUM ('open_food_facts', 'manual', 'usda_food_data_central', 'portfir_insa');

CREATE TABLE user_profiles (
    user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name text,
    focus user_focus NOT NULL,
    timezone text NOT NULL DEFAULT 'Europe/Lisbon',
    onboarding_completed_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT user_profiles_name_chk CHECK (display_name IS NULL OR length(btrim(display_name)) BETWEEN 1 AND 80),
    CONSTRAINT user_profiles_timezone_chk CHECK (length(btrim(timezone)) BETWEEN 1 AND 64)
);

CREATE TABLE nutrition_goals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    calories_kcal integer NOT NULL,
    protein_g numeric(8,2) NOT NULL DEFAULT 0,
    carbohydrate_g numeric(8,2) NOT NULL DEFAULT 0,
    fat_g numeric(8,2) NOT NULL DEFAULT 0,
    effective_from date NOT NULL,
    effective_to date,
    created_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT nutrition_goals_calories_chk CHECK (calories_kcal BETWEEN 1 AND 20000),
    CONSTRAINT nutrition_goals_protein_chk CHECK (protein_g BETWEEN 0 AND 2000),
    CONSTRAINT nutrition_goals_carbohydrate_chk CHECK (carbohydrate_g BETWEEN 0 AND 3000),
    CONSTRAINT nutrition_goals_fat_chk CHECK (fat_g BETWEEN 0 AND 2000),
    CONSTRAINT nutrition_goals_dates_chk CHECK (effective_to IS NULL OR effective_to >= effective_from),
    UNIQUE (id, user_id)
);

CREATE UNIQUE INDEX nutrition_goals_one_active_uq
    ON nutrition_goals (user_id)
    WHERE effective_to IS NULL;

ALTER TABLE nutrition_goals
    ADD CONSTRAINT nutrition_goals_no_overlap_excl
    EXCLUDE USING gist (
        user_id WITH =,
        daterange(effective_from, effective_to, '[]') WITH &&
    );

CREATE INDEX nutrition_goals_history_idx
    ON nutrition_goals (user_id, effective_from DESC);

CREATE TABLE meal_drafts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    status draft_status NOT NULL DEFAULT 'interpreting',
    input_text text NOT NULL,
    meal_type meal_type NOT NULL DEFAULT 'other',
    eaten_at timestamptz NOT NULL DEFAULT now(),
    llm_model text,
    prompt_version text,
    error_code text,
    version integer NOT NULL DEFAULT 1,
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT meal_drafts_input_chk CHECK (length(btrim(input_text)) BETWEEN 1 AND 4000),
    CONSTRAINT meal_drafts_version_chk CHECK (version > 0),
    CONSTRAINT meal_drafts_expiry_chk CHECK (expires_at > created_at),
    CONSTRAINT meal_drafts_error_chk CHECK ((status = 'failed') = (error_code IS NOT NULL)),
    UNIQUE (id, user_id)
);

CREATE INDEX meal_drafts_user_recent_idx ON meal_drafts (user_id, created_at DESC);

CREATE TABLE meal_draft_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    draft_id uuid NOT NULL REFERENCES meal_drafts(id) ON DELETE CASCADE,
    position smallint NOT NULL,
    interpreted_name text NOT NULL,
    display_name text NOT NULL,
    ambiguity text,
    nutrition_lookup_status text CHECK (nutrition_lookup_status IN ('matched', 'no_match', 'unavailable', 'incomplete')),
    quantity numeric(10,3) NOT NULL,
    unit text NOT NULL,
    selected_candidate_id uuid,
    manual_calories_kcal numeric(10,2),
    manual_protein_g numeric(10,2),
    manual_carbohydrate_g numeric(10,2),
    manual_fat_g numeric(10,2),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT meal_draft_items_position_chk CHECK (position >= 0),
    CONSTRAINT meal_draft_items_name_chk CHECK (length(btrim(display_name)) BETWEEN 1 AND 200),
    CONSTRAINT meal_draft_items_ambiguity_chk CHECK (ambiguity IS NULL OR length(ambiguity) <= 500),
    CONSTRAINT meal_draft_items_quantity_chk CHECK (quantity > 0),
    CONSTRAINT meal_draft_items_unit_chk CHECK (length(btrim(unit)) BETWEEN 1 AND 30),
    CONSTRAINT meal_draft_items_manual_nutrients_chk CHECK (
        (manual_calories_kcal IS NULL OR manual_calories_kcal >= 0) AND
        (manual_protein_g IS NULL OR manual_protein_g >= 0) AND
        (manual_carbohydrate_g IS NULL OR manual_carbohydrate_g >= 0) AND
        (manual_fat_g IS NULL OR manual_fat_g >= 0)
    ),
    UNIQUE (draft_id, position),
    UNIQUE (id, draft_id)
);

CREATE TABLE meal_draft_candidates (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    draft_item_id uuid NOT NULL REFERENCES meal_draft_items(id) ON DELETE CASCADE,
    source nutrition_source NOT NULL,
    source_ref text,
    source_url text,
    product_name text NOT NULL,
    brand text,
    serving_basis text NOT NULL DEFAULT '100g',
    calories_kcal_per_100 numeric(10,2),
    protein_g_per_100 numeric(10,2),
    carbohydrate_g_per_100 numeric(10,2),
    fat_g_per_100 numeric(10,2),
    confidence numeric(4,3),
    retrieved_at timestamptz NOT NULL DEFAULT now(),
    source_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
    CONSTRAINT meal_draft_candidates_source_chk CHECK (
        source = 'manual' OR (source_ref IS NOT NULL AND source_url IS NOT NULL)
    ),
    CONSTRAINT meal_draft_candidates_basis_chk CHECK (serving_basis IN ('100g', '100ml')),
    CONSTRAINT meal_draft_candidates_nutrients_chk CHECK (
        (calories_kcal_per_100 IS NULL OR calories_kcal_per_100 >= 0) AND
        (protein_g_per_100 IS NULL OR protein_g_per_100 >= 0) AND
        (carbohydrate_g_per_100 IS NULL OR carbohydrate_g_per_100 >= 0) AND
        (fat_g_per_100 IS NULL OR fat_g_per_100 >= 0)
    ),
    CONSTRAINT meal_draft_candidates_confidence_chk CHECK (confidence IS NULL OR confidence BETWEEN 0 AND 1),
    UNIQUE (draft_item_id, source, source_ref),
    UNIQUE (id, draft_item_id)
);

ALTER TABLE meal_draft_items
    ADD CONSTRAINT meal_draft_items_selected_candidate_fk
    FOREIGN KEY (selected_candidate_id, id)
    REFERENCES meal_draft_candidates(id, draft_item_id)
    ON DELETE SET NULL (selected_candidate_id);

CREATE TABLE meals (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    source_draft_id uuid,
    name text NOT NULL,
    meal_type meal_type NOT NULL DEFAULT 'other',
    eaten_at timestamptz NOT NULL,
    version integer NOT NULL DEFAULT 1,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT meals_name_chk CHECK (length(btrim(name)) BETWEEN 1 AND 120),
    CONSTRAINT meals_version_chk CHECK (version > 0),
    CONSTRAINT meals_owner_draft_fk FOREIGN KEY (source_draft_id, user_id)
        REFERENCES meal_drafts(id, user_id) ON DELETE SET NULL (source_draft_id),
    UNIQUE (id, user_id),
    UNIQUE (source_draft_id)
);

CREATE INDEX meals_user_eaten_idx ON meals (user_id, eaten_at DESC, id DESC);

CREATE TABLE meal_items (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    meal_id uuid NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
    position smallint NOT NULL,
    name text NOT NULL,
    quantity numeric(10,3) NOT NULL,
    unit text NOT NULL,
    source nutrition_source NOT NULL,
    source_ref text,
    source_url text,
    source_retrieved_at timestamptz,
    source_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
    calories_kcal numeric(10,2) NOT NULL,
    protein_g numeric(10,2) NOT NULL,
    carbohydrate_g numeric(10,2) NOT NULL,
    fat_g numeric(10,2) NOT NULL,
    calories_kcal_per_100 numeric(10,2),
    protein_g_per_100 numeric(10,2),
    carbohydrate_g_per_100 numeric(10,2),
    fat_g_per_100 numeric(10,2),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT meal_items_position_chk CHECK (position >= 0),
    CONSTRAINT meal_items_name_chk CHECK (length(btrim(name)) BETWEEN 1 AND 200),
    CONSTRAINT meal_items_quantity_chk CHECK (quantity > 0),
    CONSTRAINT meal_items_unit_chk CHECK (length(btrim(unit)) BETWEEN 1 AND 30),
    CONSTRAINT meal_items_source_chk CHECK (
        source = 'manual' OR (source_ref IS NOT NULL AND source_url IS NOT NULL AND source_retrieved_at IS NOT NULL)
    ),
    CONSTRAINT meal_items_nutrients_chk CHECK (
        calories_kcal >= 0 AND protein_g >= 0 AND carbohydrate_g >= 0 AND fat_g >= 0 AND
        (calories_kcal_per_100 IS NULL OR calories_kcal_per_100 >= 0) AND
        (protein_g_per_100 IS NULL OR protein_g_per_100 >= 0) AND
        (carbohydrate_g_per_100 IS NULL OR carbohydrate_g_per_100 >= 0) AND
        (fat_g_per_100 IS NULL OR fat_g_per_100 >= 0)
    ),
    UNIQUE (meal_id, position)
);

CREATE INDEX meal_items_meal_idx ON meal_items (meal_id);

CREATE TABLE idempotency_keys (
    user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    operation text NOT NULL,
    key text NOT NULL,
    request_hash bytea NOT NULL,
    response_status integer,
    response_body jsonb,
    resource_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
    PRIMARY KEY (user_id, operation, key),
    CONSTRAINT idempotency_keys_operation_chk CHECK (length(btrim(operation)) BETWEEN 1 AND 80),
    CONSTRAINT idempotency_keys_key_chk CHECK (length(btrim(key)) BETWEEN 8 AND 200),
    CONSTRAINT idempotency_keys_status_chk CHECK (response_status IS NULL OR response_status BETWEEN 100 AND 599),
    CONSTRAINT idempotency_keys_expiry_chk CHECK (expires_at > created_at)
);

-- Totais derivados: a aplicacao deve filtrar por user_id e pelo intervalo UTC
-- correspondente ao dia no fuso IANA do utilizador.
CREATE VIEW meal_totals AS
SELECT
    m.id AS meal_id,
    m.user_id,
    m.eaten_at,
    COALESCE(SUM(mi.calories_kcal), 0)::numeric(12,2) AS calories_kcal,
    COALESCE(SUM(mi.protein_g), 0)::numeric(12,2) AS protein_g,
    COALESCE(SUM(mi.carbohydrate_g), 0)::numeric(12,2) AS carbohydrate_g,
    COALESCE(SUM(mi.fat_g), 0)::numeric(12,2) AS fat_g
FROM meals m
JOIN meal_items mi ON mi.meal_id = m.id
GROUP BY m.id, m.user_id, m.eaten_at;

-- O browser nao acede diretamente as tabelas. O Worker valida o JWT Supabase,
-- filtra cada query por user_id e executa operacoes multi-tabela em transacao.
ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE nutrition_goals ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_draft_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_draft_candidates ENABLE ROW LEVEL SECURITY;
ALTER TABLE meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE meal_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE idempotency_keys ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

