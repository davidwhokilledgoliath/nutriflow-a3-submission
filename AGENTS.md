# NutriFlow development rules

## Scope and current gate

These rules apply to contributors and coding agents working on NutriFlow.

The current authorisation permits A3 implementation in both NutriFlow and Iskra feature branches, preserving Cláudia's work and the A2 baseline. Publish validated feature commits and draft PRs only. The owner reports Cláudia's explicit cross-repository authorisation. OpenAPI v0.4 is the executable implementation candidate; record decisions for joint confirmation without blocking independent implementation. No main/base merge, production deployment/migration, A2 tag change or fabricated human review is authorised. Release requires delegated hosting access, security checks, backups and explicit authorisation.

## Mandatory course reference

Use *Software Best Practices*, taught on 11 December 2026, as a mandatory technical reference. The supplied source is `ASI_26_27_-_Software_Best_Practices_-_11_12_2026.pdf`, 50 PDF pages. It is held outside this repository. Obtain it from the project owner when needed.

Apply the course guidance on code smells and principles (PDF pp. 4–16), architecture (pp. 18–27), Git/review/refactoring (pp. 29–38), security and logging (pp. 40–47), and AI-generated code ownership (pp. 48–49). The rules below make that guidance actionable for this project.

## Sources of truth

- [SPEC.md](SPEC.md) defines delivered behaviour and the A3 approval gate.
- [ARCHITECTURE.md](ARCHITECTURE.md) describes the actual runtime and boundaries.
- [Versioned SQL migrations](data/migrations/) define executable database changes. [DATA_MODEL.md](DATA_MODEL.md) is historical supporting context.
- [DECISIONS.md](DECISIONS.md) distinguishes accepted, implemented, superseded and pending decisions.
- [TEST_PLAN.md](TEST_PLAN.md) defines evidence types and verification expectations.
- [TRACEABILITY.md](TRACEABILITY.md) maps requirements, limitations and evidence.
- [DEVELOPMENT_LOG.md](DEVELOPMENT_LOG.md) records work and actual results.

Check claims against the implementation. Record conflicts and ask for a decision if they affect scope, behaviour or the integration contract. User instructions for the current task take precedence over a historical gate.

## Architecture and code quality

- Retain the modular monolith and the current presentation, business, data-access and provider responsibilities.
- Apply KISS and YAGNI. Introduce abstractions or services only for a demonstrated requirement.
- Apply DRY to knowledge and business rules. Reuse shared validation and nutritional calculations before adding a second implementation.
- Use small, intention-revealing functions, guard clauses and limited parameter lists. Name constants where a literal encodes policy.
- Keep HTTP handlers thin. Keep SQL and external transport details behind focused boundaries as affected code evolves.
- Apply SOLID proportionately. Use small interfaces, substitute adapters in tests and inject dependencies where an approved change needs that seam.
- The current MealService mixes SQL and orchestration. Improve only the portion necessary for an approved change, with regression evidence.
- Isolate the future Iskra transport behind a small partner interface and adapter after contract approval.
- Comments explain decisions, constraints and workarounds. Remove misleading comments when the associated code changes.
- Use camelCase for TypeScript functions/variables, PascalCase for components/classes/types, UPPER_SNAKE_CASE for policy constants, snake_case in PostgreSQL and kebab-case for HTTP resource names.
- Follow existing feature-folder conventions and the two-space UTF-8/LF settings in `.editorconfig`.
- ESLint and TypeScript checks are configured. A formatter and pre-commit verification hook are recorded gaps. Adding either requires its own scoped task.
- Keep behaviour-preserving refactoring in separate small commits from features and fixes.

## Business and security invariants

- Validate untrusted data on the server at every relevant boundary, including the partner response. A TypeScript cast does not validate JSON.
- Preserve explicit meal review and confirmation before diary writes.
- Preserve source attribution, measurement basis, missing-data semantics and documented portion conversion.
- Filter private resources by the authenticated owner in the query and preserve transaction-scoped RLS context.
- Use parameterised SQL and transactions for related writes.
- Retain expected-version checks and the existing confirmation replay behaviour. Define partner idempotency separately when the approved operation requires it.
- Derive daily totals from confirmed items.
- Use HTTPS for deployed service communication. Grant each application, database role and credential only its required permissions.
- Keep secrets in secure environment configuration. Commit examples with fictitious values only.
- Keep secrets, tokens, cookies, connection strings and personal data out of prompts, screenshots, logs and errors.
- Log safe structured event context, request identifiers, outcome and bounded timing when implementing partner diagnostics. Current diagnostic limitations are listed in ARCHITECTURE.md.
- Use explicit timeouts and actionable errors. Retry only when the operation's contract makes repetition safe.
- Partner unavailability must preserve the original NutriFlow flows and the user's entered data.
- Keep development, test and production credentials and data separate. A jointly verified integration test environment is pending.
- Schema changes require versioned migrations and their own approval. Credentials and production configuration are managed outside source changes.

## Git and collaboration

1. Keep `assignment-2-final` unchanged. The A3 integration base is `codex/assignment-3`; `master` is the stable main branch. Internal educational work is checkpointed on `codex/feat-educational-internal` pending genuine human review and a separately authorised merge.
2. Agree the PR target before starting. Create short-lived branches such as `codex/feat-<topic>`, `codex/fix-<topic>` or `codex/docs-<topic>` from the agreed base.
3. Inspect and update from the shared base before publication. Resolve conflicts deliberately with the other member and rerun affected checks.
4. Use Conventional Commits, for example `feat: ...`, `fix: ...`, `refactor: ...`, `test: ...` and `docs: ...`. Each commit has one logical change.
5. Read the diff, check for sensitive content and run proportionate verification before publishing.
6. Open a PR stating the problem, decision, affected contract, verification results and remaining limitations.
7. The other member performs a real human review. Obtain at least one approval before integrating the PR. Record required fixes and their resolution.
8. Keep master working. Integration into master requires the agreed checks and review, plus approval for that release step.
9. Record individual contributions truthfully. Attribute authors, reviewers, tests and agent assistance only when supported by actual work.
10. GitHub Actions is currently disabled. Use documented local checks and attach their results to PRs. The current private-repository plan restricts branch protection, so the review rule is also a team procedure.

The owner explicitly authorised the present documentation-only commits to be published directly to `codex/assignment-3`. This exception covers the named documentary task and does not approve a master merge or future feature work.

## Verification and acceptance

For each approved code change, identify the requirement and acceptance criterion, add proportional regression/contract tests and run `pnpm lint`, `pnpm typecheck`, `pnpm test:run` and `pnpm build`. Preserve the 133-test A2 baseline unless an explicitly justified test change is approved.

For documentation-only work, validate links, encoding, claims, examples, the exact file scope and protected references. Runtime tests are unnecessary unless the change raises a specific implementation concern.

For later integration work:

- Exercise authentication, authorisation, missing/inconsistent data, provider failure, timeout, duplicates and concurrency as applicable.
- Validate a migration on an isolated empty database when a schema change is approved.
- Review loading, empty, error, retry and success states for affected screens.
- Check desktop and 390 × 844 behaviour for UI changes.
- Distinguish automated mocked tests, isolated database integration, live external lookups, real production verification and exploratory human testing.
- Record date, commit, command, environment, dependency mode, outcome and remaining limits.
- A screenshot demonstrates a screen. Persistence and real provider operation need their own evidence.
