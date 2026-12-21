# Requirements and evidence traceability

## Current internal A3 increment — local only

| Requirement | Implementation / evidence | Status |
|---|---|---|
| A3-EDU-01 | EducationPage, education contracts/service, existing real extraction/lookup/calculation, explicit source review/confirmation | Implemented locally; real OpenAI and local PortFIR/USDA browser flow verified |
| A3-EDU-02 | PostgresEducationRepository and migration 0006; worker RLS, optimistic versions, immutable snapshot and persisted delivery/feedback | Real isolated PostgreSQL tests; no production migration |
| A3-EDU-03 | Personal tables and meal_totals unchanged across educational creation/confirmation | SQL regression test plus original 133-test baseline |
| A3-EDU-04 | Failure checkpoints, expired processing lease, stable analysis/submission IDs, replay and stale cache | Local SQL/service tests, mocked failures and engine reconstruction |
| A3-EDU-05 | EducationPartner/SimulatedIskra; teacher context and comment clearly labelled | Simulated only; no real workshop/teacher grant verified |
| A3-CONTRACT-03 | Three concrete resolution proposals in DECISIONS.md | Pending joint approval; external OpenAPI v0.3 unchanged |

This owner-authorised internal increment supersedes the older documentation-only gate below for the named scope. Cross-product REST/auth/E2E, migration/deployment approval and genuine partner review remain pending. No master merge, push or A2 tag change is included.

## Scope and status

This matrix distinguishes delivered A2 behaviour, recorded verification and planned A3 obligations. The baseline is `assignment-2-final` at `adb00dd`. The A3 integration base is `codex/assignment-3`; the local internal educational checkpoint is on `codex/feat-educational-internal`, pending human review and a separately authorised merge.

The A2 record contains 133 passing automated tests. The documentary reconciliation did not rerun them. Automated mocks, isolated SQL checks and real-service runs have different evidence scope, as defined in [TEST_PLAN.md](TEST_PLAN.md).

## A1 stories carried into A2

| Story | Delivered screens and code | Persistent data | Evidence |
| --- | --- | --- | --- |
| US01 — Goals and progress | Supabase browser auth, onboarding, goals and dashboard; `modules/goals` | Managed identity, `user_profiles`, `nutrition_goals` | AUTH/GOAL tests, SQL ownership checks and recorded real account/goal checks |
| US02 — Natural-language entry | Meal entry, structured OpenAI extraction and FoodLookup in `modules/meals` / `integrations` | `meal_drafts`, `meal_draft_items` | AI/OFF/CALC/NUT checks and recorded live extraction |
| US03 — Review and confirmation | Source/portion review and MealService confirmation | Candidates, meals, items and idempotency records | Controlled review tests and recorded real confirmation/history/isolation checks |
| US04 — Correction | History, meal-detail form, transactional update and refreshed dashboard | `meals`, `meal_items`, derived `meal_totals` | EDIT/TOTAL checks and recorded real correction/persistence verification |

Identity, meal logging and diary are functional responsibilities. The delivered backend folders are `modules/goals` and `modules/meals`; the earlier conceptual module names do not describe separate implemented packages.

## Quality requirements

| Requirement | Delivered evidence | Limitation or follow-up |
| --- | --- | --- |
| Responsive browser interface | Recorded desktop and 375/390 px browser checks | Scenario/device coverage is bounded |
| Private diary | Supabase JWT validation, owner-filtered SQL and transaction-local RLS context | Partner delegation is pending |
| Transparent nutritional sources | Reference identifiers, URLs, retrieval metadata and snapshots | External record completeness and coverage vary |
| Review before diary writes | Draft tables separated from confirmed meals | Maintain the invariant in any future integration |
| Consistent portions and totals | Shared calculations, compatible bases and derived confirmed totals | Some measures require clarification |
| Recoverable lookup failures | Distinct item states and preservation tests | OFF HTTP errors lack sufficiently precise classification |
| Regional descriptions | Language/qualifier regressions and dated source checks | Coverage is limited by the catalogues and preparation metadata |
| Accessibility | Labels, focus and reduced-motion provisions | Full audit remains pending |
| Performance | Local lookup and a bounded list | No verified p95 benchmark or cursor pagination |
| Diagnostics | Request ID and safe error envelope | Provider/status/duration logging is incomplete |

## A2 assessment evidence

| ID | Requirement | Current evidence and status |
| --- | --- | --- |
| A2-01 | Working screens and core flows | Implemented US01–US04, recorded production runs and current-interface screenshots |
| A2-02 | Data persistence | PostgreSQL queries, transactions, ownership/RLS verification and recorded writes/reads through the application |
| A2-03 | Tables, attributes and keys | Migrations 0001–0005; read-only production catalogue audit used by the final report |
| A2-04 | Automated main-logic and critical-flow tests | Historical 133-test pass; controlled dependencies and live evidence separated |
| A2-05 | Manual screen verification | Recorded developer walkthroughs and one external exploratory participant; open accessibility/device limits |
| A2-06 | Architecture before implementation | Preparation commits `5887553` and `0cbc453` precede implementation `41c1905` |
| A2-07 | Specification derived from A1 | US01–US04 in SPEC.md and the product specification |
| A2-08 | Agent instructions | AGENTS.md existed before implementation; now carries the A3 rules |
| A2-09 | Verify changes before acceptance | Tests, development records and release checks, with exact execution scope |
| A2-10 | UX/UI review against A1 | UX_REVIEW.md, prototype comparison and recorded later browser checks |
| A2-11 | Public availability | Published Worker URL and dated HTTP/real-service checks |
| A2-12 | Final PDF with tables and screenshots | Approved 21-page report (private A2 archive) and editable source (private A2 archive) |
| A2-13 | Live presentation | Presentation preparation is recorded in project history; a measured outcome or grade is not asserted here |

