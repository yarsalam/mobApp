# Package 9 — SEO/AEO execution plan

**Date:** 2026-12-29  
**Status:** IN PROGRESS — implementation is not acceptance PASS  
**Scope:** AI-011, AI-012, AI-013, AI-015  
**Excluded:** AI-014 Campaign Uplift (not part of the current Package 9 scope)

## Acceptance policy

This plan is derived from the five QA reference documents:
- `AI_INVENTORY_MATRIX.md`
- `RELEASE_QA_ACCEPTANCE_LEDGER_2026-12-01.md`
- `RELEASE_QA_COVERAGE_MATRIX_2026-12-01.md`
- `RELEASE_QA_SPECIFICATION.md`
- `AI_IMPLEMENTATION_ROADMAP.md`

A route, health response, unit test, or UI card is not sufficient for PASS. Acceptance requires a real product consumer, matching Backend/Python contracts, valid source provenance, persistence where required, truthful failure states, security/input validation, and the evidence specified below. Previously accepted tests must not be rerun unless related source or environment changes.

No synthetic Search Console, analytics, keyword, AEO, competitor, or backlink data may be introduced to make a feature appear complete.

## AI-011 — SEO Forecast

**Current disposition:** PARTIAL.

### Existing bounded implementation
- Forecast input validation and a minimum of 14 daily observations are recorded in the Package 9–15 implementation branch.
- Provider failures are intended to be explicit; source/model provenance is surfaced.
- Registration counts are a registration proxy, not organic search visits. Operator-supplied series remain unverified and must be labelled as such.
- Search Console remains the source of truth for Google keyword/page ranking data; no fabricated ranking fallback is permitted.

### Remaining work
- [ ] Verify the active NestJS-to-Python forecast method, path, request schema, response schema, timeout, and failure mapping.
- [ ] Keep registration-proxy forecasts explicitly separate from organic-search forecasts; do not relabel one as the other.
- [ ] Require sufficient daily observations and a reproducible historical backtest before presenting a forecast as validated.
- [ ] Preserve source, time window, model/version, horizon, confidence/uncertainty, and unavailable reason in the Admin result.
- [ ] Verify the Search Console ranking route distinguishes provider failure from a successful empty result. A local request on 2026-12-29 returned HTTP 403 from Google; the site/DNS had also been moved by the owner. This is an observed environment result, not proof that historical Search Console data was deleted or that DNS movement alone caused the 403.
- [ ] Verify Admin renders provider failure distinctly from no data; do not show zero-valued KPI metrics as actual measurements when the request failed.

### PASS evidence
- NestJS/Python contract tests and provider-failure tests.
- Backtest against a held-out historical window with a documented error metric and source provenance.
- Admin consumer test showing available, no-data, and unavailable states.
- Live provider verification only if a real, authorized source is available. If not, record BLOCKED/UNAVAILABLE rather than inventing data.

## AI-012 — SEO Recommender

**Current disposition:** PARTIAL / NOT READY.

### Existing bounded implementation
- Admin distinguishes SEOScoreEngine next actions from collaborative recommender output.
- The API reports `not_ready` until a verified interaction source and training lifecycle exist.
- The existence of Python `/recommend`, `/train`, or `/health` endpoints does not prove a real training pipeline.

### Remaining work
- [ ] Identify and verify actual SEO-content interactions (for example, content view/save/publish/performance events) and their event definitions; do not substitute unrelated user/profile interactions.
- [ ] Define provenance, ownership, deduplication, rating/feedback semantics, minimum sample size, and time window for training records.
- [ ] Add a real, controlled training trigger/call site with authorization, idempotency, job status, and failure reporting.
- [ ] Verify trained model identity/version, evaluation metrics, and persistent model storage across container recreation.
- [ ] Connect recommendations to a real Admin content workflow with evidence and actionable fields.
- [ ] Keep the API `not_ready` and the Admin state explicit until all prerequisites are satisfied.

### PASS evidence
- Provenance-complete interaction fixtures from the real event contract.
- Training-trigger, minimum-sample, insufficient-data, untrained-model, and provider-failure tests.
- Model persistence/reload test and model metadata.
- Admin end-to-end recommendation workflow; no static/popularity fallback represented as personalized AI.

## AI-013 — AEO Tracker

**Current disposition:** PARTIAL; provider is currently unavailable.

### Existing bounded implementation
- AEO checks return per-prompt provider status; failed checks are excluded from mention-rate calculation.
- All-failed provider responses are represented as unavailable rather than a zero mention rate.
- History is read from persisted snapshots and displayed in Admin; broad dashboard refresh does not initiate generic external prompts.
- Python history now distinguishes a successful empty history (HTTP 200 with an empty list) from Redis/history storage failure (HTTP 503); all 9 AEO Python contract tests passed in GitHub Actions on the current PR head.
- The current Python provider implementation depends on OpenAI. The API key is not configured in the current environment; do not add a key or switch providers without a separate product decision.

### Remaining work
- [ ] Keep provider failure, successful no-mention, no persisted snapshot, and Redis/history failure as distinct states.
- [ ] Verify Redis connection and history persistence/readback using a controlled test brand and non-sensitive prompts.
- [ ] Verify history survives the intended service/container lifecycle and respects retention limits.
- [ ] Validate brand/prompt lengths, count limits, URL/source citation contract, request timeout, service authentication, and Admin authorization.
- [ ] Keep checks explicit/on-demand; do not trigger generic paid prompts on every dashboard refresh.
- [ ] When the provider is unavailable, preserve the explicit unavailable state and do not synthesize answers or mention rates.

