# Architecture Decision Record

## A3 internal slice and proposed contract resolutions — 12 December 2026

**Authorised locally:** independent educational aggregate/repository/use case, reused real nutrition providers and existing auth, simulated Iskra behind a narrow interface. The feature is disabled by default; migration 0006 is not applied in production. No broad MealService refactor, partner endpoint or OpenAPI change is included.

The following are **recommendations awaiting joint approval**, not unilateral contract amendments:

| Ambiguity | Recommended resolution | Rationale and technical impact |
|---|---|---|
| Creation versus renewal before code redemption | Separate access establishment from analysis: allow code-only access for both new/existing activities; atomically redeem/replay and persist binding before any providers. Return an empty retained draft when no recipe exists; submit text/analyse in the next explicit action. Propose a text/analysis variant on the existing draft PATCH rather than another partner endpoint. | The activity cannot always be identified before redeeming its opaque code. Never require re-extraction to renew. Changes the NF request/flow schema and validation sequencing; Iskra redemption still returns context/grant. Durable replay key is needed for a lost redemption reply. Internal open/analyse actions already implement this separation without claiming v0.3 compliance. |
| Recovered confirmed analysis lacks draft ID for resend | Include the original stable `draftId` (workspace reference) in every Confirmation/recovery response; preserve a separate immutable analysis ID and stored submission key. | A page reload can locate the existing confirmation endpoint without creating another analysis. Small response/schema/UI mapping change, no extra endpoint. The internal implementation uses stable educational recipe.id for this purpose. |
| Generic operation descriptions conflict over auth, expiry and timeout | Specify per-operation rules: NF owner JWT for internal routes; directional service key plus scoped activity access for partner routes. Owner-local readback stays available; cached feedback explicitly fresh/stale/unavailable. Simple calls 5s, enclosing association 8s with nested snapshot fetch capped at 5s; provider budget separately bounded. | Prevent treating renewal/cache reads as extraction or blocking owner readback on an expired grant. Primarily a specification/test clarification, followed by bounded adapter tests; no new architecture or endpoint. Real grant enforcement is not simulated as implemented. |

The minimum internal recipe limit is 20 items and 100 servings; reconcile these conservative limits with the jointly approved external schemas before real transport work. Do not copy fictional provider data or local preview-auth tooling into runtime code. Cláudia's concept approval does not constitute API, implementation review or deployment approval.

## Reading this record

The original A2 decisions are retained below in English. Their status separates the accepted rationale from proposals replaced during implementation. The delivered architecture is described in [ARCHITECTURE.md](ARCHITECTURE.md).

The final A2 baseline remains `assignment-2-final` at `adb00dd`. The 12 December documentation reconciliation describes the existing code and does not change it. *Software Best Practices*, 11 December 2026, is mandatory for A3. The Iskra contract remains pending joint approval.

## ADR-001 — Modular monolith

**Status — accepted and implemented.**

A single backend deployment groups business responsibilities and shares PostgreSQL transactions. This fits an individual MVP and the subsequent two-person collaboration without the operational cost of distributed services. The Worker serves the React assets and Hono API. Internal boundaries need incremental improvement where responsibilities are mixed.

## ADR-002 — React, Fastify/Node and PostgreSQL

**Status — historical, superseded by ADR-012.**

The initial proposal combined React/Vite, Fastify on Node.js and PostgreSQL. It provided a shared language across browser and server but assumed a server runtime outside FEUP's PHP hosting. Hono on Cloudflare Workers replaced the proposed Fastify backend.

## ADR-003 — Application-owned opaque session cookie

**Status — historical, superseded by ADR-012.**

The proposal used local Argon2id hashing, a random session token stored as a hash and a secure cookie. It implied application-owned user/session tables and CSRF handling. The implementation delegates identity to Supabase Auth and validates bearer JWTs in the Worker. Supabase manages browser-session persistence and refresh.

## ADR-004 — Separate draft and confirmed diary

**Status — accepted and implemented.**

Interpretation and review use draft tables. Explicit confirmation creates a meal and its items transactionally. This protects daily totals from unconfirmed interpretations and preserves the original description for recovery. Drafts include expiry metadata. A complete automatic cleanup lifecycle has not been demonstrated by the audit.

## ADR-005 — Derived daily totals

**Status — accepted and implemented.**

Confirmed item values are aggregated through the `meal_totals` view and dashboard queries using the profile's local day. Corrections update the items and the UI refreshes the derived result. This avoids maintaining a second mutable calorie counter.

## ADR-006 — Nutritional provenance snapshot

**Status — accepted and implemented.**

A confirmed item retains its reference, source, retrieval time and nutritional snapshot where applicable. Historical diary values remain reproducible when an external record changes. Snapshot duplication is deliberate persistence of evidence.

## ADR-007 — Structured OpenAI interpretation

**Status — accepted and implemented.**

The backend calls the Responses API with a versioned prompt, structured output, local schema validation, bounded output and a timeout. It extracts food identity and portions. Nutrient values come from sources or explicit user corrections. Real execution requires a configured server-side key and credit. Historical production checks established the integration, with results recorded in [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md).

## ADR-008 — Portuguese nutritional priority and complementary providers

**Status — accepted and implemented.**

Bundled PortFIR/INSA 7.1 references cover selected Portuguese generic foods. USDA SR Legacy complements coverage and documented portions. Open Food Facts supplies commercial-product lookup. Sources retain attribution and their measurement basis. Missing data blocks incomplete confirmation.

CIQUAL was evaluated as a possible complementary source during A2 and remains unimplemented. Coverage is limited by the bundled selections, reference preparation and external record quality. The later OFF search compatibility issue is recorded in ADR-014.

## ADR-009 — Defer Firecrawl

**Status — accepted scope exclusion.**

