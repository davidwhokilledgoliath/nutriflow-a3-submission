# Development log and evidence

## 14 December 2026 — authorised reciprocal implementation, v0.4

Owner-reported Cláudia authorisation permits both feature branches. Fetched both repositories/PRs; Iskra push permission verified. Created codex/feat-nutriflow-integration and preserved original heads c1745e4/f5e3bde as ancestors without merging/closing their PRs or changing main. Incorporated the tested native endpoints, migrations, ownership-safe deletion and durable results/feedback. Fixed source-level database configuration, legacy role-only/fallback entry paths, password/session security and test credential scraping in the Iskra branch; historical credentials/records remain an owner rotation/review concern, never reproduced here.

NutriFlow now supports fragment handoff through login, automatic structured import, fingerprint-based retry keys without storing codes, actionable partner refusal/version errors and the v0.4 candidate. Prepared independent staging configuration, placeholder/production-binding guards and non-destructive rollback instructions. Existing production configuration, A2 tag/report, MealService and migrations 0001–0007 are unchanged by this increment.

Verified: 181 NutriFlow automated tests, typecheck, lint, normal build/dry-run and real-mode frontend/staging-config dry-run. Iskra: PHP lint, 46 native assertions and 12 reciprocal scenario groups. The committed Iskra runner executes actual password login/teacher forms, real Hono HTTP routes with local cryptographic JWT/JWKS validation, native PDO and reciprocal verified loopback TLS. It creates/saves/imports a new g/ml recipe, reviews sources, confirms, displays results and persists/retrieves feedback; injects provider failures, callback HTTP failure and a real five-second timeout; validates v0.4 messages; checks expiry, ownership, duplicate conflicts and personal diary preservation. Official local catalogs are real; OFF transport and Cloudflare's rate limiter are test substitutes. Supabase identities are local fixtures, not production users; no paid or production API was called.

Joint confirmation, genuine cross-review, delegated Alwaysdata access, secure runtime values, staging/native PostgreSQL and actual-host acceptance, plus explicit migration/deployment release approval remain pending. See docs/integration/RELEASE.md. No deployment, production migration or merge occurred.

## 14 December 2026 — structured import and isolated reciprocal integration

Owner-authorised implementation continues on codex/feat-educational-internal from checkpoint 49477fb. Inspected Iskra main 72c6e5a and both open PR heads c1745e4/f5e3bde. The new schema reproduces cooking tables, ingredient ordering/quantities/units and workshop code metadata in an empty PostgreSQL engine; it contains no data records. Legacy exports contain sensitive-looking user/student records and password hashes; none is published or used as a fixture.

Implemented automatic structured recipe import with editable names/metric quantities, direct real nutrition lookup without AI extraction, retained source context, separate server-only grant persistence, explicit real-mode transport and a grant-scoped authenticated snapshot callback. Renewal preserves work, confirmation and idempotency; provider/partner failures remain recoverable. Existing A2 flows, MealService, production configuration and the final tag are unchanged.

Local Iskra changes remain outside every repository in NutriFlow-Iskra-A3-Drafts/local/iskra-integration/proposed: ownership-scoped atomic deletion, secure code issuance/redemption, current-owner grants, versioned associations, confirmed snapshot retrieval and persistent feedback. Upstream repository is untouched. Portable PHP and test tools/certificates/databases stay outside Git. Native PHP/PDO + PGlite and actual reciprocal loopback HTTPS passed. No paid call, live database operation or deployment occurred.

Verification: 178 automated tests (164 baseline + 11 API/SQL + three UI); typecheck, lint and build/dry-run all passed (exit 0). Separate isolated PHP/SQL/HTTPS integration passed; Analysis/Review payloads validate against unchanged OpenAPI v0.3. Structured Activity.recipe is an explicitly unapproved contract extension. Desktop/mobile fixture inspection passed. Genuine partner review, matching hosted route configuration, secure credentials, joint contract decisions, migration/deployment approval and real-host acceptance remain pending. Editing/replacing an already confirmed activity is outside the minimum slice; missing domestic-unit weights are not guessed. See TEST_PLAN.md for evidence boundaries.

