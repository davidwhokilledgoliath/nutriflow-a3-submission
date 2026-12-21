# Specification

## A3 internal implementation — local only

The owner authorises local internal development independently of the pending joint REST contract. `A3-EDU-01`: one teacher-context activity (Iskra simulated by default; provisional real adapter available locally), one g/ml recipe, reviewed source candidates, recipe/per-serving totals, explicit confirmation and one simulated pedagogical comment. Unknown nutrients block confirmation. No personal meal/draft/goal writes are permitted.

`A3-EDU-02`: PostgreSQL educational state persists input, extraction checkpoints, provider candidates, immutable confirmation, submission key/status and feedback freshness. Optimistic versions prevent overwrites; interrupted processing becomes retryable after a 120-second lease. Repeated confirmation reuses the saved analysis/submission key. External operations run outside SQL transactions.

The feature is off by default. Local API activation requires `EDUCATION_ISKRA_MODE=simulated` or explicit `real` configuration with independent directional server keys; UI activation requires `VITE_EDUCATION_ENABLED=true`, plus `VITE_EDUCATION_PARTNER_MODE=real` for code import/renewal. All internal routes under `/api/v1/education/` require the existing validated Supabase session. A provisional server callback and HTTP adapter implement the proposed partner flow locally. The unchanged OpenAPI v0.3 does not yet include structured recipe context. No hosted grant or teacher verification is claimed.

OpenAI extraction and existing FoodLookup (PortFIR, USDA, OFF) are wired as real runtime dependencies. Tests inject deterministic extraction/partner adapters; no invented nutritional data is used in runtime. Production migration, deployment, partner HTTP/authentication and contract adoption remain unauthorised/pending.

## Scope and status

NutriFlow is a responsive nutrition diary. A member describes food in natural language, reviews references and portions and confirms a private diary entry. Goals, history, corrections and daily calorie/macronutrient totals form the delivered Assignment 2 (A2) MVP.

The A2 baseline is `assignment-2-final` at `adb00dd`. This specification records delivered behaviour and separately labels pending A3 work. Architecture and implementation limits are described in [ARCHITECTURE.md](ARCHITECTURE.md). Historical decisions remain in [DECISIONS.md](DECISIONS.md).

## Users and implemented scope

The A1 wellness and fitness personas share one interface with personalised, editable targets. The UI is European Portuguese. Portuguese regional terms and selected English descriptions have been exercised in testing, with incomplete coverage across foods and preparations.

Implemented capabilities include account access through Supabase Auth, onboarding, goals, daily progress, meal interpretation, source review, confirmation, history and correction.

Voice, photographs, micronutrient tracking, native apps, clinical advice, payments and offline synchronisation remain outside the delivered scope. CIQUAL and retailer-site scraping are not integrated.

## A2 user stories

### US01 — Set nutrition goals

A new member can set goals to track daily progress.

- Account creation, confirmation, sign-in and sign-out are managed through Supabase Auth.
- Onboarding collects a display name, wellness/fitness focus, IANA time zone and calorie/macronutrient targets.
- Calorie goals are positive. Macro goals are non-negative and bounded by shared validation.
- Replacing targets closes the previous active goal and creates the next goal.
- The dashboard uses the member's active goals and local day.
- Ownership checks restrict reads and writes to the authenticated account.

### US02 — Describe a meal

An authenticated member can submit a natural-language description to reduce logging effort.

- Non-empty descriptions contain at most 4,000 characters. API bodies are limited to 64 KiB.
- OpenAI produces structured food identity, brand, quantity, unit and ambiguity. The server validates the output.
- Food lookup uses compatible local PortFIR/USDA references and remote Open Food Facts results as applicable.
- Interpretation creates an owned draft. A draft does not contribute to diary totals.
- Lookup state records `matched`, `no_match`, `unavailable` or `incomplete`.
- The UI retains the typed description after a recoverable interpretation failure.
- The OpenAI key is used by the backend. Language interpretation does not invent nutrient measurements.

### US03 — Review and confirm

A member can verify food matches, references and portions before recording a meal.

- Review shows the interpreted food, editable name, source candidates, quantity, unit and four nutrient values.
- Renewed search can refine one item without restarting the entire meal.
- Documented equivalents support count, slice and serving conversion. An undocumented measure requires clarification.
- Nutrient calculation uses the reference's compatible basis per 100 g or 100 ml. Missing density or portion information does not create an assumed conversion.
- Unknown nutrients remain unavailable and block incomplete confirmation.
- Similar, generic substitutions and approximate preparations are identified for explicit selection.
- An explicit confirmation action creates the meal and items in one transaction.
- Confirmation checks ownership, draft status and expected version and supports idempotent replay.
- History and daily totals reflect the confirmed entry and preserve its source snapshot.

### US04 — Correct a saved meal

A member can reopen a private diary entry and correct it.

- The form edits the name, moment, items, quantities and nutrient values.
- Existing non-manual source references are checked against the saved item. Manual items can be added.
- An expected version prevents a stale edit from silently replacing a newer edit.
- The meal and items are changed transactionally.
- Daily totals are derived from confirmed items and refreshed after successful mutation.
- Another account cannot read or change the entry.

