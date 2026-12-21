# Architecture

## Scope and implementation baseline

The A2 baseline remains `assignment-2-final` at `adb00dd`. A3 now includes an owner-authorised local educational module; real Iskra REST communication still awaits joint contract approval. No production deployment/migration is part of this work.

The educational vertical slice is `apps/api/src/modules/education/`: service orchestrates existing OpenAiMealExtractor/FoodLookup and scaling; repository uses parameterised `pg` queries via existing transaction-scoped RLS; partner interface has SimulatedIskra and a provisional HttpIskra adapter, selected only by explicit local configuration. Structured Iskra ingredients bypass OpenAI extraction and reuse the same FoodLookup/calculation/review stages. The educational UI is a separate protected React route using the existing design system. MealService is unchanged.

Migration 0006 introduces one versioned JSONB educational aggregate, keyed by NF owner and uniquely bound to an activity. It stores extraction/reference checkpoints, reviewed items, provenance, immutable confirmed snapshot and delivery/feedback states. This proportional aggregate avoids a parallel personal-diary schema. A DB trigger prevents changes to confirmed content; delivery/error/feedback/version may advance. It references auth.users only, never personal meals/goals/drafts.

Migration 0007 adds server-only scoped grants, owner RLS and a narrowly scoped SECURITY DEFINER snapshot function. Browser responses never include grants, service keys or codes. The callback validates a separate directional key plus the current unexpired grant and returns only the matching confirmed educational analysis. Both migrations remain local-only. Source recipe data is retained separately from teacher-corrected lookup inputs. Renewal changes access without replacing drafts or immutable confirmations. Partner HTTP uses fixed HTTPS origins, bounded responses, no redirects and 5-second calls (8 seconds for association including its callback).

Each repository operation completes a short transaction. Providers/partner calls execute after commit. A versioned processing claim prevents concurrent edits; after a crash, its 120-second lease permits explicit recovery. Confirmation atomically persists the snapshot and pending-delivery state before submission; retries keep the same analysis ID/key. Failed feedback refresh retains the previous timestamp/content as stale. Shared AI rate-limit keys prevent separate personal/education budgets.

Preview tooling stays outside the repository. It uses persisted PGlite PostgreSQL, actual Hono/service/repository/UI, fictional local auth users with locally signed/verified development JWTs, and real provider wiring. This is not a Supabase production-auth E2E or hosted reciprocal integration. PGlite is a development/test dependency, not a Worker database or new production service.

[DECISIONS.md](DECISIONS.md) preserves the earlier alternatives and their status. The mandatory course reference is *Software Best Practices*, 11 December 2026, especially PDF pages 18–27 on architecture and pages 36–49 on refactoring, security and agent-assisted work. [AGENTS.md](AGENTS.md) states the project rules derived from it.

## Runtime and dependencies

NutriFlow is a modular monolith with one Cloudflare Worker serving the compiled React interface and a Hono API. Frontend and API use the same production origin.

```text
Browser
  React / TypeScript / Vite
  Supabase Auth client ── HTTPS ── Supabase Auth
          |
          | same-origin HTTPS / JSON / bearer token
          v
Cloudflare Worker
  Hono routes and authentication middleware
  Goals repository / MealService
  FoodLookup and provider adapters
          |             |                 |
          |             |                 +── optional local PortFIR and bundled USDA data
          |             +── HTTPS ── OpenAI Responses / Open Food Facts
          v
Cloudflare Hyperdrive
          |
          | PostgreSQL connection via Supabase session pooler
          v
Supabase PostgreSQL
```

| Responsibility | Delivered technology |
| --- | --- |
| Presentation | React, TypeScript, Vite, React Router |
| Forms and server state | React Hook Form, TanStack Query, Zod |
| HTTP API | Hono on Cloudflare Workers |
| Identity | Supabase Auth email/password, confirmed-email flow and bearer JWT validation |
| Persistence | Parameterised SQL through `pg`, versioned SQL migrations |
| Production connection | Hyperdrive with the dedicated application role and query caching disabled |
| Shared rules | Zod contracts and portion calculations in `packages/contracts` |
| Automated checks | Vitest, Testing Library, ESLint and TypeScript |
| Browser evidence | Separate Playwright-based checks recorded in the A2 development log |