## 12 December 2026 — local development checkpoint

The owner authorises one local Conventional Commit of the completed internal slice and tests, without additional functionality. Following AGENTS.md, `codex/feat-educational-internal` was created from the unchanged A3 base `90dcbd730ae140600f30c766817ad8b40180429e`, carrying the reviewed working-tree changes. This is a local checkpoint, not a merge, push, deployment, partner approval or independent review.

Current status: educational creation/review/confirmation and recovery use separate PostgreSQL storage, existing real nutritional providers and the existing design system. Iskra context, teacher authorisation, submission and comment remain simulated. The external local preview uses fictional development identities, not production Supabase authentication. Checkpoint verification reran successfully: 164 automated tests (133 A2 baseline + 26 API/SQL + five UI), typecheck, lint and build, all exit 0. Real OpenAI with existing official PortFIR/USDA local references was verified separately; no new live commercial OFF lookup or reciprocal Iskra request is claimed. Build invokes Wrangler dry-run only; test databases are isolated and contain synthetic identities/fixtures.

Review scope: 26 source/documentation/manifests/migration files. No environment files, private keys/tokens, preview harness, local PostgreSQL data/archive, dependencies, generated assets, screenshots or unrelated academic work are included. One pre-existing README PostgreSQL URL was verified unchanged and explicitly fictitious (placeholder host/password). High-confidence secret scans are combined with diff/artifact review, not presented as a guarantee from pattern matching alone.

Protected refs: `master` stays at `05c19b945398489faa8d8c4540d80d71c33a20d4`; `codex/assignment-3` stays at `90dcbd730ae140600f30c766817ad8b40180429e`; annotated `assignment-2-final` stays at `f5c65dd4e82340cc0eb846556177f2a5ef9d80c6` (target `adb00dd02332166b16020fa4f1872ee067625fd1`). The approved A2 report, previous migrations, MealService and production configuration are unchanged. External OpenAPI v0.3 remains outside this commit and unchanged.

Outstanding: joint contract/identity/recovery decisions, final Alwaysdata schema/import changes, verified Iskra security and teacher/workshop authorisation, directional service credentials and the actual partner adapter, reciprocal HTTPS/E2E, genuine partner review, and separately authorised production migration/release. Prepared migration 0006 remains unapplied to production.

Included paths:

- Documentation: `AGENTS.md`, `ARCHITECTURE.md`, `DECISIONS.md`, `DEVELOPMENT_LOG.md`, `README.md`, `SPEC.md`, `TEST_PLAN.md`, `TRACEABILITY.md`.
- API: `apps/api/src/app.ts`, `apps/api/src/types.ts`, `apps/api/src/modules/education/partner.ts`, `repository.ts`, `service.ts` (the last two in the same education directory).
- Database/tests: `data/migrations/0006_educational_recipes.sql`, `apps/api/test/education-db.ts`, `apps/api/test/education.test.ts`.
- Web: `apps/web/src/App.tsx`, `apps/web/src/components/AppShell.tsx`, `apps/web/src/lib/api.ts`, `apps/web/src/styles.css`, `apps/web/src/pages/EducationPage.tsx`, `apps/web/src/pages/EducationPage.test.tsx`.
- Contracts/dependencies: `packages/contracts/src/education.ts`, `packages/contracts/package.json`, `apps/api/package.json`, `pnpm-lock.yaml`.

## 12 December 2026 — owner-authorised A3 internal implementation

