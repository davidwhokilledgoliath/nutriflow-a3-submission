# Test strategy and evidence

## Current A3 local internal evidence — 12 December 2026

The original 133-test baseline is retained. The educational suite adds 26 API/database tests and five UI tests (164 total). `pnpm test:run`, `pnpm typecheck`, `pnpm lint`, `pnpm build` are the verification commands; build uses the existing Wrangler **dry-run**, not deployment.

`apps/api/test/education-db.ts` creates an isolated PGlite engine with pgcrypto/btree_gist and structural Supabase auth-role prerequisites, then executes migrations 0001–0006 unchanged. Tests use actual SQL/RLS/constraints and a non-bypass Worker role. They cover owner reads, WITH CHECK, direct authenticated-role denial, no ownership-transfer grant, immutable confirmation, concurrent/stale updates, expired processing-lease recovery, pending delivery/replay and restored state in a new engine from a database archive.

Personal meal items, goals and computed meal_totals are seeded and verified unchanged after educational confirmation. Extraction/auth adapters and Iskra are mocked in automated route tests; existing local official nutrition catalogs/scaling are exercised. New UI tests use explicitly fictional nutrient fixtures only. These tests are neither a real Supabase login nor an Iskra integration result.

Local browser verification uses the real module, persisted PostgreSQL and locally signed/verified development sessions outside the repository. Two real OpenAI calls interpreted g/ml recipes; PortFIR/USDA local official references gave 224 kcal total / 56 kcal per serving for four servings after review. Explicit confirmation and reload retained the snapshot/comment; Iskra activity/submission/comment remained simulated. Missing local OpenAI configuration was also verified to preserve text. No new live commercial OFF lookup or production database operation was performed.

## Baseline and evidence vocabulary

The final A2 release at `assignment-2-final` records **133 passing automated tests**, comprising 4 shared-contract tests, 109 API tests and 20 frontend tests. The December audit and documentation reconciliation did not rerun this suite. The code and existing tests remain the regression baseline.

Evidence has two independent properties: how a check is executed and what dependencies it actually uses. An automated test can use mocks, an isolated database or real remote services. Record both.

| Evidence type | Actual NutriFlow evidence | What it establishes |
| --- | --- | --- |
| Automated, controlled dependencies | Vitest and Testing Library tests in the workspace | Rules, schemas, HTTP/component behaviour and injected failure handling |
| Automated database-client simulation | `apps/api/test/database.test.ts` mocks `pg` | Query sequencing, ownership context, rollback attempts and preservation logic |
| Isolated executable SQL | `data/test/*.sql`, with recorded PGlite/PostgreSQL checks | Schema constraints and role/RLS behaviour in the environment actually used |
| Browser automation with controlled data | Separate Playwright-based A2 checks | Rendering, navigation, input and review behaviour under supplied responses |
| Live service/database verification | Separately invoked A2 smoke scripts and provisioning probes | Actual provider responses, authentication, PostgreSQL persistence and isolation for that run |
| Exploratory human testing | Developer checks and one external participant using an iPhone | Formative observations about the tested interface and tasks |

Mocked checks do not prove current external coverage or successful remote persistence. The current repository does not implement the earlier proposed Fastify-inject/Testcontainers suite. Browser checks are separate scripts and evidence rather than a complete browser E2E job in the default automated suite.

## Workspace verification

```sh
pnpm lint
pnpm typecheck
pnpm test:run
pnpm build
```

The build includes a Worker deployment dry run. The existing GitHub workflow defines those checks and applies migrations 0001–0005 plus database verification SQL to PostgreSQL 16. GitHub Actions remains disabled, so the workflow file is a definition, not evidence that CI ran.

For an approved code change, run the applicable checks against that revision and retain their output. For a documentary change, validate claims, links, encoding, safe examples and the file diff. Paid calls and production writes are separate, explicitly authorised verification steps.

## A2 regression catalogue

The IDs below preserve the existing requirements vocabulary. They group expected behaviour and evidence, rather than naming a separate implemented test function for every row. Recorded successful checks do not certify every future input or current provider availability.