The source uses `pg` directly. Drizzle remains a declared package dependency but is unused by the delivered data access. Fastify, container hosting and application-owned opaque sessions belong to superseded designs. Testcontainers was proposed but was not adopted by the delivered automated suite.

## Delivered structure and boundaries

```text
apps/web/src/
  auth/                  Supabase session and confirmation handling
  components/            Shared presentation
  pages/                 Account, goals, dashboard and meal screens
  lib/                   HTTP client and browser nutrition helpers
apps/api/src/
  app.ts                 Routing, input handling, middleware and error responses
  modules/goals/         GoalsRepository and PostgreSQL implementation
  modules/meals/         MealService and the draft/diary lifecycle
  integrations/          FoodLookup, language rules and provider adapters
  shared/                Authentication, transaction scope and application errors
packages/contracts/src/  Shared schemas, types and nutrient/portion calculations
data/migrations/         Executable schema changes, 0001–0005
data/test/               Schema and database-access verification SQL
```

Handlers generally validate a request, call a use case and choose the response. `GoalsRepository`, `MealExtractor` and `NutritionSource` provide existing abstractions and test seams.

Layer separation is partial. `MealService` contains SQL and business orchestration and creates concrete provider adapters by default. Some nutrition rules live under `integrations`. The current system therefore has mixed responsibilities within the modular monolith. Any extraction needed by A3 must be incremental, justified by the agreed use case and covered by regression tests.

## Meal lifecycle

1. An authenticated request creates an owned draft containing the original description.
2. OpenAI produces food names, brands, quantities, units and ambiguity through validated structured output. It does not supply authoritative nutrient values.
3. `FoodLookup` resolves recognised generic foods against local references and uses Open Food Facts for commercial or uncovered terms. Selection depends on food identity, preparation and compatible portions.
4. The draft stores candidate references and lookup state. The browser supports source selection, portion clarification and renewed item search.
5. The shared calculation functions scale complete references at a supported measurement basis.
6. Explicit confirmation checks ownership, draft status and version and writes the meal and items transactionally.
7. Corrections update confirmed items under an expected-version check. The dashboard aggregates confirmed values for the profile's local day.

Drafts and confirmed diary entries have separate tables. A saved item retains provenance and a nutritional snapshot. The `meal_totals` view derives totals from confirmed items. The confirmation path records and replays idempotency results. It has not been specified as a general cross-application synchronisation mechanism.

## Nutritional data

| Provider | Delivered form | Provenance |
| --- | --- | --- |
| PortFIR / INSA 7.1 (2026) | Optional local data in this snapshot. The hosted release used a curated selection. | Food code, attribution and database reference |
| USDA FoodData Central SR Legacy 2018-04 | Bundled selection of 46 records in the inspected source | FDC identifier, dataset reference and documented portion metadata |
| Open Food Facts | Remote search and product-detail requests | Product code, URL, retrieval time and source snapshot |

The record counts describe the current bundled selections. Earlier log entries record smaller selections at their original verification dates.

PortFIR has priority for compatible recognised Portuguese generic references. USDA complements coverage and documented measures. Candidates are filtered for identity and preparation. Similar or approximate references require review. Missing nutrient values remain unavailable. A count, slice or serving needs a documented equivalent or user clarification. Nutrient values are not interpolated between providers.

Open Food Facts currently has a known compatibility limitation involving search filters and incomplete index results. A complete individual product record does not guarantee a complete search result. The application does not consistently distinguish the resulting HTTP contract errors from temporary unavailability. CIQUAL was evaluated during A2 and remains outside the implementation.

## Delivered HTTP surface