- Worked locally on `codex/assignment-3`, preserving master, tag and A2 report. No commits/push, Iskra writes, production migration or deployment is included.
- Added a small educational service/repository/partner seam, shared contracts and protected React workspace. Reused real OpenAiMealExtractor, FoodLookup, existing local catalogs, scaling and design assets; MealService remains unchanged.
- Added migration 0006: one separate versioned JSONB aggregate, auth-user FK, Worker-only RLS, narrow privileges and immutable confirmation. Executed migrations 0001–0006 unchanged on isolated PGlite with mocked platform auth prerequisites; no production connections.
- Added 26 API/SQL tests and five UI tests; retained the 133 A2 baseline. Verification: `pnpm test:run` (164 tests), `pnpm typecheck`, `pnpm lint`, `pnpm build` (Wrangler dry-run). Logs remain outside Git in the preparation folder's evidence directory.
- Local preview uses on-disk PostgreSQL and development JWTs. After the owner entered the OpenAI key through an obscured local prompt, it was kept only in the preview server's memory. The first entry failed without installation; the next succeeded. No key is placed in source, environment files, browser responses or logs. A local development JWKS cache required refresh after preview configuration restart; no production authentication was changed.
- Real OpenAI browser flow interpreted rice/banana, then rice/banana/200 ml black coffee; existing official local PortFIR/USDA data yielded 224 kcal / 56 per serving for four servings. Confirmation, simulated comment and reload recovery were verified. Iskra remains simulated; no new commercial-source HTTP lookup or real cross-product E2E is claimed.
- DECISIONS.md records recommended resolutions for creation/renewal, confirmed-workspace resend reference and per-operation auth/timeout semantics. Joint approval remains pending; OpenAPI was not modified.

## How to read this log

The A2 entries below are an English reconciliation of the historical record preserved at `assignment-2-final`. Results, failures and pending work describe their original stage. Later entries can resolve an earlier pending item. Earlier source lookups do not guarantee current provider coverage.

Each entry distinguishes controlled tests, executable SQL, browser automation, live services and owner-reported observations where the record permits. Test totals are historical run results. The A3 documentation intervention did not rerun the runtime suite.

Davi Furtado Rios directed the project, approved scope and performed the recorded Supabase/dashboard and secure-input steps with technical guidance. Implementation and verification used an LLM coding agent. A3 collaboration with Cláudia Carvalho is awaiting joint analysis. Her contributions and reviews will be recorded only when they occur.

## 2026-11-16 — Preparation and foundation

- The owner explicitly approved the preparation artefacts. Commit `5887553` preserved documentation, SQL design and the briefs before application code. Commit `0cbc453` aligned the architecture/schema with Supabase.
- The selected implementation used Cloudflare Worker/Hono, Supabase Auth and PostgreSQL through Hyperdrive. The workspace, contracts, React interface, API and initial migration were created.
- The first US01–US04 slice covered authentication, goals, dashboard, interpretation, OFF search, review, confirmation, history and correction.
- Visual checks at 390 × 844 and 1440 × 900 found no horizontal overflow on the landing and registration screens. A1 prototypes on pages 7–11 were inspected and compared in UX_REVIEW.md.
- Lint, TypeScript, build and Worker dry run passed. The automated suite had 12 passing tests, including contracts, negative authorisation, health, calculations and a controlled meal flow.
- PostgreSQL migration execution remained pending at that stage because local Docker/psql and Supabase credentials were unavailable.

## 2026-11-21 — Hyperdrive preparation

- The owner confirmed the initial Supabase migration. The real Auth service responded HTTP 200 to the configuration check without account creation.
- Wrangler access was verified. Hyperdrive listing initially had no NutriFlow configuration.
- Migration 0002 introduced a restricted role with login disabled, ownership RLS and a security-invoker totals view.
- Lint, TypeScript, 15 automated tests and build/dry run passed.
- The two migrations and verification scripts ran in an empty PGlite database. Isolation, empty-context and cross-account write checks passed.
- A local smoke used real SQL for goals, drafts, confirmation/replay, history, correction and dashboard, with simulated extraction/nutrition providers. It exposed a UUID parameter typing issue in confirmation, which was corrected.
- Applying 0002 remotely, dedicated login provisioning and actual Hyperdrive execution remained pending.

## 2026-11-21 — Remote verification before publication