| IDs | Regression expectation |
| --- | --- |
| AUTH-01–AUTH-06 | Registration, confirmation callback, sign-in/out, invalid/expired links, resend and production email delivery |
| SEC-01 | Account B cannot read or modify A's private resources; an empty transaction context has no private access |
| GOAL-01–GOAL-02 | Target bounds and exactly one open goal after replacement |
| AI-01–AI-02 | Valid structured extraction, invalid output, failure recovery and no premature diary entry |
| OFF-01–OFF-02 | Reference normalisation, source attribution and incomplete-data handling |
| CALC-01 | Compatible portions and explicit rounding |
| NUT-01–NUT-03 | Local generic-food coverage, provider result states and blocked incomplete confirmation |
| NUT-04–NUT-05 | Commercial variants, slices/counts/servings, missing weights and coffee volume |
| NUT-06–NUT-07 | New identities, pt-PT/pt-BR/English equivalents, preparation and incompatible-candidate rejection |
| CONF-01–CONF-05 | Valid owned items, transactional confirmation, rollback, replay and same-item candidate selection |
| TOTAL-01 / TZ-01 | Confirmed totals and the member's local day |
| EDIT-01–EDIT-04 | Atomic corrections, updated totals, stale versions and retained source snapshots |
| UI-08 / TOTAL-02 | Signed-in landing state, responsive review controls and consistent displayed rounding |
| E2E-US01–E2E-US04 | Account/goals, description/review, confirmation/history and correction journeys |

Relevant files include `packages/contracts/src/contracts.test.ts`, `apps/api/test/` and `apps/web/src/pages/*.test.tsx`. Failure simulations include OpenAI/provider errors, missing rate limiters, preserved descriptions and retained review edits. SQL access checks live in `data/test/verify_worker_access.sql`.

The rounding case TOTAL-02 preserves raw 391.50 kcal while displaying 392 kcal consumed and 1,608 kcal remaining against a 2,000 kcal target.

## Recorded A2 live lookup matrix

These are historical source checks recorded during A2. They tested returned references and scaling. They did not all exercise a complete authenticated browser journey and are not guarantees of current OFF coverage.

| Input | Recorded source evidence | Recorded result |
| --- | --- | --- |
| 40 g Quaker oats | OFF `7894321219820`; a generic PortFIR option was also found | 137.2 kcal |
| 100 g Compal black beans | OFF `5601151021750` | 75 kcal |
| 200 ml Mimosa semi-skimmed UHT milk | OFF `5601049132988`, 100 ml basis | 96 kcal |
| One package of the same Mimosa milk | Source documented a 6 × 1 L pack | 1,000 ml and 480 kcal per package |
| 20 g Cuétara Maria biscuits | OFF `8410014312211`, with variant selection | 85.61 kcal |
| One apple | USDA `171688`, 182 g reference | 94.64 kcal |
| 125 g cooked lentils | USDA `172421` | 145 kcal |
| One avocado | USDA `171705`, per-100 g nutrients | Unit weight required |
| Two fictional juice bottles | Mocked OFF fixture, 180 ml documented per bottle | 360 ml and 144 kcal |

The last row is a conversion fixture and does not establish that a commercial product exists.

The production `--usability` round completed eight of nine descriptions before the English retest completed the ninth. The later `--food-descriptions` round completed eight descriptions, including regional names and preparation qualifiers. Chicken appears in both rounds. These are overlapping runs, not 17 independent acceptance tests.

The smoke scripts checked storage of source and nutrients, history, dashboard, correction, idempotency and account isolation. Browser work with a real session separately checked the bean reference, approximation warning and values at 390 px. Temporary accounts were removed. See [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) for the dated outcomes.

## Limits of the A2 evidence

- The external exploratory sample was one participant. Developer-led checks are a separate category.
- Edge desktop and WebKit emulation at 375 and 390 px were exercised. Native iPhone keyboard behaviour lacks controlled verification.
- AUTH-06 includes a successful externally received confirmation email and subsequent account access reported by the owner. Older log entries correctly preserve earlier failures and then-pending checks.
- A11Y-01 remains a target for a complete automated accessibility audit. Visible focus and labelled forms are implemented, but no complete certification is claimed.
- RESP-01 has recorded viewport checks, with scenario and engine limits.
- PERF-01 has no verified p95 benchmark. Fixed list limits are implemented, while cursor pagination is absent.
- LOG-01 has safe error/logging provisions and historical checks, but the audit identified inadequate provider diagnostics.
- MIG-01 has versioned SQL and isolated verification evidence. A destructive rollback rehearsal is not established by that evidence.
- OFF search contract compatibility remains an open limitation despite earlier successful fixtures and live checks.

## Planned A3 test obligations

**Status — awaiting joint analysis and REST API contract approval.** These IDs express planned verification obligations. No Iskra behaviour or corresponding tests are implemented.