Older entries in the development log preserve failures and checks that were pending at the time. The owner later reported successful external confirmation email/account access. This does not establish every resend or mail-delivery scenario as a real production pass.

## Source and service evidence

| Dependency | Implemented role | Evidence category |
| --- | --- | --- |
| Supabase Auth | Browser identity and Worker bearer validation | Mocked tests plus separately recorded real account checks |
| PostgreSQL / Hyperdrive | Private persistence and pooled access | Mocked `pg`, isolated executable SQL and recorded real connection/persistence checks |
| OpenAI Responses | Structured language interpretation | Controlled responses plus recorded real authenticated flow runs |
| PortFIR / INSA | Bundled selected Portuguese references | Versioned source data and recorded source/calculation checks |
| USDA FDC | Bundled generic references and documented measures | Versioned source data and recorded source/calculation checks |
| Open Food Facts | Remote commercial search and details | Fixtures and dated real lookups; later search incompatibility remains open |
| Iskra | Planned A3 partner | Source analysis, contract and execution evidence pending |

## A3 preparation and limitations register

The following IDs identify documentary obligations and known gaps. They do not claim a completed integration.

| ID | Obligation or finding | State on 12 December 2026 |
| --- | --- | --- |
| A3-PREP-01 | Analyse Iskra and define the joint value flow | Awaiting partner code, documentation and joint analysis |
| A3-CONTRACT-01 | Approve a versioned REST API contract | Pending agreement on operations, data and errors |
| A3-AUTH-01 | Agree service authentication and privileges | Pending identity/ownership analysis |
| A3-FAIL-01 | Preserve original flows during partner failure | Design constraint approved; implementation/test pending |
| A3-REG-01 | Retain A2 regression behaviour | Baseline preserved; future code changes require verification |
| A3-GIT-01 | Small commits, Conventional Commits and feature branches | Workflow documented; existing A2 hashes preserved |
| A3-REVIEW-01 | Independent human review before integration | Required for future PRs; no Cláudia approval is claimed |
| A3-EVID-01 | Truthful individual contributions and test results | Owner authorisations and agent assistance recorded; partner work awaits actual evidence |
| A3-DEBT-01 | Mixed business/SQL responsibilities in MealService | Observed; no refactoring in the documentary task |
| A3-DEBT-02 | Uneven route-ID and frontend-response validation | Observed; remediation pending scoped code work |
| A3-DEBT-03 | OFF compatibility and diagnostic classification | Observed; remains unresolved |
| A3-DEBT-04 | Minimal provider observability | Observed; diagnostic design pending |
| A3-DEBT-05 | Formatter/hook automation and inactive CI | Gaps recorded; GitHub Actions stays disabled |
| A3-ENV-01 | Jointly verified integration test environment | Pending agreement and configuration |

[A3 test obligations](TEST_PLAN.md#planned-a3-test-obligations) add unit, contract, authorisation, data, failure, timeout, duplicate, integration and E2E checks after the corresponding behaviour is approved.

## Change and review control

A new A3 feature receives an agreed requirement, acceptance criteria, contract impact, owner, verification plan and PR. Update the relevant specification, architecture/decision records and evidence together. The other member reviews before integration.

The December documentation task is explicitly authorised for publication to the A3 branch only. It adds no implemented Iskra capability and does not authorise a master merge. Future approvals and contributions must be recorded when they occur.

## 14 December — implemented local integration preparation

| Requirement | Evidence | Remaining gate |
| --- | --- | --- |
| A3-IMPORT-01 | Structured schemas, EducationService and UI tests; original recipe retained; no AI call | Joint context extension and metric demonstration recipe |
| A3-PARTNER-01 | HttpIskra, scoped snapshot route, migration 0007 and 11 new API/SQL tests | Shared contract/auth approval and hosted acceptance |
| A3-FAIL-01 | Original recovery tests plus isolated real PHP/HTTPS callback failure/retry and stale feedback | Real hosting failure/timeout test |
| A3-ISKRA-01 | Isolated PHP/SQL proposal tested; ownership deletion fix and durable feedback | Cláudia authorisation, review and her repository integration |

Iskra source inspected at main 72c6e5a; PR #1 c1745e4 adds workshop code generation, PR #2 f5e3bde supplies the structure-only PostgreSQL schema. Legacy SQL exports contain records and password hashes and were not copied into NutriFlow. No partner approval/review is attributed without evidence.

## Reciprocal v0.4 increment

- A3-IMPORT-01: actual teacher form save → fragment handoff → editable structured import; automatic import and safe login return tests.
- A3-PARTNER-01 / A3-AUTH-01 / A3-FAIL-01: four contract operations verified over local HTTPS with native PHP/PDO, Hono, cryptographic local JWTs, grants, expiry, retry/idempotency and diary isolation.
- A3-ISKRA-01: owner-reported authorisation now permits the Iskra feature branch; original partner commits are preserved. Teacher ownership fix and persistent feedback implemented in that repository.
- A3-CONTRACT-01: v0.4 candidate committed identically in both branches; joint confirmation pending.
- A3-ENV-01: independent release templates and rollback prepared; hosting access, secure values, release authorisation and actual-host acceptance remain pending.