- The owner confirmed applying 0002 through the Supabase SQL Editor.
- An anonymous request using the publishable key was denied for all eight business tables and meal_totals with HTTP 401 / SQLSTATE 42501.
- Direct PostgreSQL connectivity and verified TLS were checked. The owner authorised registering the project's public CA with Cloudflare.
- A secure provisioning helper used hidden input, in-memory generated credentials, safety checks and disposable fixtures. Syntax, lint and an RFC 7677 SCRAM vector were verified.
- An initial administrative login stopped at database-log-safety before changing the role. The helper subsequently applied and checked logging protections only within the provisioning transaction. Five tests covered safety checks and rollback.
- A later real PostgreSQL attempt verified the dedicated login, minimum permissions, persistence and isolation across independent connections. Test rows were removed. Hyperdrive rejected the direct origin with HTTP 400 / code 2015, so that attempt's login was reverted.
- The Supabase session pooler provided an IPv4 alternative. Cloudflare accepted it with verified TLS, the registered CA, the dedicated user and query caching disabled. The local HYPERDRIVE binding was set.
- A temporary remote Worker diagnostic read through actual Hyperdrive and returned HTTP 200. It checked the dedicated role, no visible private totals without context, transaction-local context and cleanup after commit. This probe established read/context behaviour; separate direct PostgreSQL checks established writes. Application E2E remained pending.

## 2026-11-21 — First public Worker

- The owner authorised publication without additional costs and completed the additional Wrangler authorisation.
- The public URL became https://nutriflow.davi-furtado-df.workers.dev. Landing, registration, SPA routing and health returned HTTP 200. Anonymous goals access returned HTTP 401.
- Browser checks at 1440 × 900 and 390 × 844 covered navigation and registration validation. Unauthenticated history redirected to login.
- A direct live oats search returned HTTP 200 and five OFF candidates. The full Worker flow still awaited an operational OpenAI key.
- The application gained bounded request size, no-store API responses, per-account browser query state, interpretation limits, OFF response validation and source-URL normalisation.
- Real interpretation, confirmation email checks, final screenshots and report work were pending at this stage.

## 2026-11-21 — Authenticated production verification

- The owner supplied the OpenAI key through hidden local input. Verification checked the installed secret's name without exposing its value.
- Two temporary preconfirmed accounts exercised the public Worker and actual Hyperdrive. JWT use, onboarding, stored goals, initial dashboard and account isolation passed.
- Interpretation initially failed. A repeat classified the problem as AI_ACCESS. No meal was confirmed during those failed runs. Lint, TypeScript, 24 tests and compilation passed for the diagnostic change.
- A direct model/Responses check returned HTTP 200, while the earlier installed Worker key had failed with HTTP 401. The same validated entry was installed in one secure operation and the diagnostic route was removed.
- The next authenticated production run passed login, isolation, goals, real OpenAI extraction of two items, five OFF candidates, review, explicit confirmation, replay, history, correction and dashboard recalculation.
- Temporary accounts and data were removed. Confirmation-email delivery remained a separate check from the preconfirmed-account flow.

## 2026-11-22 — Initial screenshot collection and report

- Public health returned HTTP 200 without a new deployment for the collection.
- Nineteen screenshots used synthetic data, with ten desktop and nine mobile images. Correction detail overflowed at 390 px and was initially included only on desktop.
- OpenAI interpreted two foods in this collection. OFF returned no candidates in that run, so the review used manual values. The previous successful OFF run was separate evidence.
- An initial 11-page A2 PDF included tables, fields, keys, screenshots, tests, agentic evidence and a demonstration outline. It is a historical report, superseded by the later approved 21-page report.

## 2026-11-22 — Confirmation email and recovery

- An external registration email arrived, but its link initially opened localhost:3000 with access_denied and otp_expired. The owner corrected Supabase URLs and reported that the earlier account could sign in by password. The precise token-consumption cause was not established.
- The final implementation retained Supabase's default confirmation link. The proposed code-based template was withdrawn. Registration and resend use the same callback, with onward navigation for an established session and recovery for callback errors.
- Lint, TypeScript, 30 tests, build and dry run passed before the scoped publication.
- A deliberately invalid production token reached the public origin and the interface removed callback parameters and showed recovery at 1440 × 900 and 390 × 844.
- A fresh externally received confirmation link remained pending in this stage's original entry. Later owner-reported exploratory feedback confirmed receipt and account access. This does not establish every resend scenario as a real pass.