## Persistent invariants

- Each private resource belongs to one identity managed by Supabase Auth.
- Confirmation requires at least one valid item with usable nutrient values.
- Quantities are positive and nutrient values are non-negative.
- Draft and diary tables are distinct. Draft records include expiry metadata.
- Confirmed items preserve the source, reference, retrieval time and snapshot where applicable.
- `updated_at` and `version` support correction history and optimistic concurrency.
- Goal effective dates preserve successive targets with one open target per account.
- The Worker sets authenticated ownership context within each database transaction.
- Schema changes are versioned migrations. The current schema is reconstructed with migrations 0001–0005.

These invariants are implemented through shared validation, application checks and database constraints. Exact types and constraints are defined by the migrations. Older conceptual descriptions in [DATA_MODEL.md](DATA_MODEL.md) should be checked against those executable definitions.

## Quality properties and current limits

| Area | Delivered protection or evidence | Remaining limitation |
| --- | --- | --- |
| Identity and privacy | Supabase Auth, backend JWT validation, owner-filtered SQL and RLS | Cross-application identity and delegation are undefined |
| Input validation | Zod request/provider schemas and payload limits | Route-ID validation is inconsistent; frontend response assertions lack runtime parsing |
| Integrity | Transactions, expected versions, confirmation replay and derived totals | Cross-application consistency and duplicate handling need their own contract |
| Resilience | OpenAI/OFF timeouts, recoverable UI states and preserved input | OFF conflates some HTTP errors with unavailability; retries are not a general policy |
| Observability | Request identifiers, safe error responses and a minimal unexpected-error JSON log | Provider/status/duration diagnostics are incomplete |
| Accessibility and mobile | Labelled forms, visible focus, responsive layouts and documented browser checks | No complete accessibility certification or controlled native iPhone keyboard validation |
| Performance | A bounded meal list and local catalogue lookup | No verified p95 target or cursor pagination |
| Environments | Local configuration, mocked tests, database verification scripts and production | No jointly verified integration test environment for Iskra |

The known OFF search compatibility problem remains open. Historical successful commercial lookups do not establish current coverage. The service remains usable for supported local references, with unresolved records clearly requiring review.

## A3 integration gate

**Status — awaiting joint analysis and contract approval.**

The next stage is integration with Iskra, developed by Cláudia Carvalho. Its source code and technical documentation are awaited. Integration implementation begins only after both systems have been analysed and Davi and Cláudia have agreed the value flow and approved the REST API contract.

The contract must define:

- Purpose, initiating application and direction of each operation.
- Authoritative data owner and mapping of resource/user identifiers.
- Required and optional fields, units, time zones, precision and missing-data semantics.
- Versioned routes/messages and compatibility expectations.
- Service authentication, per-operation authorisation and minimum data disclosure.
- Success/error schemas, limits, timeouts and recovery behaviour.
- Duplicate requests, retries, corrections and concurrency where writes occur.
- Test environments, shared examples and measurable acceptance criteria.

A real HTTP transport and scoped snapshot route now exist for isolated testing; no production partner credentials or synchronisation are configured. The later scoped authorisation above permits internal educational code and a proposed migration, with local validation only. The original NutriFlow flows remain independent of partner failure.

## Evidence and acceptance

[TEST_PLAN.md](TEST_PLAN.md) distinguishes automated mocked checks, real database verification, live external lookups and browser/exploratory evidence. The A2 record contains 133 passing automated tests. That is a historical regression baseline, not a result of this documentation intervention.

A3 requirements receive identifiers and acceptance criteria after joint analysis. [TRACEABILITY.md](TRACEABILITY.md) records current preparation gaps without treating proposed tests or future features as completed. [AGENTS.md](AGENTS.md) governs small changes, independent human review and verification before integration.

## A3 structured import acceptance (14 December 2026)

`A3-IMPORT-01`: automatically receive structured recipe/context on code redemption, retain its source version and original ingredients, allow corrections before confirmation and bypass AI extraction. Exact kg/g and l/ml conversions are supported; count/domestic measures require a documented metric equivalent, never an inferred weight. Initial limits remain 20 ingredients and 100 servings; Iskra permits up to 200 servings, so values outside the local limit are explicitly rejected.

`A3-PARTNER-01`: persist owner/adult/activity access before provider work; preserve analysis and idempotency key on delivery failure; renew without overwriting work; return only scoped confirmed snapshots; retain stale feedback on failed refresh. Codes are bearer delegation, not proof of matching human identity across accounts. One confirmed analysis per activity remains the demonstration scope; later editing/version replacement is not implemented. No personal diary writes are allowed.

## Reciprocal implementation — v0.4 candidate

Owner-reported authorisation now covers both feature repositories. docs/integration/openapi.yaml is the matching v0.4 implementation candidate, with four external operations. A secure fragment link imports structured recipe/context automatically, through login when required, while retaining editable review. Codes/grants are not saved in browser storage; only a retry UUID and one-way fingerprint survive reload. Iskra now persists confirmed results and teacher feedback. All production and joint release gates remain active; the earlier v0.3 discussion is historical and unchanged. One immutable analysis per activity and the metric demonstration limits remain in scope.