The prefix is `/api/v1`.

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health/live` | Public liveness response |
| GET | `/auth/me` | Authenticated account identifier |
| GET / PUT | `/goals/current` | Read or replace current goals |
| GET | `/dashboard?date=YYYY-MM-DD` | Goals and confirmed meals for the selected local day |
| POST | `/meal-drafts` | Create and interpret a draft |
| GET / PATCH | `/meal-drafts/:id` | Read or revise a draft |
| POST | `/meal-drafts/:id/items/:itemId/nutrition-search` | Renew the lookup for an owned draft item |
| POST | `/meal-drafts/:id/confirm` | Confirm a reviewed draft |
| GET | `/meals` | Most recent 100 confirmed meals |
| GET / PUT | `/meals/:id` | Read or correct an owned meal |

Registration, login, logout and confirmation use Supabase Auth from the browser. The Worker has no corresponding registration/login/logout endpoints. Its implemented health surface is liveness only. Meal listing has a fixed limit of 100 and no implemented cursor pagination.

Error responses use `{ code, message, fieldErrors?, requestId }`. Shared schemas describe the internal API. An approved Iskra API contract and OpenAPI specification have yet to be produced.

## Security and operations

- The Worker validates bearer-token claims and the authenticated role before private operations.
- SQL uses parameters. Transactions set `nutriflow.user_id` locally for RLS and also filter the owner in queries.
- The restricted database role is provisioned separately from versioned SQL. Browser access to private business tables is revoked.
- Secrets belong to server environment configuration. Supabase URL and publishable Auth key are public frontend configuration.
- Production uses HTTPS. Local development uses localhost HTTP. CORS is restricted to the configured frontend origin.
- The API caps bodies at 64 KiB and descriptions at 4,000 characters. Cloudflare applies approximate per-user, per-location limits of four requests per minute with separate counters for interpretation, renewed search and optional measure recovery.
- OpenAI uses a 16-second timeout and zero automatic retries. OFF search and detail requests use bounded timeouts. No general retry-with-jitter policy is implemented.
- Unexpected failures receive a generic JSON error and a structured log containing an error code and request identifier. Provider failures lack enough structured diagnostic context.
- Private browser query state is scoped to the current account. Supabase manages its browser session. This differs from the superseded opaque-cookie design.
- Local development, controlled tests and production have separate configuration mechanisms. A jointly verified NutriFlow–Iskra test environment is pending.
- GitHub Actions is disabled for this private repository. The existing workflow defines verification and database checks. Deployment remains a separately authorised operation.

## A3 design constraints and open decisions

A3 must retain the modular monolith and reuse the nutritional rules. A small partner interface and an HTTP adapter are the intended boundary, subject to approval of the actual integration contract. The provisional HTTP adapter is implemented and tested locally; joint contract approval and hosted verification remain pending.

The joint design must determine ownership, user identity mapping, permissions, payload schemas, units, timestamps, versioning, failure semantics and any idempotency requirements. Iskra unavailability must leave the original NutriFlow flows usable. Calls to the partner should be kept outside local database transactions where the agreed consistency model permits this.

The audit also identified non-uniform route-ID validation and frontend responses asserted as TypeScript types without runtime parsing. These are recorded gaps, not completed A3 fixes. See [SPEC.md](SPEC.md), [TEST_PLAN.md](TEST_PLAN.md) and [TRACEABILITY.md](TRACEABILITY.md).

## Reciprocal v0.4 candidate

Iskra owns the saved cooking context, code/grant issuance, analysis association and teacher feedback. NutriFlow owns nutrition lookup/review/calculation and the immutable educational snapshot. The four external operations and payloads are in docs/integration/openapi.yaml; per-browser educational routes remain internal. Fragment-only handoff survives the existing login route; source and corrected ingredients remain distinct. Partner calls occur outside SQL transactions and PHP session locks. Native PHP/PDO, Hono and local JWT/JWKS/HTTPS are exercised by the Iskra test runner. Real hosting configuration and joint release confirmation are still pending.