## 2026-11-22 — Nutritional coverage and reliability

- Direct legacy OFF searches returned HTTP 503 for examples including Nutella, Coca-Cola and red cabbage. Search-a-licious responded, with industrial or incomplete results for some generic foods.
- The first curated source check validated 50 PortFIR/INSA 7.1 records and 42 USDA SR Legacy records. These counts describe that stage; later selections contain additional records. CIQUAL 2025 was evaluated as an optional European source.
- Lookup state distinguished no result, incomplete nutrients and unavailability. Shared calculations respected the 100 g/ml basis, and the API blocked incomplete confirmation.
- Migrations 0003 and 0004 passed empty-database schema/RLS checks and were applied by the owner in Supabase.
- Lint, TypeScript, 45 automated tests, build and dry run passed. Production verification exercised five generic foods, Nutella, Coca-Cola, missing-data blocking, idempotent confirmation, correction, history and isolation before stopping at the final screenshot. Temporary accounts were removed.
- A browser reproduction traced correction-screen overflow to the datetime field's minimum width. Checks at 320, 390 and 1440 px passed after the fix, which was published.

## 2026-11-22 — Energy, alternative candidates and renewed review search

- The OFF adapter handled energy-kcal_100g as kcal and energy-kj_100g/energy_100g as kJ, converting with 4.184. Regression fixtures reproduced the suspect 738 kcal / 16 g protein / 3.1 g carbohydrate / 11.2 g fat combination and blocked unsupported suspicious values.
- A live reference check confirmed 169 kcal per 100 g for the selected PortFIR cooked skinless chicken. Commercial queries found four Way Up alternatives and a caramel-specific variant.
- Renewed search checked the draft owner/version and updated only the item. Migration 0005 restricted candidate UPDATE grants to the required fields. Database verification covered owned updates and cross-account/source-reference restrictions.
- Fifty-three automated tests, lint, TypeScript, compilation and dry run passed. Controlled browser checks exercised review at 390 and 1440 px.
- A read-only production audit found zero confirmed items and two suspect draft candidates. Existing user records were retained.
- Real production checks passed the generic foods, two commercial products, renewed bar search, proportional calculation, ownership/version checks, blocked incomplete confirmation, diary flows and isolation. Temporary accounts were removed.

## 2026-11-22 — Counted portions and older drafts

- Source checks found complete Way Up references with a documented 50 g unit. Selection applied the weight and recomputed per-100 values. Older drafts could retrieve missing measures by product code.
- Sixty automated tests passed, including flavour/quantity changes and rejection of a multipack's total weight as a single-unit weight.
- Controlled browser checks on the published interface verified four nutritional values, totals, missing-weight input and the grams sent on confirmation.
- UI and Worker conversions were aligned, including count abbreviations and older draft representations. Reference weights for egg/banana and an unresolved generic yogurt weight were checked.
- Sixty-seven tests, lint, TypeScript, compilation and dry run passed before publication.
- An authenticated production test reopened a synthetic draft, recovered the bar's 50 g measure and checked 213.5 kcal for caramel, 176 kcal for chocolate and 352 kcal for two chocolate bars. Yogurt required a supplied weight. The test meal was stored in grams and the temporary account removed.
- A further reproduction found that an older draft with both stored weights null did not retry detail lookup. Optional recovery was added for up to five missing measures. Sixty-eight tests passed, with controlled desktop/mobile checks using real OFF reference data.
- The owner's screenshot then showed the original bar case resolved in a real draft, with 50 g, 213.5 kcal, four populated nutrient fields and enabled confirmation.

## 2026-11-22 — Visual review

