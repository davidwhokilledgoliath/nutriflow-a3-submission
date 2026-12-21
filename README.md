# NutriFlow — Assignment 3 delivery

This repository is a sanitised Assignment 3 source snapshot with a fresh Git history.

The original development repositories, including the complete commit history and pull requests, remain private. Access can be granted to the teaching staff upon request.

**Information Systems Architecture · MESG · FEUP · 2026/2027**

NutriFlow is a responsive nutrition diary that turns natural-language meal descriptions into structured, source-attributed records. Assignment 3 extends it with a bidirectional educational integration with Iskra while preserving the original personal diary.

## Start here: Assignment 3

| Resource | Location |
| --- | --- |
| NutriFlow A3 demonstration | [Hosted staging](https://nutriflow-a3-staging.davi-furtado-df.workers.dev) |
| Iskra A3 demonstration | [Hosted staging](https://iskra.alwaysdata.net/a3-staging/) |
| Private development and review | [NutriFlow draft PR #1](https://github.com/davidwhokilledgoliath/nutriflow/pull/1) · [Iskra draft PR #3](https://github.com/claudiacarvalhopro-cyber/iskra---ASI/pull/3) |
| API contract | [OpenAPI v0.4.0 (YAML)](docs/integration/openapi.yaml) |
| Final verification and limitations | [A3 technical closure](docs/integration/A3-TECHNICAL-CLOSURE.md) |
| Development and incident evidence | [Development log](DEVELOPMENT_LOG.md) · [Test plan](TEST_PLAN.md) |
| Assignment 2 baseline | [Original production application](https://nutriflow.davi-furtado-df.workers.dev/) · [assignment-2-final](https://github.com/davidwhokilledgoliath/nutriflow/tree/assignment-2-final) |

The A3 feature branch is `codex/feat-educational-internal`, targeting `codex/assignment-3`. Both applications were integrated and verified in independent hosted staging environments using fictional data. The original production systems and the A2 tag are preserved. The PRs were left in draft; acceptance feedback is not a formal GitHub approval. See the technical closure for the exact deployed revisions and remaining limitations.

### Integrated workflow

1. A coordinator creates a Cooking Class; its teacher saves an activity and structured ingredients in Iskra.
2. The teacher launches NutriFlow with a single-use participation code that expires after five minutes.
3. NutriFlow establishes scoped access and imports the recipe, reusing existing nutritional lookup and calculation without AI ingredient extraction.
4. The teacher reviews and confirms the analysis; Iskra retrieves and stores its confirmed nutritional snapshot.
5. The teacher records pedagogical feedback in Iskra; NutriFlow retrieves and displays it. The personal diary remains separate.

### Architecture and API

The integration is direct, bidirectional and synchronous over authenticated HTTPS REST, with JSON payloads and an OpenAPI contract. Each application retains its own PostgreSQL database and user authentication: PHP sessions for Iskra and Supabase Auth for NutriFlow. Separate server credentials authenticate each direction; a scoped grant restricts access to an individual activity. The grant lasts 24 hours and can be renewed without replacing a confirmed analysis.

| HTTP method | Contract path (prefix `/api/integration/v1`) | Request direction |
| --- | --- | --- |
| POST | `/activity-grants/redeem` | NutriFlow → Iskra |
| POST | `/activities/{activityId}/analysis` | NutriFlow → Iskra |
| GET | `/analyses/{analysisId}` | Iskra → NutriFlow |
| GET | `/activities/{activityId}/review` | NutriFlow → Iskra |

These four cross-system operations are the final contract. Six additional internal educational HTTP operations support the NutriFlow interface and recovery. Each system persists its own data. Explicit timeouts, retry, reconciliation and idempotency support recovery without duplicate associations. Automatic infrastructure failover and single sign-on are outside the implemented scope.

### Verification evidence

- **184 passing tests** in the recorded NutriFlow full-suite run (4 shared-contract, 148 API and 32 web). A later, separate run recorded **15 passing focused partner checks** for acknowledgement recovery; do not sum these counts.
- Hosted staging verification covered the complete recipe-to-feedback flow, expiry and renewal, ownership isolation, retry without duplication, and unchanged personal diary/dashboard.
- Cláudia performed independent human acceptance testing. The acknowledgement discrepancy she reported was corrected and its recovery verified.
- PHP syntax, typecheck, lint and build checks are documented in the [technical closure](docs/integration/A3-TECHNICAL-CLOSURE.md), [development log](DEVELOPMENT_LOG.md) and [test plan](TEST_PLAN.md). Raw runtime logs and secrets are not published.

### Scope and limitations

A3 supports one confirmed analysis per Cooking Class activity, structured metric ingredients, teacher review and persistent feedback. The staging data and accounts are fictional. Nutrition reference availability varies; no production deployment or production migration is claimed. See the [technical closure](docs/integration/A3-TECHNICAL-CLOSURE.md) for role-workflow limits and the distinction between local, hosted and human tests.

### Assignment 3 development and deployment

The [A3 release notes](docs/integration/RELEASE.md) describe independent environment configuration, versioned migrations 0006–0007, and rollback procedures. Historical preparation status in those notes is superseded by the technical closure. Use only separately configured development/staging credentials and databases; never reuse production credentials. Simulated mode is available for local development. The backend and frontend A3 feature settings must be enabled together. The original A2 instructions below remain a baseline reference, not instructions to deploy A3 to production.

---

## Assignment 2 baseline

## Project status

The Assignment 2 MVP is implemented and publicly hosted. Its final approved release is preserved by the [`assignment-2-final` tag](https://github.com/davidwhokilledgoliath/nutriflow/tree/assignment-2-final), pointing to commit `adb00dd`.

The implemented scope covers US01–US04.

- Email registration, confirmation, sign-in and private account access.
- Onboarding and editable daily calorie and macronutrient goals.
- Natural-language meal interpretation through the OpenAI Responses API.
- Nutritional reference lookup, source selection and in-place search refinement.
- Portion calculations for grams, millilitres and documented unit, slice or serving equivalents. Missing portion weights require clarification.
- Explicit review and confirmation before a meal enters the diary.
- Meal history, corrections and a dashboard derived from confirmed items.

The interface is in European Portuguese. Nutritional values retain their source and measurement basis. Incomplete values remain unavailable until resolved.

## Architecture

NutriFlow is a TypeScript modular monolith. One Cloudflare Worker serves the compiled frontend and the Hono API under the same production origin.

| Layer | Implementation |
| --- | --- |
| Frontend | React, Vite, React Router, TanStack Query, React Hook Form and Zod |
| Backend | Hono on Cloudflare Workers, with goals and meal lifecycle modules |
| Authentication | Supabase Auth with bearer-token validation in the Worker |
| Persistence | Supabase PostgreSQL, parameterised `pg` queries and SQL migrations |
| Production database connection | Cloudflare Hyperdrive through the Supabase session pooler |
| Language interpretation | OpenAI Responses API with validated structured output |
| Shared contracts | TypeScript types, Zod schemas and portion calculations in `packages/contracts` |
| Verification | Vitest and Testing Library, supported by separate browser and production checks |

The browser accesses private application data through the Worker. Each database transaction sets the authenticated user context, with ownership enforced by queries and PostgreSQL row-level security. Confirmation and correction use transactions. Version checks and idempotency protect concurrent edits and repeated confirmation requests.

## Nutritional sources

| Source | Role |
| --- | --- |
| [Open Food Facts](https://world.openfoodfacts.org/) | Remote commercial-product search and product references |
| [PortFIR / INSA](https://portfir.insa.min-saude.pt/pt/) | Optional local catalog from the Portuguese Food Composition Database, version 7.1 (2026). See [local setup](docs/integration/PORTFIR.md). |
| [USDA FoodData Central](https://fdc.nal.usda.gov/) | Bundled selection from SR Legacy, including documented portion measurements |

Lookup considers food identity, regional terminology, brand, preparation and compatible measurement units. The language model extracts food descriptions and amounts. Nutrient values come from the selected reference or explicit user corrections.

**Known limitation.** Subsequent live testing identified Open Food Facts compatibility failures involving brand and country filters, and some search results missing nutrient fields even when the individual product record is complete. These issues remain unresolved in the A2 implementation. Bundled generic-food references are independent of that search API. Coverage and documented portion weights vary between sources.

## Repository layout

```text
apps/
  web/                 React interface, authentication and browser tests
  api/
    src/modules/       Goals, drafts, confirmation, history and corrections
    src/integrations/  OpenAI, Open Food Facts, PortFIR and USDA adapters
    src/shared/        Authentication, database access and error handling
    test/              API and business-rule tests
    scripts/           Provisioning, deployment and production-check tools
packages/contracts/    Shared validation and nutrition calculations
data/
  migrations/          Versioned PostgreSQL migrations 0001–0005
  test/                Database verification SQL
.github/workflows/     Verification workflow
```

## Local development (A2 baseline)

### Prerequisites

- Node.js 24 and pnpm 11.25.0, as declared in the workspace.
- A separate Supabase development project with email/password authentication.
- A PostgreSQL login for the restricted `nutriflow_app` role.
- An OpenAI API key with Responses access and available credit for real interpretation.

### Install

```sh
git clone https://github.com/davidwhokilledgoliath/nutriflow-a3-public.git
cd nutriflow-a3-public
pnpm install --frozen-lockfile
```

Copy `apps/web/.env.example` to `apps/web/.env.local` and `apps/api/.dev.vars.example` to `apps/api/.dev.vars`. Both destination files are ignored by Git.

### Configure services

In the separate Supabase development project, apply [migrations 0001–0005](data/migrations/) in filename order. Migration 0002 creates the restricted database role with login disabled. A maintainer must securely provision its password and enable login for that development database. The restricted access model is documented in [DEPLOYMENT.md](DEPLOYMENT.md).

Set the development Auth Site URL to `http://localhost:5173` and allow `http://localhost:5173/auth/confirm` as a redirect. Keep email confirmation enabled.

The credential and project identifier values below are fictitious placeholders for development configuration.

**Frontend — `apps/web/.env.local`**

```dotenv
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_replace_me
VITE_API_BASE_URL=http://localhost:8787
```

**Worker — `apps/api/.dev.vars`**

```dotenv
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_replace_me
APP_ORIGIN=http://localhost:5173
DATABASE_URL=postgresql://nutriflow_app:replace_me@db.your-project.supabase.co:5432/postgres
OPENAI_API_KEY=replace_me
OPENAI_MODEL=gpt-5.6-luna
OFF_USER_AGENT=NutriFlow/0.1 (development; contact@example.com)
```

`OPENAI_MODEL` is configurable and defaults to the model identifier recorded above. The selected model must be accessible to the development OpenAI project. The bundled USDA selection and an optional local PortFIR catalog require no API keys.

The checked-in Worker configuration declares a `HYPERDRIVE` binding with a placeholder ID. Before starting Wrangler locally, supply the process environment variable `CLOUDFLARE_HYPERDRIVE_LOCAL_CONNECTION_STRING_HYPERDRIVE` with the development PostgreSQL connection. Use a secure local environment mechanism. This connection supplies the locally emulated binding; `DATABASE_URL` is the backend fallback when the binding is absent. See [local connection details](DEPLOYMENT.md#cloudflare).

Use the restricted role provisioned for that development database. The Supabase session pooler may require the project-qualified username `nutriflow_app.your-project` and its pooler host. OpenAI and PostgreSQL credentials belong in server configuration. Only the Supabase URL and publishable Auth key belong in the frontend.

### Run

Build the frontend once to create the static-assets directory expected by Wrangler, then start both development servers.

```sh
pnpm --filter @nutriflow/web build
pnpm dev
```

Open [localhost:5173](http://localhost:5173). The Worker runs on port 8787, and its liveness endpoint is [localhost:8787/api/v1/health/live](http://localhost:8787/api/v1/health/live).

The public interface and automated tests can be explored without live credentials. Account access, persistence and real meal interpretation require the configured services. Real interpretation consumes the development OpenAI project's API credit.

## Verification

Run the workspace checks from the repository root.

```sh
pnpm lint
pnpm typecheck
pnpm test:run
pnpm build
```

`pnpm build` compiles the frontend and runs a Worker deployment **dry run**. Individual development servers are available through `pnpm dev:web` and `pnpm dev:api`.

The final A2 verification recorded **133 passing automated tests** across shared contracts, API logic and frontend interactions. Tests use controlled fixtures and mocks for external services. Separate production checks exercised authentication, persistence, account isolation, nutritional lookup, confirmation and correction. Their scope and results are recorded in [TEST_PLAN.md](TEST_PLAN.md) and [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md).

Local commands reproduce the checks. The snapshot contains no automatic publishing workflow.

## Technical documentation

See [submission validation](SUBMISSION.md) for fresh snapshot checks.

| Document | Contents |
| --- | --- |
| [SPEC.md](SPEC.md) | MVP scope, US01–US04 and acceptance criteria |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Delivered architecture, boundaries and recorded limitations |
| [DATA_MODEL.md](DATA_MODEL.md) · [SQL migrations](data/migrations/) | Relational model, integrity rules and schema evolution |
| [DECISIONS.md](DECISIONS.md) | Architectural decisions and rationale |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Environment setup, restricted database access and deployment procedures |
| [TEST_PLAN.md](TEST_PLAN.md) | Test strategy and verification scenarios |
| [TRACEABILITY.md](TRACEABILITY.md) | Links between requirements, implementation and evidence |
| [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) | Iterations and verification results |
| [UX_REVIEW.md](UX_REVIEW.md) | Interface review and comparison with A1 prototypes |
| [AGENTS.md](AGENTS.md) | Rules for agent-assisted development |
| Final A2 report (private A2 archive) · Editable source (private A2 archive) | Approved report, diagrams and screenshots |

The eight current project guides are maintained in English. Superseded designs are labelled in DECISIONS.md. Historical A2 documents such as DATA_MODEL.md, DEPLOYMENT.md and UX_REVIEW.md retain their original language and context; use the versioned migrations and current architecture to resolve implementation details.

## Author

Developed by **Davi Furtado Rios** for Information Systems Architecture, Master in Services Engineering and Management (MESG), Faculty of Engineering, University of Porto (FEUP), 2026/2027.


Assignment 3 integrates the work of Davi Furtado and Cláudia Carvalho. Individual contributions and coding-agent assistance are recorded in the [technical closure](docs/integration/A3-TECHNICAL-CLOSURE.md).