Retailer-site scraping was deferred to control scope, cost and provenance risk. Voice, photo logging and micronutrients also remain outside the delivered MVP. A3 preparation does not approve any of these additions.

## ADR-010 — Versioned SQL and proposed Drizzle access

**Status — partially implemented; Drizzle access superseded by the delivered `pg` implementation.**

The A2 plan approved readable SQL migrations and proposed Drizzle for typed access. Versioned migrations were implemented. Runtime repositories and services use parameterised `pg` queries through the transaction helper. Drizzle remains in the dependency manifest but is unused by that data access. This reconciliation records the difference and does not remove a dependency or refactor persistence.

## ADR-011 — External hosting through containers

**Status — historical, superseded by ADR-012.**

The initial hosting proposal considered a frontend/API deployment in containers, managed PostgreSQL and possible CI deployment. The final implementation uses Cloudflare Workers with static assets and Supabase. Automatic publication is not configured in the GitHub preparation.

## ADR-012 — Cloudflare Worker and Supabase

**Status — accepted on 16 November 2026 and implemented.**

The user approved React/Vite assets and a Hono API in a Cloudflare Worker, Supabase Auth and Supabase PostgreSQL through Hyperdrive. This replaced ADR-002, ADR-003 and ADR-011. The original approval also named Drizzle, whose implementation status is clarified in ADR-010.

Provisioning selected the Supabase session pooler after Hyperdrive rejected the direct origin. The dedicated role uses verified TLS and Hyperdrive query caching was disabled for ownership-context and consistency requirements. The browser has no direct access to private domain tables.

Supabase-managed email confirmation retains the default email presentation. Identity configuration and versioned migrations were applied by the project owner with technical guidance. Secure local provisioning and testing are documented separately from deployment.

## ADR-013 — A3 collaboration and integration approval

**Status — approved development constraints; partner contract pending.**

The owner authorised documentation preparation for integrating NutriFlow with Iskra, developed by Cláudia Carvalho. Implementation awaits analysis of both systems, a shared value flow and approval of the REST API contract.

A3 retains the modular monolith, reuses the nutritional logic and will isolate partner communication behind a small interface and adapter appropriate to the approved use case. Authentication, permissions, payloads, consistency, retries and identity mapping are open decisions.

The agreed workflow uses short-lived branches, Conventional Commits, PR descriptions, tests and genuine review by the other member before merging into `master`. GitHub Actions remains disabled. The private repository's current plan restricts branch-protection/ruleset features, so the review rule requires an explicit team procedure. No review or contribution is attributed to Cláudia without evidence.

The owner separately authorised the current documentation-only commits to be published on `codex/assignment-3`. They are preparatory work and do not constitute a reviewed integration or permission to merge into `master`.

## ADR-014 — Recorded technical debt

**Status — observed limitations; remediation pending scoped approval.**

The 12 December read-only audit found:

- Mixed SQL, orchestration and concrete adapter creation in `MealService`.
- Uneven route-ID validation and frontend response casts without runtime parsing.
- OFF search contract errors classified as unavailability, with incomplete provider diagnostics.
- Minimal unexpected-error logging, without the provider/status/duration context needed for partner diagnosis.
- No configured formatter or pre-commit verification hook.
- No jointly verified NutriFlow–Iskra test environment or approved partner contract.
- Legacy planning claims in current documentation, addressed by this documentary reconciliation.

These findings are not evidence of completed fixes. Refactoring is considered only when required by an approved change, in small separately tested commits. Additional services, queues, circuit breakers or authentication schemes require a demonstrated need and a separate decision.

## ADR-015 — Structured Iskra recipe context and provisional reciprocal transport

**Status — owner-authorised local implementation; external agreement pending (14 December 2026).**

Use the existing redemption/context response for recipe title, instructions, servings and name/quantity/unit ingredients. Do not extract already structured ingredients with OpenAI. Retain the source recipe and allow teacher corrections through the existing lookup/review pipeline. No additional inter-application operation is proposed: the four v0.3 operations remain sufficient. `Activity.recipe` is a proposed extension, not a unilateral OpenAPI amendment.

Resolve access-before-analysis by persisting the grant/binding first. Preserve stable workspace ID, analysis ID and submission key through recovery and renewal. Supabase JWT protects internal routes; independent directional application keys plus a scoped expiring grant protect partner calls. The code only delegates access; it does not prove that the two logged-in accounts belong to the same person. All three external decisions still need joint acceptance.

The local Iskra proposal uses hashed five-minute single-use codes, idempotent redemption replay, 24-hour grants with current teacher ownership checks, persistent pending_review/feedback, version checks and no network call inside SQL transactions/session locks. The upstream seven-day short workshop code is not accepted as an integration credential. No unilateral hosted security change is made.

## ADR-016 — Reciprocal v0.4 implementation and release gate

**Status — owner-authorised implementation in both feature branches; joint confirmation/release pending (14 December 2026).**

The owner reports Cláudia's explicit authorisation. Both original Iskra PR heads are retained as ancestors, with no merge to main. docs/integration/openapi.yaml v0.4 now records the four implemented partner operations and structured recipe context. Copies are byte-identical across repositories. The original v0.3 is preserved outside Git. Code/context, scoped grants, per-operation authentication and recovery decisions are implementation candidates awaiting joint confirmation, not fabricated approval.

Use a five-minute high-entropy code in a URL fragment, preserve the permitted education destination through login and remove the fragment after import. Only an attempt UUID/fingerprint may persist for retry; no raw code/grant is stored in browser storage. The existing nutritional pipeline receives structured ingredients directly. No SSO/human-identity equivalence is asserted. Keep one immutable analysis per activity; version conflicts require teacher coordination rather than silent replacement. Hosting migration/deployment and actual-host acceptance remain separately authorised gates.