- The interface adopted the forest/cream palette, licensed local typography and the WebP landing image. Review presents source, documented weight, nutrients and confirmation together.
- Lint, TypeScript, 68 tests, build and dry run passed.
- Controlled browser checks covered eight screens at 320, 390, 820 and 1440 px, including flavour and quantity recalculation.
- The published landing, login, fonts, image and health endpoint responded. Published-interface checks at 1440 × 900 and 390 × 844 used controlled data without writing meals.

## 2026-11-22 — Generalised lookup and usability

- A real bread test exposed loss of the explicitly named retailer during extraction. The contract retained food identity, brand and original phrase, with brand grounding and provider-independent lookup rules.
- Bread measures separated documented slice weights from an unspecified commercial serving weight. The reviewed commercial example used a user-supplied 25 g per slice; the alternative USDA reference documented 32 g per slice. Coffee references used documented mass/volume data.
- Renewed item search preserved the draft and exposed no-match, incomplete and unavailable states. Displayed dashboard rounding and the signed-in homepage were checked. Mobile review actions followed the form.
- Ninety-six tests, lint, TypeScript, build and dry run passed. Edge desktop and WebKit mobile emulation at 375 and 390 px checked focus and reduced viewports.
- Eight of nine descriptions passed the production interpretation-to-storage round. A targeted English retest completed the ninth with two eggs represented by 100 g and two bread slices by 64 g, both using USDA references.
- The production smoke also checked schema metadata in read-only mode, signed-in homepage, history, totals, correction, replay and account isolation. Temporary accounts were removed.

## 2026-11-22 — Operational safeguards

- The published interpretation route returned 401 for missing/invalid sessions, and unauthenticated nutrition search returned 401. Bodies above 64 KiB returned 413. Descriptions were limited to 4,000 characters before interpretation.
- OpenAI requests used a 16-second timeout and zero automatic retries. Worker rate limits were approximately four requests per minute, per user and location, with separate interpretation, renewed-search and optional measure-recovery counters.
- Controlled tests covered preservation of typed descriptions and review edits after provider failures, missing/failing limiters and Retry-After behaviour. Saving a review did not repeat measure lookup.
- Production metadata and seven public frontend files were inspected for credential exposure, with public files matching the audited local build. Ignored environment files remained outside Git.
- One hundred and twelve tests, lint, TypeScript, build and dry run passed before publication. Public HTTP checks and controlled Edge/WebKit review checks at 375 and 390 px passed.

## 2026-11-22 — Regional names and compound descriptions

- Earlier real searches had failed for bean drainage and a regional potato name. The lookup separated identity, variety and preparation and normalised pt-PT, pt-BR and English terms.
- Added references were checked against PortFIR and USDA SR Legacy. Regressions distinguished broth/grain, potato/sweet potato and material preparation differences. A cooked-bean reference without documented drainage required approximate-reference selection. A verified steamed-broccoli reference was not found.
- The final recorded suite had 133 passing tests, retaining the earlier 112. Lint, TypeScript, build and dry run passed. Controlled responses exercised incompatible broth/soup/raw-bean and sugar claims.
- The public Worker completed eight descriptions through real interpretation, source/nutrient storage and retrieval. A real-session browser check at 390 px exercised bean selection, the approximation warning and values.
- History, dashboard, isolation, replay and correction passed. Two temporary accounts were removed. Chicken overlapped with the earlier nine-description round, so those rounds are not 17 unique independent acceptance tests.

## 2026-11-22 — Approved report and final local consolidation

This entry supplements the earlier runtime log with the owner-approved report/consolidation evidence from the project conversation.

- The final English A4 report has 21 pages. Its data dictionary was checked against a read-only production catalogue export. Public screenshots were captured directly; final authenticated-interface figures used isolated browser-only demonstration data. Earlier production tests independently established actual writes and reads.
- The owner approved the report and requested exactly two title changes on pages 20 and 21. The updated export was checked page by page against the approved original. Visible changes were confined to the title areas.
- Final local consolidation created `adb00dd`, preserving the seven-commit A2 history, migrations 0002–0005, application code, technical documents and the approved PDF/source.
- The approved final PDF (private A2 archive) is protected by the release tag. The original course briefs remain in references/.