| ID | Proposed focus | Dependencies and evidence needed |
| --- | --- | --- |
| A3-UNIT-01 | Partner-to-domain mapping and reuse of existing nutritional rules | Deterministic fixtures from the approved contract |
| A3-CONTRACT-01 | Request/response types, version, units, dates and error envelope | Examples agreed by both application owners |
| A3-AUTH-01 | Missing, invalid and insufficiently privileged credentials | Approved service-authentication scheme |
| A3-OWNER-01 | User/resource mapping and cross-account denial | Agreed identity and ownership model |
| A3-DATA-01 | Missing, inconsistent, unknown or out-of-range values | Agreed missing-data and validation semantics |
| A3-FAIL-01 | Partner unavailability leaves original NutriFlow flows usable | Controlled failure injection and later real joint verification |
| A3-TIMEOUT-01 | Bounded calls and recoverable state | Approved timeout and retry budget |
| A3-DUP-01 | Replay and concurrent duplicates, if writes are part of the flow | Idempotency and consistency contract |
| A3-INT-01 | Isolated backend/database integration | Dedicated test configuration and synthetic identities |
| A3-E2E-01 | The agreed value flow across both deployed test applications | Real authenticated requests, persistence checks and joint walkthrough |
| A3-REG-01 | Original US01–US04 remain functional | A2 automated baseline plus targeted original-flow checks |

Do not choose authentication, retry strategy or synchronisation semantics merely to fill the table. Resolve them against Iskra's implementation and the agreed use case.

## Review and evidence record

Before merging an approved code change, attach the command, revision, date, environment, dependency mode, outcome and any gaps to the PR. The other member reviews the actual diff and results. Do not mark an unexecuted check as passed.

For affected UI, review desktop and 390 × 844 loading, empty, success, error and retry states, focus, labels, long content and preservation of entered data. Keep unresolved checks explicit.

Approved real-service verification uses isolated synthetic accounts and a defined cleanup plan. Production testing requires authorisation and must protect existing users. The A3 documentation stage does not authorise such execution.

## 14 December — structured context and partner validation evidence

The complete local suite now has 178 tests: four shared-contract, 146 API and 28 UI. The 164 previously passing tests remain included. New tests cover metric structured import without extraction, source/correction separation, undocumented-unit rejection, owner/adult binding, grant RLS and expiry, scoped snapshot authentication, malformed responses, HTTP refusal, callback failure recovery and UI import/renewal.

Separately, an isolated native PHP 8.4/PDO PostgreSQL test executed the supplied structure-only Iskra schema and proposal migration on an empty PGlite engine. It exercised actual HTTPS in both directions, with a locally trusted test certificate and no TLS bypass: redemption/replay, wrong-owner deletion rejection, lookup failure recovery, confirmed snapshot callback, delivery retry, persistent feedback across connections, renewal, expiry and diary isolation. This is native transport/SQL evidence, not an Alwaysdata/Supabase/Cloudflare production test. OpenAI and live commercial OFF were not called. Existing official local reference catalogs were used for lookup.

Actual isolated Analysis and Review payloads validate against unchanged OpenAPI v0.3. Activity passes existing fields but intentionally fails its additionalProperties rule for the proposed recipe field; approval is outstanding. UI fixture inspection covers desktop and 390x844, including editable structured fields and no horizontal overflow. Production deployment, native multi-connection PostgreSQL concurrency and hosting rewrites/TLS remain separate acceptance gates.

## Reciprocal v0.4 implementation evidence

181 tests pass (4 contracts, 146 API, 31 frontend), preserving the previous 178/164 and the 133 A2 baseline. New tests cover safe education return-path handling, fragment auto-import/removal and stable retry-key storage without codes. Typecheck/lint and both default/real-mode builds with Worker dry-runs passed. The independent staging guard intentionally rejects placeholder configuration and forbids reusing the A2 Hyperdrive.

The committed Iskra tests/integration suite runs 12 scenario groups and 46 legacy native assertions against the actual repositories. It uses native PHP/PDO, teacher password/CSRF forms, Hono HTTP endpoints, signed local JWT/JWKS validation and reciprocal verified loopback HTTPS. Actual v0.4 messages validate, and the two contract copies must match. Provider/HTTP/timeout failures are explicit test injections; commercial OFF transport and Cloudflare rate limiting are isolated substitutes. No production identity, paid extraction, actual hosting rewrite or native PostgreSQL concurrency is claimed. Release acceptance remains the real-host checklist in docs/integration/RELEASE.md.
