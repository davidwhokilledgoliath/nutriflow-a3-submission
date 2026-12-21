# Submission verification

The public-facing source snapshot preserves the deployed A3 behaviour. It omits the private Git history, local and hosted credentials, populated SQL exports, A2 report source and screenshots, course PDFs, and automatic workflows. Local installation and verification do not require deployments or hosted database migrations.

- NutriFlow frozen dependency installation succeeded. The fresh snapshot run passed 186 tests across contracts, API and web. Type checking, ESLint and the build passed. Wrangler ran in dry-run mode; a later snapshot-only sanitisation replaced the binding identifier with a dummy ID.
- Iskra clean dependency installation succeeded. The reciprocal runner passed 14 scenario groups, including 46 native PHP assertions, using ephemeral loopback HTTPS and isolated PostgreSQL engines. The snapshot test was updated to follow the shipped one-click redirect.
- The structure-only Iskra schema has no COPY blocks, INSERT statements or password hashes and was validated against an empty isolated PostgreSQL engine. The populated schema.sql and schema_alwaysdata.sql exports are excluded.
- Both copies of OpenAPI 0.4.0 are byte-identical. The reciprocal suite validates real test messages against this contract.
- The recorded 184-test full suite and the separate 15 focused recovery checks are prior development evidence. See [technical closure](docs/integration/A3-TECHNICAL-CLOSURE.md) for staging verification, limitations, individual contributions and AI assistance.

The public snapshots are separate from the deployed applications. Use only a development database, synthetic identities and new local credentials when reproducing the workflow.

Public-release preparation: the optional PortFIR catalog was cleared because public Git redistribution permission could not be verified. The revised API suite passed 143 tests, including synthetic adapter coverage and USDA fallback. API type checking, lint and the build with Wrangler dry run also passed. See [local PortFIR setup](docs/integration/PORTFIR.md).