## 2026-11-26 — Commercial search incident and presentation context

This entry records subsequent diagnostic evidence from the project conversation. It does not revise the A2 test results.

- The owner reported commercial lookup unavailability immediately before a presentation. Read-only diagnostics reproduced HTTP 400 responses for the brand/country search filters used by the adapter.
- Plain-text search could return a product without nutrients even though its individual OFF record remained complete. A local execution of the unchanged adapter reproduced this incompatibility.
- The public health endpoint responded HTTP 200. The historical Cloudflare log query returned 403, and the short live-tail window captured no relevant request. Diagnosis therefore relied on direct provider/adapter reproduction.
- Selected Portuguese beverage references were found by the unchanged adapter with complete values in separate checks. They were alternatives for that moment, not a general resolution of the commercial-search problem.
- The owner also described one external exploratory participant using an iPhone. Reported findings included clear navigation, successful email/account access, saved history and difficulty with food matches/portions. Developer-led observations remain a separate evidence category.
- No code or deployment correction was performed during that diagnostic task. The OFF issue remains a recorded limitation.

## 2026-12-12 — Isolated repository and GitHub preparation

- The owner authorised preserving name/email in the academic private repository. A separate local NutriFlow checkout excluded other MESG work.
- Seven A2 commits were preserved. The tag assignment-2-final points to adb00dd and codex/assignment-3 was created from it.
- A reachable-history audit covered 211 blobs and parsed the tracked PDFs. The three historical PostgreSQL credential examples used replace_me with localhost or your-project.supabase.co. No real secret was found by that audit.
- Only master, codex/assignment-3 and assignment-2-final were published to the private repository. Internal Codex references and unrelated academic work were excluded.
- GitHub Actions was disabled before the initial push. Verification found zero workflow runs, deployments and webhooks at setup.
- A fresh local frontend build matched seven published files byte for byte, and public health returned HTTP 200. This checked frontend correspondence and liveness rather than every backend flow.

## 2026-12-12 — README update

- The owner authorised a README-only documentary update on both relevant branches.
- Commit `05c19b9` added the product overview, existing public-interface image, local setup, architecture, verification and A3 preparation status. Its changed-file list contained only README.md.
- Relative targets, package commands, environment-variable names and fictitious examples were checked. GitHub Markdown rendering and both remote README contents were verified.
- The A2 tag stayed intact and Actions stayed disabled. The later audit found mojibake in the README, addressed by the documentary reconciliation below.

## 2026-12-12 — Software Best Practices audit

- The supplied lecture PDF dated 11 December 2026 was located and all 50 PDF pages were read. The owner made it a mandatory reference for A3.
- The read-only audit inspected the code, the eight named project guides and GitHub metadata.
- Findings included mixed MealService responsibilities, uneven boundary validation, incomplete provider diagnostics, stale planning claims and absent formatter/hook configuration.
- GitHub returned zero PRs and only the owner as a direct collaborator. Actions was disabled. Branch-protection and ruleset queries returned a plan restriction.
- The audit made no claim of Cláudia review or contribution. The 133-test baseline was inspected through source and historical evidence, without rerunning the runtime suite.
- Iskra source/documentation and the joint value flow and REST contract remained pending.

## 2026-12-12 — Documentation reconciliation for A3

**Authorisation — documentation only, published to codex/assignment-3 without merging into master.**