### PASS evidence
- Python provider contract tests for success, partial failure, and all-failed cases.
- Redis history write/read, empty-history, Redis-unavailable, retention, and restart-persistence tests.
- NestJS/Admin contract and authorization tests.
- Repeatable operator-triggered run with source/provider/model/time evidence, if a provider is legitimately available.

## AI-015 — Backlink Quality

**Current disposition:** SOURCE GAP / UNAVAILABLE.

### Existing bounded implementation
- TrustFlow/PageRank and topic-similarity helpers exist.
- Missing embeddings, PageRank non-convergence, or provider failures must not become zero or uniform quality scores.
- Health is not backlink quality.
- No verified backlink graph/source collector or real Admin scoring consumer is currently established.

### Remaining work
- [ ] Select and authorize a real backlink data source/collector; record provider, retrieval time, source URL, target URL, canonical domain, and collection window.
- [ ] Validate graph edges, deduplication, redirects/canonicalization, trusted-seed provenance, spam/noise handling, and missing-data semantics.
- [ ] Validate PageRank/TrustFlow convergence and topic relevance with known fixtures and calibrated expected ranges.
- [ ] Build a real consumer that passes source evidence into the scoring service and displays explainable components in Admin.
- [ ] Keep score unavailable when graph/source evidence is absent; do not infer graph edges from health or domain names.

### PASS evidence
- Source-collector contract/security tests and provenance assertions.
- Graph algorithm tests including empty graph, disconnected graph, invalid edge, non-convergence, and trusted-seed cases.
- Topic similarity tests with valid and unavailable embedding provider cases.
- Admin integration using a real or explicitly controlled source dataset.

## Cross-cutting Admin/Backend work

- [x] Consolidate SEO navigation to one Admin entry and redirect the legacy duplicate page.
- [x] Route content ideas and high-intent content to distinct Backend operations.
- [x] Remove fabricated content-idea traffic estimates and static keyword fixtures.
- [x] Group paid acquisition content insights by currency; preserve stored minor-unit amounts and stop presenting them as USD LTV.
- [x] Update Admin high-intent content UI to display currency and stored units separately.
- [x] Add focused Admin BFF route tests (5/5 passed locally on 2026-12-29).
- [x] Make competitor and SERP provider states explicit in the Package 9 Backend branch.
- [x] Ensure Search Console provider failure is not returned as a successful empty array; Admin must show an unavailable state separately from a successful no-data response.
- [x] Add a dedicated GitHub Actions workflow for Package 9 NestJS contracts, Backend type-check, and AEO Python contracts (`.github/workflows/package9-seo-acceptance.yml`).
- [x] Dedicated Package 9 CI passed on code-equivalent commit `2576b5b`: 3 NestJS suites / 18 tests passed, AEO Python 9 tests passed, and Backend TypeScript type-check passed. Subsequent commits only updated QA documentation.
- [x] Diagnose the Backend Trivy failure: 12 HIGH findings (6 duplicated across ImageMagick common/core packages) were from Debian `deb12u16`, with `deb12u17` listed as fixed. The runner-stage apt layer was cached, so the existing `apt-get upgrade` did not refresh it.
- [x] Invalidate the runner-stage Debian package layer per CI run via `DEBIAN_SECURITY_REFRESH` build arg and refresh apt packages.
- [x] Rebuilt the Backend runtime image after apt-layer cache invalidation; Trivy CRITICAL/HIGH scan passed and the scanned PR image candidate artifact was uploaded. Registry publish steps were skipped for this PR; no deployment occurred.
- [x] Admin runtime-image validation passed on the current Admin PR head: server build, web build/typecheck, runtime server/login route, image-content checks, and CRITICAL/HIGH image scan all succeeded.
- [ ] The separate isolated Admin production-stack smoke still fails because `admin-backend` does not become healthy; its build succeeds, but startup/runtime health needs a separate diagnosis. No deployment was performed.
- [x] The previous local Admin BFF Jest suite passed 5/5. The local `dist` ownership issue remains local-only; do not use broad ownership/deletion commands as a workaround.
- [ ] Run one live endpoint at a time and record HTTP status, provider state, commit SHA, and sanitized evidence.
- [ ] Update the Coverage Matrix and Acceptance Ledger only with tests actually executed; do not promote any AI ID or Package 9 to PASS without all applicable acceptance evidence.

## Execution order

1. Correct provider/no-data contracts and Admin rendering (including Search Console failure).
2. Verify AI-013 persisted history and explicit provider-unavailable behavior.
3. Close AI-012 only after a real SEO-content interaction source and training lifecycle are proven.
4. Close AI-015 only after a real backlink graph/source collector and Admin consumer exist.
5. Complete AI-011 only with source-aligned forecast inputs and a historical backtest.
6. Reconcile all evidence and make a package-level PASS/PARTIAL/BLOCKED decision.

**Package decision:** Package 9 remains **IN PROGRESS**. The absence of Search Console data does not block unrelated work, but it does block any claim that Google organic-search rankings/forecast are currently live and verified.