- Davi authorised changes to README.md, AGENTS.md, ARCHITECTURE.md, SPEC.md, DECISIONS.md, TEST_PLAN.md, TRACEABILITY.md and DEVELOPMENT_LOG.md.
- Agent-assisted work reconciled the eight guides in English, repaired README character encoding, retained superseded ADRs and identified the actual pg/Hono/Supabase implementation.
- Commit `ad80ebc` reconciled the delivered architecture, specification, README and historical decisions.
- Commit `a830e12` documented the course-derived rules, collaborative workflow, evidence types and A3 test obligations.
- Commit `ab78801` corrected UTF-8 conversion issues found while validating the updated technical guides.
- The final documentary commit translates and reconciles this log, preserving the historical sequence, failures, results, original pending states and contribution boundaries.
- Documentary verification passed strict UTF-8/LF, Markdown targets/anchors (50 local targets), placeholder checks, the eight-file scope, preservation of the historical ADRs and agreement with the current catalogue counts. Protected-reference and SHA-256 checks confirmed the unchanged A2 tag, master reference and PDF. Runtime tests were not rerun and live-service writes were not performed during this task.
- No partner contract or implemented Iskra capability is claimed. Joint analysis, identity/authentication, payload ownership, failure semantics and the end-to-end value flow still require agreement.
- These preparatory commits have owner authorisation. An independent Cláudia review has not occurred and is not simulated. Future feature PRs follow the review rules in AGENTS.md.

The exact command outcomes and published hashes for this documentary task are reported in the completion response. Subsequent implementation requires the separate contract-approval gate in SPEC.md.


## 2026-12-15 — First authorised reciprocal staging deployment

Published only the isolated NutriFlow Worker and Iskra `/a3-staging` artifact. Hosted diagnosis proved two Workers transport incompatibilities: passing global fetch as an instance method caused Illegal invocation; redirect:error required the fetch_redirect_error compatibility flag for the retained date. Fixed the receiver and staging compatibility setting without changing production or weakening redirect protection. The independent staging rate-limit namespace is explicit.

Real hosted evidence: Supabase password/JWT login; Hyperdrive goals persistence/isolation; actual Iskra teacher-form activity save; structured g/ml context exchange; official nutrition lookup/review; durable confirmation through a controlled staging partner interruption; successful reciprocal HTTPS snapshot, retry and exactly one association; Iskra results and persistent feedback recovered in NutriFlow; cross-account import/edit refusal; expired code/grant refusal and renewal preserving the confirmed identity/comment. Expiry was injected only into scoped synthetic Iskra timestamps. Personal diary and the dashboard for the same date remained unchanged (the baseline diary is empty). Existing local populated-diary regression evidence is separate.

Real Edge browser checks passed at 1440 and 390 px: login, confirmed workspace, real Iskra feedback and no horizontal overflow. Automated checks after changes: 184 tests (4 contract, 148 API, 32 web), typecheck, lint and staging build passed. Only synthetic demo fixtures remain in staging; credentials are protected outside Git. Temporary administrative API inputs were removed and the admin key was never installed in the Worker. Joint v0.4 confirmation and genuine review remain release gates. No production deployment/migration, A2 change or merge occurred.


## 2026-12-15 — Workshop 4 acknowledgement reconciliation

Hosted inspection found the same confirmed analysis and snapshot in Iskra workshop 4 and NutriFlow, but NutriFlow still marked delivery pending. Retrying preserved its analysis ID and reconciled delivery; Iskra held exactly one association. The current idempotent acknowledgement is HTTP 200, matches the activity/analysis, validates its version/timestamp and completed in 99 ms. Original failure telemetry did not retain whether the lost acknowledgement was caused by timeout or response validation; no specific transport cause is asserted.

The confirmation handler now performs an authenticated, grant-scoped review after submission failure and marks delivery complete only when HttpIskra verifies the same confirmed analysis. No match or unavailable partner retains pending delivery. Focused partner tests (15) pass, including acknowledgement loss after remote commit, no duplicate resubmission, mismatch refusal and the existing true-failure retry. API typecheck, focused lint and staging build passed. Hosted retry, unchanged snapshot/count, fresh pending_review persistence for workshop 4, existing pedagogical-comment retrieval and Claudia's real browser delivered state were verified. Her activity has no pedagogical comment yet; none was fabricated or overwritten. Only NutriFlow staging was deployed; no Iskra code/schema, accounts, API contract, production or A2 changes.
