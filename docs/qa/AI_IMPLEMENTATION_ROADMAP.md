# YarSalam AI Implementation Roadmap
## Source audit baseline and execution plan — 2026-12-09

> **Audit status:** Initial static source audit of the accessible GitHub snapshots and the existing AI inventory. This is not a runtime certification and does not include uncommitted local working-tree changes. Each implementation item must be revalidated against the local working trees before editing.
>
> **Scope:** AI-001..AI-036 and AUD-001..AUD-005 (41 identifiers), Backend, embedded Python runtime, Mobile, Admin, and the separate `ai-packs` repository.

## 1. Repository and source baseline

| Area | Repository / path | Snapshot inspected |
|---|---|---|
| Backend + embedded Python | `yarsalam/mobApp` | `fix/auth-device-verification-order-20261130` at `4fe376343d3fa42c5d821380d89de388baba1a61` |
| Mobile | `yarsalam/mobile` | `main` at `2574034d3f9d1af65609f962db4afc64a9c01507` |
| Admin | `yarsalam/admin-panel` | `chore/admin-vps-production-readiness-v2` at `ae15ea3d20c8a3e1585ee2c168fd0b4dbe7c042d` |
| Separate AI Packs | `yarsalam/ai-packs` | `main` at `0fe44582c4b9a673482319d4f11fb13d66dd6747` |

**Important repository distinction:** The product's Python services are present inside the Backend repository under `python-ai/services/`. The separate `ai-packs` repository contains pack gateways, deployment manifests, WordPress plugins and pack-control tooling. It is an additional integration/deployment surface, not a substitute for auditing the embedded Python runtime.

**Local-vs-remote limitation:** The known local Backend HEAD is `42adc25e7cc01b910884babbf4e2e98d6d189099`, while the accessible remote feature branch snapshot above is `4fe376343d3fa42c5d821380d89de388baba1a61`. The local working tree has uncommitted/untracked work. Mobile and Admin also have local work that must be checked before implementation. This roadmap therefore records source evidence and gaps, not claims about the exact final local state.

## 2. Executive source-audit findings

1. The platform is not greenfield. Matching, suggestions, Qdrant/vector retrieval, MMR ordering, personality/OCEAN, assistant chat, moderation, image analysis, ticket analysis, feedback, Revenue, SEO, AEO, AI Ops and Admin surfaces already have source foundations.
2. Several foundations are not yet product-complete: missing/weak consumer UI, API contract drift, absent ownership/consent controls, uncalibrated or heuristic model outputs, fabricated fallback values, swallowed service failures, missing durable provenance, or missing end-to-end evidence.
3. The mobile SuggestionsList currently renders profile cards and actions but no human-readable explanation for why a suggestion was selected. This is a concrete gap for AI-022.
4. The generic Backend `src/ai/ai.controller.ts` exposes `/recommend`, `/embed`, `/compare`, `/predict` and `/train` without visible controller-level guards or DTO validation in that file. `AiService.recommend()` returns a fabricated `0.5` score fallback when Python fails. This must not be used as a trustworthy recommendation result.
5. The Backend suggestion pipeline already includes vector retrieval, RevenueScorer and MMR diversity ordering. Preserve that pipeline; do not build a parallel matching engine. Validate hard safety/relationship/preference constraints before ranking and ensure commercial signals cannot override compatibility or hard constraints.
6. Moderation is wired into the message path and calls the Python moderation service. The source includes medium-warning acknowledgement and a circuit-breaker/fallback path. The exact fallback semantics, operation idempotency, high/critical handling, and live contract still require focused verification.
7. Image-analysis Python code includes quality and face analysis. The source tree also contains NSFW and EXIF utilities, but their presence does not prove that the upload/worker path invokes them, persists their outputs, or enforces image ownership.
8. The Python ticket analyzer includes keyword rules and an optional sentiment model, but its visible response contains a fixed `confidence_score` of `0.85`; some SEO insight values are hardcoded examples. Do not expose these as calibrated model confidence or live analytics.
9. Admin AI Ops currently catches backend errors and returns `null`; Admin experiments similarly swallow errors and return `null`. SEO Studio methods contain empty-array/null fallbacks and `getCompetitorChanges()` returns an empty array. These behaviors hide service failure and must become explicit unavailable/error states.
10. The existing AI platform completion plan (`docs/AI_PLATFORM_COMPLETION_PLAN.md`) is a useful product/architecture policy reference. Reconcile it with the newer 41-ID inventory rather than creating duplicate services or replacing the existing plan wholesale.

## 3. Identifier-by-identifier audit and target work

Status meanings:
- **Foundation present:** relevant code or UI exists; completeness and contracts still need proof.
- **Partial:** a working path exists but important product, security, quality or evidence gaps remain.
- **Source gap:** a complete product consumer or end-to-end implementation was not established by the reviewed source.
- **Historical PASS (bounded):** retain the prior tested scope; do not rerun without relevant change.

| ID | Capability | Observed source foundations | Main work required | Target consumers / acceptance evidence |
|---|---|---|---|---|
| AI-001 | Recommendation / Matching | Backend `src/suggestion/`, `src/ai/`, vector retrieval, scoring and candidate pipeline; Python `python-ai/services/ml_service/` | Reconcile `/recommend` payload and Python route; secure controller with JWT-derived identity/ownership; DTO and candidate limits; remove fake 0.5 fallback; preserve fail-visible fallback metadata; enforce hard filters before ranking | Backend HTTP contract + Mobile suggestions; tests for blocks, preferences, missing data, provider down and ranking provenance |
| AI-002 | Embedding | Backend `src/ai/ai.controller.ts`, `src/feature-store/semantic-embedding.service.ts`; Python ML service embedding client/routes | Align endpoint prefix, request/response schema, vector dimension/model version, timeout and error semantics; prevent silent mixed dimensions | Backend↔Python contract tests; vector dimension/version regression |
| AI-003 | Similarity | Backend `src/ai` compare methods and Python matching-related services exist | Establish actual product callsite and permitted data/ownership contract; if no consumer exists, implement one only after product flow is defined | A real Backend/Mobile consumer, source provenance and HTTP integration test |
| AI-004 | Personality / OCEAN | Backend `src/personality/`, consent DTO, personality AI client/learning/weight services; Mobile text personality card and hook | Consent lifecycle, strict text-evidence analysis and source separation have implementation progress; complete remaining mobile/runtime acceptance, operational Redis/Qdrant invalidation, independent Tier-C validation and Persian benchmark; do not treat unvalidated text OCEAN as Matching truth | Remaining mobile acceptance; deployed HTTP and Redis/Qdrant invalidation acceptance; independent Tier-C validation; Persian benchmark/calibration report |
| AI-005 | Assistant Analysis | Backend `src/ai-assistant/`, AssistantClientService and advice/context services; Python assistant service | Prove or add the actual callsite; define ownership, consent, PII filtering, output schema, provenance and bounded failure behavior | Backend/Mobile self-analysis flow and consumer-level tests |
| AI-006 | Assistant Advice / Chat | Backend `src/ai-assistant/` controller/service; Mobile `src/pages/assistant/`, `src/api/queries/aiAssistant.ts`, chat hooks | Verify JWT-derived identity and conversation ownership on every operation; align routes/DTOs; distinguish advice from conversation copilot; persist usable history and honest provider errors | Mobile advice/chat end-to-end, cross-user access denial, provider-down tests |
| AI-007 | Feedback / Learning | Backend `src/ai-feedback/`, processors and conversion analytics; Python `ai_feedback`; Mobile feedback hooks/widget | Delivery closed for bounded live pipeline; no consent gate per 2026-12-28 product decision; preserve output/model/version provenance; keep evaluation/promotion fail-closed | Live Mobile→Backend→Python candidate audit; 10 complete records included, 6 incomplete excluded; evaluation gate blocked promotion because holdout/labeled samples insufficient |
| AI-008 | Image Analysis | Backend `src/ai-image/`; Python `python-ai/services/ai_image/` with worker, quality and face analysis plus separate NSFW/EXIF utilities; Mobile image components | Prove the upload→queue→Python→persistence→authorized display path; invoke NSFW/EXIF controls in the actual worker; enforce owner access; size/type limits; explicit failed/pending states; do not infer identity or liveness | Mobile upload/gallery + Backend HTTP/integration tests + Python contract/security tests |
| AI-009 | Face Verification | Backend image/verification modules and Admin re-verification surface; Python `ai_verification`; Mobile FaceVerification/VerificationScreen | Explicit consent and purpose limitation; rate/size limits; secure owner binding; define what is and is not verified; no unsupported liveness/identity claims; auditable admin review | Mobile verification flow, Admin review, consent/authorization and adversarial tests |
| AI-010 | Moderation | Backend `src/moderation/`; Python `ai_moderation`; Mobile moderation API/decision helpers; Admin safety moderation | Lock contract for low/medium/high/critical/unavailable; medium acknowledgement must be bound to exact message/operation; high/critical blocked; fail closed on unavailable/invalid response; idempotent operationId; audit and appeal/review path | Real send/edit HTTP path + Python contract + Mobile warning flow + Admin audit tests |
| AI-011 | SEO Forecast | Backend `src/seo/` and Python `ai_seo`; Admin SEO Studio/Forecast UI | Align Nest/Python route and method; remove fabricated growth/seasonality; expose forecast horizon, source data, confidence and unavailable state | Admin forecast with backtest evidence and API contract tests |
| AI-012 | SEO Recommender | Backend `seo-recommender.service.ts`; Python `ai_seo_recommender`; Admin SEO Studio | Establish trained-model provenance, real callsite, persistence/versioning, actionable recommendations and explicit no-model state; remove swallowed failures | Admin recommendation workflow, model metadata and integration tests |
| AI-013 | AEO Tracker | Backend `aeo-tracker.service.ts`, Admin AEO controller/UI; Python `ai_aeo_tracker` | Validate auth/service credentials, URL/input limits, endpoint contract, durable history, source citations and provider failure handling | Admin tracker, repeatable history and contract/security tests |
| AI-014 | Campaign Uplift | Backend `campaign-uplift.service.ts`; Python `ai_uplift` | Prove product callsite and valid randomized/control-treatment data; define minimum sample, confounding limits and uncertainty; no causal claim from correlation | Admin campaign experiment/report and statistical validation |
| AI-015 | Backlink Quality | Backend `backlink-quality.service.ts`; Python `ai_backlink_quality` | Wire a real SEO consumer; validate source provenance, topic relevance and scoring calibration; avoid presenting disconnected helper methods as a product feature | Admin SEO result, source evidence and integration tests |
| AI-016 | Support Sentiment | Backend ticket processor/controller; Python `ai_support/core/ticket_analyzer.py`; Admin tickets | Replace hardcoded confidence and keyword-only overclaim with calibrated/explicit heuristic labeling; remove hardcoded SEO insight samples; connect persisted analysis and review states | Ticket creation/reanalysis/Admin review; labeled Persian test set and provenance |
| AI-017 | Monetization | Backend `RevenueScorerService`, feed/suggestion pipeline and Python `ai_monetization`; Admin Revenue/Executive | Separate commercial ranking signals from compatibility; prove model training and feature provenance; safe deterministic fallback; A/B features must be populated; surface provider failure | Feed/suggestion and Admin analytics; ranking invariants and model-quality tests |
| AI-018 | Revenue Attribution / LTV | Backend `src/revenue/` and payment/event data; Admin Revenue/Executive; Python `ai_revenue` | Preserve all existing revenue endpoints; separate deposits, wallet debits and fulfilled purchases; keep currencies/units separate; immutable gender-at-purchase where available; reconcile refunds/chargebacks; no guessed MRR/LTV/CAC/payback | Admin Revenue with real paid-event reconciliation, currency and gender tests, missingness/provenance |
| AI-019 | AI Ops | Backend `src/ai-ops/`; Admin AI Ops service/controller/page; Python `ai_ops` | Distinguish healthy/no-data/unavailable; never convert dependency errors to null-success; secure all operational endpoints; show model/version/last-success/queue lag/drift | Admin AI Ops dashboard, role tests, dependency-failure and monitoring tests |
| AI-020 | Qdrant Retrieval | Backend `src/qdrant/`, vector retrieval service and historical bounded tests | Preserve historical PASS scope; only add tests for changed contract, dimensions, filtering or runtime behavior | Existing evidence retained; new tests only on changed behavior |
| AI-021 | Revenue Feature Provenance | Backend Revenue Feature Store and historical bounded tests | Preserve historical PASS scope; extend only for newly identified missing features, refunds or source changes; missing must not become zero | Existing evidence retained plus provenance regression tests on changed inputs |
| AI-022 | Why Recommended | Backend suggestion scores/components; Mobile `SuggestionsList.tsx` currently renders profile card/actions without reasons | Add a separate, explainable reason contract with up to three evidence-backed reasons; allowed fields only; no sensitive/commercial signal leakage; insufficient-data state | Mobile suggestion card/detail + Backend DTO/HTTP tests and explanation truth tests |
| AI-023 | Self Profile Analyzer | Backend Assistant/personality/context foundations; Mobile advice/personality UI | Deliver Persian text analysis with 2–3 quoted/paraphrased evidence points, uncertainty, missing-data state and optional meaning-preserving rewrite; no invented attributes | Mobile profile analyzer; consent, PII, hallucination and Persian evaluation tests |
| AI-024 | Other Profile Understanding | Public profile fields and profile UI exist; standalone AI summary consumer not established | Build only from fields the viewer is authorized to see; source each claim; exclude private messages, hidden fields and sensitive inference | Mobile profile summary; per-field authorization and claim-grounding tests |
| AI-025 | Advanced Conversation Copilot | Backend assistant, icebreakers/suggest-reply; Mobile assistant/chat hooks and pages | Complete conversation summary, open question and next-topic suggestions; enforce conversation membership and opt-in; suggestions are drafts only, never auto-send | Mobile chat composer; consent, membership, draft-only and context isolation tests |
| AI-026 | Compatibility Explainer | Generic text compare exists; independent profile comparison consumer not established | Build distinct from AI-022; compare only authorized profile attributes; evidence for each similarity/difference; insufficient-data handling | Mobile comparison/suggestion detail; field authorization and explanation tests |
| AI-027 | Profile Completeness Intelligence | Existing profile completion/validation flows; independent intelligent guidance not established | Define non-sensitive completeness rubric and optional suggestions; do not pressure disclosure; no completeness penalty for private/sensitive fields | Mobile profile completion; rubric and privacy tests |
| AI-028 | Message Rewrite / Polite Rewrite | Moderation and assistant foundations; two distinct consumer flows not proven | Implement one rewrite capability with two separately tested consumers: normal composer and medium-warning correction; preserve meaning; never rewrite around high/critical policy | Mobile composer + moderation correction; two consumer suites, semantic preservation and policy tests |
| AI-029 | AI Ticket Reply | Backend ticket analysis and AI response worker | In safe cases, create a user-visible AI ticket message; route sensitive or human-review cases to an operator | Worker tests for visible AI reply, duplicate prevention and human escalation |
| AI-030 | Ticket Confidence & Provenance | Ticket analyzer currently exposes fixed `confidence_score` in reviewed source | Replace fixed confidence with calibrated model confidence or clearly labeled heuristic score; include model/rule version, source, coverage and insufficient-data state | Admin ticket UI; calibration, provenance and no-fake-confidence tests |
| AI-031 | Ticket Analytics | Ticket records/events and Admin ticket views exist; end-to-end audience analytics not established | Define metrics/denominators/time windows; reconcile to ticket records; aggregate/anonymize; remove hardcoded sample trends | Admin Support Analytics; SQL reconciliation and small-cohort privacy tests |
| AI-032 | Model Lifecycle / Drift / Rollback | AI Ops and pack-control foundations; Feedback registry/versioning, drift, candidate gate and deployed Admin rollback verified; Uplift/ml_service lifecycle and sufficient-data evaluation remain incomplete | Preserve immutable artifact/version, evaluation gate, drift alert and auditable rollback; do not promote candidates with insufficient evaluation | Live Admin rollback rehearsal and Registry audit PASS; candidate promotion blocked; 50 complete provenance records required for evaluation |
| AI-033 | Mobile Feedback Widget | Mobile `FeedbackWidget.tsx`, feedback hooks and Backend AI feedback module | Bounded implementation and live ingestion accepted; no consent gate per 2026-12-28 product decision; retain exact output/model linkage and idempotency | Live Mobile submission, Backend DB provenance and Admin Inbox visibility verified; no claim about model quality |
| AI-034 | Pricing / Conversion Experiments | Backend product experiments controller; Admin experiments page/service; Python uplift foundations | Stable assignment, control/treatment isolation, budget/price constraints, currency and actual paid conversion; no mutation of real financial records | Admin experiment workflow; allocation, contamination, idempotency and reconciliation tests |
| AI-035 | Recommendation Diversity | Backend MMR `DiversityOptimizerService` is called by SuggestionService; historical ID-019 evidence is bounded | Define repeat/diversity metrics, protect hard constraints and relevance, persist exposure history and test actual consumer ordering | Backend ranking + Mobile list; diversity/relevance guard tests |
| AI-036 | Secure AI Service Configuration | Backend AI Ops and Admin AI Pack Control Center/pack-control deployment tooling exist | Independent role/permission, secret isolation, allowlist, schema validation, audit, safe rollout and rollback; never expose secrets to frontend/logs | Admin AI Pack Control Center + Backend config; negative authorization and secret-leak tests |
| AUD-001 | Profile Completion Intelligence | Profile completion fields/flows and Admin analytics foundations | Define step events, denominator, cohort minimum and aggregate completion trends; no individual profiling | Admin Audience dashboard; event reconciliation and privacy tests |
| AUD-002 | Funnel & Drop-off Intelligence | UserEvent, Revenue funnel and Executive analytics foundations | Build behavioral funnel separately from Revenue funnel; stable event definitions, dedupe, cohort/time window and missing-event treatment | Admin Audience/Executive; SQL/event reconciliation tests |
| AUD-003 | Interaction Outcome Intelligence | Interaction/message metadata and UserEvent foundations | Use allowed metadata only; do not inspect private message content; define outcomes and avoid causal claims without design | Admin Audience; event contract, access and minimum-cohort tests |
| AUD-004 | Feature Adoption & Engagement | Event/metrics services and Admin Executive dashboards | Standardize event catalog, dedupe, retention, active-user denominator and feature adoption/retention definitions | Admin Executive/Audience; repeatable metric reconciliation |
| AUD-005 | Purchase Audience Intelligence | Revenue endpoints and product/gender reporting foundations | Aggregate successful fulfilled purchases only; female/male/unknown only from valid data; currency separated; actual vs predicted distinct; minimum cohort | Admin Revenue/Audience; payment-event reconciliation and privacy tests |

## 4. Dependency-aware implementation sequence

The sequence below is a dependency order, not a priority cut. All 41 identifiers remain in scope.

### Workstream 0 — Baseline and contract map
- Reconcile local dirty worktrees with the inspected snapshots.
- Read the current AI inventory and the existing `docs/AI_PLATFORM_COMPLETION_PLAN.md`.
- Map every Backend controller/service to Python endpoint and Mobile/Admin consumer.
- Freeze API schemas, auth/ownership rules, consent requirements, event schemas, error states and model provenance.
- Deliverable: approved contract map and baseline test inventory. No feature status changes in this step.

### Workstream 1 — Shared platform foundations
IDs: AI-002, AI-020, AI-021, AI-036, plus security/contract portions of AI-001, AI-004, AI-006, AI-007, AI-008, AI-010, AI-019.
- Secure service-to-service calls; validate DTOs; add timeouts and explicit unavailable states.
- Standardize model registry/version, trace/correlation ID, output provenance and event idempotency.
- Establish privacy/consent and ownership helpers.
- Preserve existing Qdrant and Revenue provenance PASS evidence within its original boundary.

### Workstream 2 — Matching and profile intelligence
IDs: AI-001, AI-003, AI-004, AI-005, AI-022, AI-023, AI-024, AI-026, AI-027, AI-035.
- Complete retrieval/embedding contract and safe candidate generation.
- Add explainable reasons and separate compatibility explanation.
- Deliver self-profile analysis and authorized other-profile understanding.
- Add completeness guidance and diversity metrics without weakening hard constraints.
- Mobile consumers are implemented only after Backend contracts are stable.

### Workstream 3 — Conversation and safety
IDs: AI-006, AI-008, AI-009, AI-010, AI-025, AI-028.
- Complete assistant conversation ownership and draft-only copilot.
- Integrate image safety checks into the actual upload/worker/persistence path.
- Complete verification consent and review boundaries.
- Complete moderation severity/acknowledgement/fail-closed/idempotency contract.
- Implement the two rewrite consumers independently.

### Workstream 4 — Support and learning loop
IDs: AI-007, AI-016, AI-029, AI-030, AI-031, AI-033.
- Correct ticket analysis quality/confidence/provenance.
- Generate and store AI ticket replies for safe cases; route cases requiring human review to an operator. Retain the existing ticket analytics.
- Complete mobile feedback with output/model linkage and consent.
- Connect feedback ingestion to a traceable, evaluated training pipeline.

### Workstream 5 — Growth, SEO and revenue intelligence
IDs: AI-011, AI-012, AI-013, AI-014, AI-015, AI-017, AI-018, AI-034.
- Align SEO/AEO endpoints and remove fabricated values.
- Connect uplift/backlink/recommender services to actual consumers.
- Reconcile Revenue events and preserve every existing Revenue endpoint.
- Implement experiment assignment and actual conversion reconciliation.
- Keep payment facts, wallet events, currencies and predictions separate.

### Workstream 6 — Operations and audience analytics
IDs: AI-019, AI-032, AUD-001, AUD-002, AUD-003, AUD-004, AUD-005.
- Complete health/error visibility, model registry, drift, rollout and rollback.
- Implement five aggregate audience views from governed event/Revenue sources.
- Enforce minimum cohort size, anonymization, access control and no private-message content analysis.

### Workstream 7 — Cross-surface release verification
- Backend unit/integration/HTTP tests.
- Python unit/contract/model evaluation tests.
- Mobile component/API and emulator smoke tests.
- Admin API/role and page workflow tests.
- End-to-end tests across real service boundaries using synthetic/test data.
- Deployment/configuration smoke tests without production customer-data export.
- Update Coverage Matrix and Acceptance Ledger only from actual evidence.

## 5. Per-ID definition of done

An ID is **implemented** only when all applicable items are true:
1. Backend API/service contract is documented and validated.
2. Python contract/model behavior is documented where used; model/rule version and provenance are returned.
3. Mobile/Admin consumer exists where listed and is wired to the actual API.
4. Authorization, ownership, consent, privacy and rate/size constraints are enforced.
5. Empty, insufficient-data, timeout, provider-down and malformed-response states are explicit and honest.
6. Unit and contract tests pass; integration/HTTP tests cover the actual boundary.
7. User-visible output is grounded, understandable and does not claim unsupported accuracy.
8. Operational logs/metrics contain correlation and failure information without secrets or private content.
9. Evidence is recorded with exact test command, count, commit and scope.
10. Coverage status is changed only after the above evidence exists.

**No fabricated PASS:** source presence, a dashboard shell, a stub, a mocked unit test, an inventory row or a successful build alone does not close an ID.

## 6. Cross-cutting rules

- Do not delete or disable any existing endpoint, page, service or Revenue endpoint merely because it is incomplete.
- Reuse the current `user` table and authentication infrastructure; do not create a parallel account system.
- Never trust client-supplied user IDs when identity can be derived from JWT/session.
- AI output must not reveal hidden profile fields, private messages or sensitive inferences.
- OCEAN text estimates are not validated psychometric diagnoses; opt-in, uncertainty and evidence are mandatory.
- Suggest Reply and all copilot outputs are drafts; never auto-send.
- Moderation must fail closed on unavailable/invalid service responses.
- Revenue: separate deposits, wallet debits and fulfilled purchases; currencies and minor units remain separate; no fabricated MRR/LTV/CAC or gender attribution.
- Audience Intelligence: aggregated/anonymized only, minimum cohort size, no covert private-message analysis.
- Do not perform production DB mutations, migrations, deployment, PR merge or service restart without explicit approval.
- Avoid rerunning already-PASS tests unless code, environment or contract changed.

## 7. Immediate local reconciliation required before coding

The remote snapshots do not include local uncommitted changes. Run the following read-only commands in each local repository and preserve all output. Do not stage, stash, reset, clean or switch branches.

```bash
# Backend
cd ~/projects/yarsalam-project/backend
printf '\n=== BACKEND ===\n'
git status --short
git rev-parse HEAD
git diff --stat
git diff --name-only

# Mobile
cd ~/projects/yarsalam-project/yarsalam
printf '\n=== MOBILE ===\n'
git status --short
git rev-parse HEAD
git diff --stat
git diff --name-only

# Admin
cd ~/projects/yarsalam-project/admin-panel
printf '\n=== ADMIN ===\n'
git status --short
git rev-parse HEAD
git diff --stat
git diff --name-only
```

For the Python service, inspect `backend/python-ai/` as part of the Backend worktree. Inspect `ai-packs` separately only for pack deployment/control-plane integration; do not treat it as the sole Python runtime.

## 8. First executable batch after reconciliation

Do not start all 41 features in parallel. Start with a bounded **contract-and-security batch**:
1. AI-001/002/003: NestJS↔Python Matching route/schema/auth contract.
2. AI-004/005/006: consent, assistant callsite and conversation ownership.
3. AI-008/010: image worker integration and moderation send contract.
4. AI-019/036: Admin AI Ops and secure pack configuration failure/permission semantics.

This batch establishes reusable contracts for the remaining workstreams. It does not remove any later ID from scope.

## 9. Document ownership

- `AI_INVENTORY_MATRIX.md`: authoritative list of the 41 capabilities and observed product gaps.
- `AI_IMPLEMENTATION_ROADMAP.md` (this document): dependency order, source map, implementation tasks and definition of done.
- `RELEASE_QA_SPECIFICATION.md`: cross-cutting QA policy and acceptance rules.
- `RELEASE_QA_COVERAGE_MATRIX_2026-12-01.md`: current status per identifier.
- `RELEASE_QA_ACCEPTANCE_LEDGER_2026-12-01.md`: immutable history of executed evidence.

This roadmap is a planning artifact. It does not change any current QA status or authorize production changes.
===============
به نظرم بهترین راه، **دکمه انتخاب شخصیت‌شناسی به‌همراه توضیح شفاف وضعیت مچینگ** است؛ نه اینکه مخالفت کاربر را به‌صورت امتیاز صفر ثبت کنیم.

چون این سه وضعیت معنای متفاوتی دارند:

- کاربر موافقت نکرده: یعنی اجازه استفاده از شخصیت‌شناسی را نداده، نه اینکه شخصیتش صفر یا ناسازگار باشد.
- کاربر هنوز شرکت نکرده: یعنی داده معتبر شخصیت‌شناسی در دسترس نیست.
- کاربر موافقت کرده و ارزیابی معتبر دارد: می‌توانیم شخصیت را در تطبیق دوطرفه اعمال کنیم.

### **پیشنهاد تجربه کاربری**

**شخصیت‌شناسی در پیشنهادهای هوشمند**

شخصیت‌شناسی می‌تواند به دقیق‌تر شدن پیشنهادهای متقابل کمک کند. انتخاب استفاده از آن با شماست.

فعال باشد؛ از شخصیت‌شناسی من در مچینگ استفاده شود.

فعلاً استفاده نشود؛ فقط سایر معیارها اعمال شوند.

هر زمان بخواهید می‌توانید انتخاب خود را تغییر دهید.

ثبت انتخاب نمونه

### **متن‌هایی که در پیشنهادها نمایش می‌دهیم**

| وضعیت                          | پیام                                     |
| ------------------------------ | ---------------------------------------- |
| رضایت داده، ارزیابی معتبر دارد | مچینگ با درنظرگرفتن شخصیت‌شناسی          |
| رضایت نداده                    | شخصیت‌شناسی به انتخاب شما غیرفعال است    |
| هنوز ارزیابی نکرده             | مچینگ بدون شخصیت‌شناسی انجام شده است     |
| ارزیابی نامعتبر یا ناقص        | اطلاعات شخصیت‌شناسی برای مچینگ کافی نیست |

### **قاعده مهم محاسباتی**

اگر شخصیت‌شناسی فعال نباشد، سهم آن از امتیاز حذف می‌شود و وزن سایر معیارهای معتبر متناسب‌سازی می‌شود. بنابراین کاربر به‌خاطر انتخاب نکردن شخصیت‌شناسی جریمه نمی‌شود.

همچنین این انتخاب باید مستقل از شخصیت طرف مقابل باشد: برای محاسبه تطبیق شخصیتی، اطلاعات معتبر و رضایت هر دو نفر لازم است. اگر یکی موافق نباشد، آن بخش از تطبیق برای آن زوج اعمال نمی‌شود.

**پیشنهاد اجرایی من:** این تصمیم را در AI-004 برای رضایت و صلاحیت داده، و در AI-001 برای الگوریتم تطبیق دوطرفه پیاده کنیم. AI-022 هم بعداً وضعیت و دلایل قابل‌فهم پیشنهاد را در کارت موبایل نمایش دهد. شناسه‌ها و ساختار مانیفست دست‌نخورده می‌مانند.

<!-- AI-004 PACKAGE 1 — CONSENT EPOCH — 2026-12-15 -->
## AI-004 — Package 1 completion record — 2026-12-15

- **Package:** Consent epoch enforcement for text analysis and OCEAN assessments.
- **Repository:** `yarsalam/mobApp`.
- **Branch:** `ai-004/personality-matching`.
- **Commit pushed:** `9d70d6c4ead05fb63829bf5b815fb7372862c2fd` (`fix(ai): enforce personality consent epochs`).
- **Scope:** `src/personality/personality.service.ts`; `src/personality/personality.service.spec.ts`.
- **Delivered:** expected consent epoch is captured and checked under the user-row lock before persistence; every stored assessment carries its consent epoch; old latest assessments are preserved in assessment history on replacement; stale-epoch assessments are excluded from current estimate exposure and text-source Matching eligibility; re-grant generates a unique monotonic epoch.
- **Verification:** targeted Jest suite 17/17 PASS; TypeScript build check PASS; `git diff --check` PASS.
- **Package status:** implementation and bounded verification complete.
- **Overall AI-004 status:** OPEN. Packages covering account access and cache/Qdrant/sentiment-emotion behavior remain separate and unverified by this record. No full runtime, HTTP, mobile, or production acceptance is claimed.

<!-- AI-004-PACKAGE-2-ACCOUNT-ACCESS-2026-12-15 -->
## AI-004 — Package 2 completion record — 2026-12-15

### Account Access implementation evidence

Commits pushed to `yarsalam/mobApp`, branch `ai-004/personality-matching`:
- `7e537f2d73316edd9fe6d3b0927d2abb5f80fcb0` — account access eligibility.
- `75766a8dd5154658607265f9f56ac61f6a39e7d6` — completed profile filtering and registration conflict handling.
- `ea1c1dfc6d49f4c87f9f78bebad66fa4336483e4` — strict registration state guards and dedicated tests.

Policy implemented:
- Ordinary access requires active status and completed profile.
- Blocked, suspended, resigned, null, unknown, and invalid states are ineligible for ordinary user access.
- Incomplete registration continuation requires exactly null status and `isCompleted === false`.
- Already completed registration returns HTTP 409 Conflict.
- Verification rejects invalid account state before issuing a temporary token.
- Successful profile completion is responsible for activating the account.
- Admin access remains separately permission-controlled.

### Evidence

- Registration account-access Jest spec: 18/18 PASS.
- Previously recorded Package 2 run after filtering: 7 suites / 67 tests PASS.
- TypeScript build check: PASS.
- `git diff --check`: PASS.
- Latest branch push verified: local and remote HEAD `ea1c1dfc6d49f4c87f9f78bebad66fa4336483e4`.

### Remaining gates

Package 2 is not fully accepted yet. HTTP acceptance and isolated MySQL integration remain pending, including temporary-token route isolation and the real DB atomic transition to active + completed. Unit/Mock results are not substitutes for these gates.

AI-004 overall remains OPEN until remaining packages and their acceptance evidence are complete.


<!-- AI-004-PACKAGE-2-HTTP-MYSQL-2026-12-15 -->
### AI-004 — Package 2 Account Access: HTTP and MySQL evidence update (2026-12-15)

**Status:** Bounded acceptance evidence recorded; AI-004 overall remains OPEN.

- Test commit: `87fb339` — `test(account): add HTTP and MySQL acceptance coverage`.
- HTTP acceptance: 12/12 PASS. Covers ordinary/temporary token route isolation, account eligibility, and rejection after account-state changes.
- Isolated MySQL integration: 4/4 PASS on MySQL 8.0.46. Covers valid activation, invalid-state rejection, protected-field filtering, and concurrent single-winner completion.
- TypeScript build check and `git diff --check`: PASS.

**Qualification:** The MySQL suite uses the production service with a limited EntitySchema projection, not the full production User entity/relations/migrations. HTTP acceptance is a NestJS/Supertest test module, not deployed-environment E2E. No production DB/data was used.

**Remaining technical areas explicitly identified in the current AI-004 record:** cache/Redis/Qdrant invalidation after consent or eligibility changes; sentiment/emotion read-path privacy after text-analysis consent revocation. Confirm the approved package breakdown and roadmap scope before assigning a definitive total package count. AI-004 remains OPEN; no release approval is implied.


<!-- AI-004-PERSONALITY-UNIT-24-2026-12-15 -->
## AI-004 — Personality service bounded verification — 2026-12-15

- Test-fix commit: `7272f20`.
- `personality.service.spec.ts`: PASS.
- `bfi29-fa.config.spec.ts`: PASS.
- `feature-store.service.spec.ts`: PASS.
- Aggregate: 3 suites, 24/24 tests PASS.
- `npm run build` (`nest build`): PASS.
- Evidence fixture corrected to `{ sourceIndex, quote }`.
- Production evidence validation, consent checks, and Tier-C eligibility controls were not weakened.

**Boundary:** Unit tests and build only. This does not establish scientific Tier-C validation, HTTP/E2E, operational DB/Redis/Qdrant, or production readiness. BFI-29 remains provisional and `matchingEligible: false`. AI-004 remains OPEN.

<!-- AI-004-STRICT-ANALYSIS-CONSENT-REFRESH-2026-12-17 -->
## AI-004 — Strict analysis and consent-refresh progress — 2026-12-17

- **Repository:** `yarsalam/mobApp`
- **Branch:** `ai-004/group4-matching-source-tests`
- **Commit pushed:** `7b67e37c95f7efb2b7d2ddaa0214741a6f07e9ff`
- **Delivered:** strict LLM failure handling for personality text analysis; bounded evidence collection (up to 30 eligible user messages and 30 assistant prompts); dependent Matching-consent revocation; consent-change refresh event; and sentiment/emotion JWT guards with service-level consent and epoch checks.
- **Verification:** 6 focused Jest suites, 59/59 tests PASS; TypeScript check PASS; `git diff --check` PASS.
- **Audit correction:** sentiment/emotion POST routes have `JwtAuthGuard`; service paths check text-analysis consent and re-check its epoch after AI processing.
- **Retention qualification:** revoked/old-epoch assessments are excluded from current valid use; this record does not claim physical deletion of assessment history or historical Redis entries.
- **Remaining:** deployed HTTP acceptance, real Redis/Qdrant invalidation and stale-vector re-upsert protection, pairwise Matching and concurrency acceptance, remaining mobile acceptance, independent Tier-C validation and Persian benchmark/calibration.
- **Questionnaire qualification:** BFI-29 remains provisional and is not independently Tier-C validated or Matching-eligible.
- **Overall status:** AI-004 remains OPEN. This progress record is not production or release approval.


<!-- AI-004-CONSENT-REVOCATION-QDRANT-2026-12-17 -->

### Supplemental execution update — 2026-12-17

**Repository:** `yarsalam/mobApp`
**Branch:** `fix/auth-device-verification-order-20261130`
**Implementation commit:** `31c0b92c0231ae4043d01dea79edf94e62995416`
**Commit message:** `fix(ai-004): clear personality vectors on consent revocation`
**Remote:** Successfully pushed to `origin/fix/auth-device-verification-order-20261130`.

**Updated implementation evidence**
- Per-user Redis lock now includes a 60-second ownership-token heartbeat.
- Ownership is checked before the relevant database, cache and Qdrant writes.
- A failed ownership check blocks the next guarded write.
- Revocation preserves the existing Qdrant point and payload while clearing the five personality dimensions.
- A 32-dimensional all-zero vector is accepted; malformed vectors fail closed.
- Preference updates retain personality evidence only when Matching eligibility is established.

**Latest bounded verification**
- `feature-store.personality-consent-revocation.ai-004.spec.ts`: **1 suite, 9/9 tests PASS**.
- `npx nest build`: **PASS, exit code 0**.
- `git diff --check`: **PASS**.
- `git diff --cached --check`: **PASS**.

**Evidence boundary**
The focused tests use mocks. They do not establish live Redis/Qdrant integration, distributed concurrency under real infrastructure, deployed HTTP/Mobile acceptance, or production runtime behavior. Redis ownership verification and an external Qdrant write are not atomic; a fencing token enforced by the write target is still needed for a stronger stale-writer guarantee.

**Disposition:** Incremental implementation and bounded test evidence only. **AI-004 remains OPEN.** No production-readiness or release approval is implied.

## AI-004 — Matching-consent revocation and Qdrant vector safety — 2026-12-17

- **Repository:** `yarsalam/mobApp`
- **Branch:** `fix/auth-device-verification-order-20261130`
- **Base commit:** `c384045`
- **Implementation:** Matching-consent revocation emits an event after persistence. FeatureStore serializes revocation with relevant refresh and preference vector writes using a per-user Redis lock.
- **Vector safety:** The existing `user_vectors` Qdrant point is preserved. Only the five personality dimensions are zeroed; the non-personality dimensions and payload remain. Preference updates re-check Matching eligibility and fail closed to a zero personality vector if eligibility cannot be established.
- **Verification:** Focused Jest 1 suite, 5/5 tests PASS; `npx nest build` PASS; `git diff --check` PASS.
- **TypeScript qualification:** `npx tsc --noEmit --incremental false` reported errors in two unrelated test files: missing Jest globals in `admin-actor.guard.spec.ts` and an outdated `ModerationService` constructor call in `moderation-preview.spec.ts`.
- **Remaining:** Real Redis/Qdrant integration, distributed concurrency verification, deployed HTTP acceptance, and production stale-vector protection.
- **Overall status:** AI-004 remains OPEN. This progress record is not production or release approval.


---

## 10. Release execution plan — Packages 0–15 (owner-approved sequence, 2026-12-17)

This package sequence is the execution order for the coordinated release. The workstreams in Section 4 remain the architecture/dependency map; they are not a parallel release plan. Preserve all 41 identifiers (AI-001..AI-036 and AUD-001..AUD-005) and all 17 Packs.

| Package | Scope | Main target / exit condition |
|---|---|---|
| 0 | Baseline and release scope | Freeze Backend/Mobile/Admin branch, HEAD, dirty worktree, inventory, evidence and Release-1 blockers; update the five QA/roadmap references without overstating historical PASS results. |
| 1 | Matching and recommendation core | AI-001, AI-002, AI-003, AI-020, AI-035; validate the existing retrieval → RevenueScorer → MMR → enrichment path, feature availability, pairwise personality eligibility and ranking invariants. |
| 2 | API, security and configuration | AI-001, AI-020, AI-036; settle Nest/Python contracts, JWT-derived identity, DTO/limits, service credentials, explicit unavailable behavior and secure configuration. |
| 3 | Mobile/Admin connection to the primary AI path | AI-001, AI-022, AI-026, AI-033, AI-036; connect only stable contracts and ensure incomplete/unavailable features are hidden or clearly unavailable. |
| 4 | Release-1 deployment and acceptance | Execute the approved minimum release scope, deployment smoke checks and cross-surface acceptance. No unresolved P0 security or product blocker may be silently waived. |
| 5 | Personality and Matching Consent | Complete AI-004: questionnaire API/persistence, independent consent, validation, pairwise eligibility, revocation, Redis/Qdrant behavior, stale-writer protection and mobile acceptance. |
| 6 | Assistant and Conversation Intelligence | Complete the assistant/advice/chat and conversation intelligence scope with ownership, consent, provenance and draft-only guarantees. |
| 7 | Safety, Moderation and Verification | Complete moderation, image safety and verification flows, severity contracts, consent, ownership, audit and fail-closed behavior. |
| 8 | Feedback and Model Learning | Complete feedback output/model linkage, ingestion, evaluation and human-reviewed model promotion; consent is not a gate per the 2026-12-28 product decision. |
| 9 | SEO and AEO | Complete SEO forecast/recommendation, AEO tracking, provenance, provider failure states and repeatable history. |
| 10 | Support Intelligence | Complete ticket analysis, confidence/provenance, AI reply drafts and aggregate support analytics. |
| 11 | Monetization and Revenue | Complete commercial ranking separation, revenue attribution, LTV and conversion reconciliation without changing compatibility or financial facts. |
| 12 | AI Ops and Configuration | Complete health/error visibility, model lifecycle, permissions, secrets, rollout, drift and rollback. |
| 13 | Audience Intelligence | Complete AUD-001..AUD-005 using governed aggregate events and revenue data, minimum cohort sizes and privacy controls. |
| 14 | Advanced product features | Complete remaining advanced product-facing AI capabilities and their consumer acceptance without weakening the earlier release contracts. |
| 15 | Full Acceptance | Verify all AI-001..AI-036, AUD-001..AUD-005 and all 17 Packs against their applicable end-to-end, security, privacy, operational and product acceptance criteria. |

**Release gates:** Packages 0–3 prepare the Release-1 path; Package 4 is Release-1 acceptance; Packages 5–14 complete the remaining product scope incrementally; Package 15 is Full Acceptance. A Package 1 unit/service PASS does not close Package 1 or AI-001 by itself.

## 11. Current local baseline and reconciliation addendum — 2026-12-17

The following is a user-reported local snapshot, not a fresh remote-ref certification. The earlier baseline in Section 1 is retained as historical source-audit context.

| Repository | Local branch / HEAD | Worktree observations at last user check |
|---|---|---|
| Backend `yarsalam/mobApp` | `fix/auth-device-verification-order-20261130` / `aca99a804e94a7c94843f9edf2076358f1bce9c1` | Tracked changes included `tools/dependency-graph.json` (in scope), `docker-compose.yml` and `whatsapp_listener/*` (out of current coordination scope); numerous untracked backups/QA artifacts. Four QA documents were clean at the last scoped status check. |
| Mobile `yarsalam/mobile` | `ai-004/text-evidence-engine` / `d828c4c0b4c661786fcdcebfcd83fe7aca971a72` | Tracked change in `src/api/mutations/personality/useBfi29Questionnaire.ts`; untracked tests, APK artifacts and backups. |
| Admin `yarsalam/admin-panel` | `ai-004/text-evidence-engine` / `1118794556d0191afa9ff9d8849ae70b270d1a94` | No tracked changes reported; untracked backup files/directories. |

The earlier `0 0` ahead/behind output was against cached upstream-tracking refs. It does not certify the current GitHub branch tip. Run `git fetch origin` and inspect the actual comparison before pushing; do not stage unrelated, untracked, Compose or WhatsApp files. Do not stash/reset/clean or delete backups as part of this reconciliation.

## 12. Package 0/1 execution evidence and findings — 2026-12-17

### 12.1 Existing Matching consumer path

Source review established the active Suggestions path as:

`GET /suggestions` → `SuggestionService.getSuggestionsForUser()` → semantic/boost/SQL candidate retrieval → `RevenueScorerService.scoreBatch()` → `DiversityOptimizerService.optimizeWithMMR()` → enrichment and filtering → Mobile `SuggestionsList`.

Mobile `SuggestionsList` calls the suggestions API and renders the returned profile cards/actions. The orchestration QA-01 test exercises the service pipeline with mocked dependencies; it is not deployed HTTP or live database/Qdrant acceptance.

The active `findCandidates()` path uses semantic retrieval and does not call the legacy structured-vector `findSimilarUsers()` method. Personality is deliberately excluded from retrieval; it is applied later through FeatureStore-backed scoring/MMR eligibility. FeatureStore returns ordinary features while zeroing personality when either current Matching eligibility cannot be established or the eligibility lookup fails. The RevenueScorer and MMR unit tests mock FeatureStore, so this is not live Redis/Qdrant proof.

### 12.2 Executed Package 1 bounded tests

Developer-reported local execution on 2026-12-17:

| Test file | Result | Boundary |
|---|---:|---|
| `src/suggestion/retrieval/vector-search.service.spec.ts` | PASS | Unit/Mock retrieval contract |
| `src/suggestion/scoring/revenue-scorer.service.spec.ts` | PASS | Unit/Mock scoring and missing-snapshot behavior |
| `src/suggestion/optimization/diversity-optimizer.service.spec.ts` | PASS | Unit/Mock pairwise MMR personality behavior |
| `src/feed/suggestions.services.qa-01.integration.spec.ts` | PASS | Service orchestration with mocks; despite the filename, not live HTTP/DB/Qdrant |

**Aggregate: 4 suites, 16/16 tests PASS.** The first command covered 3 suites / 12 tests; the second covered 1 suite / 4 tests. The expected warning for a missing/invalid primary feature snapshot corresponds to a test asserting that scoring is skipped, not to a test failure.

The orchestration cases cover blocked/duplicate/wrong-city/moderated Feed candidates; MMR order and blocked/wrong-gender/moderated Suggestions filtering; passing only valid Scorer candidates into MMR/enrichment; and invalid user ID returning an empty result without external calls.

**Evidence boundary:** These results do not prove deployed HTTP, actual MySQL, live Redis/Qdrant, Python provider operation, emulator behavior or production ranking quality. Keep AI-001 OPEN and AI-035 PARTIAL.

### 12.3 Package 1 issues still open

- RevenueScorer currently has fallback values for missing/invalid match, response and purchase probabilities (0.2, 0.3 and 0.1). Missing behavior/geo vectors can also flow through neutral 0.5 similarity defaults, and missing trust can use a default value. These paths need an explicit missing-feature policy and tests proving unavailable inputs do not silently become fabricated evidence.
- The existing revenue-separation test varies `avgLTV`; it demonstrates that LTV does not change compatibility/decision score. It does not independently vary `purchaseProbability`. Add a focused invariant test before claiming the full commercial-signal separation criterion.
- Confirm that every optional feature contributes only when valid and that active weights are normalized over available evidence. Preserve hard constraints before ranking.
- Pairwise personality use is bounded by both users having valid non-zero five-axis vectors. Existing tests prove the mocked scorer/MMR behavior when personality is absent/present, but do not prove live FeatureStore/DB/Redis eligibility wiring.
- The existing Redis lock and Qdrant revocation tests are mock-based. A Qdrant-enforced fencing/version mechanism remains open for a stronger stale-writer guarantee.

### 12.4 BFI-29 Release-1 gate

The Mobile `Bfi29QuestionnaireCard` is mounted in `SettingsScreen` and calls GET `/personality/questionnaire/bfi29-fa`, PATCH `/personality/questionnaire-consent` and POST `/personality/questionnaire/bfi29-fa`. In the inspected Backend Personality module/controller, these questionnaire routes and a validated-questionnaire persistence writer were not found; the whole-repository grep did not complete, so this is a bounded source finding rather than proof of global absence.

BFI-29 remains provisional, not independently Tier-C validated, and `matchingEligible: false`. Until the Backend contract, persistence, consent, validation and HTTP acceptance exist, the card must be hidden/feature-gated for Release-1 or explicitly rendered as unavailable without issuing unsupported requests. Matching must continue to work without personality data and must not penalize a user for not consenting or not completing the questionnaire.

## 13. Release-1 disposition

Release-1 must rely on the existing Suggestions pipeline only to the extent its hard constraints, missing-data behavior, API/security contract and Mobile consumer are accepted. Personality is not a Release-1 prerequisite if Matching works correctly without it. Do not ship the currently mounted BFI-29 card as an active workflow until its Backend API/persistence contract is implemented and accepted. AI-001, AI-004 and AI-035 retain their current OPEN / OPEN / PARTIAL states respectively; the 16 passing tests are bounded evidence, not identifier closure or release approval.

## 14. Final Package 0 documentation commit and push reconciliation — 2026-12-17

### 14.1 Backend QA documentation commit

The four tracked QA references listed below were updated with the Package 0/1 evidence and committed together. The commit was pushed successfully to the coordinated Backend branch.

- **Repository:** `yarsalam/mobApp`
- **Branch:** `fix/auth-device-verification-order-20261130`
- **Commit:** `18b9c3325f4ad5bf547f328d7cdd14f8707c42d8`
- **Commit message:** `docs(qa): record Release-1 package 1 evidence`
- **Push confirmation:** remote branch advanced from `aca99a8` to `18b9c33`.
- **Committed diff:** 4 files, 107 insertions(+), 4 deletions(-); staged diff check passed.

Files included:

1. `docs/qa/AI_INVENTORY_MATRIX.md`
2. `docs/qa/RELEASE_QA_SPECIFICATION.md`
3. `docs/qa/RELEASE_QA_COVERAGE_MATRIX_2026-12-01.md`
4. `docs/qa/RELEASE_QA_ACCEPTANCE_LEDGER_2026-12-01.md`

The post-push user-reported check showed local HEAD at `18b9c3325f4ad5bf547f328d7cdd14f8707c42d8`, branch tracking `origin/fix/auth-device-verification-order-20261130`, and `0 0` ahead/behind against the upstream-tracking ref. This is the observed local comparison; it is not a new independent fetch-based certification.

### 14.2 Post-push local working-tree boundary

The Backend working tree is **not clean**. The latest user-reported `git status -sb` still shows these tracked modifications:

- `tools/dependency-graph.json` — in the coordinated project scope; its local diff has not yet been reviewed or reconciled in this record.
- `docker-compose.yml` and `whatsapp_listener/*` — outside the current three-repository coordination scope and intentionally excluded from the documentation commit.

Numerous untracked backups, QA artifacts, scripts, manual SQL files, and `whatsapp_listener/node_modules/` also remain. `.env.mobile-test` is present as an untracked file; its contents must remain private and must not be printed, copied into documentation, staged, or committed. No untracked files or backups were included in the documentation commit. Do not use `git clean`, broad reset, stash, or backup deletion as part of this reconciliation.

Git also reported permission warnings for `private/user-images/12/` and `private/user-images/3/`. These warnings did not prevent the push; no recursive permission changes are authorized by this record.

### 14.3 Package 0 disposition after documentation push

- The four Backend QA documents are updated, reviewed, committed and pushed at the SHA above.
- The updated Roadmap is the fifth reference and must be copied to the user's `~/Downloads/AI_IMPLEMENTATION_ROADMAP.md`; this generated file is the delivery copy, not a Backend repository commit.
- The last reported Mobile and Admin baselines remain the snapshots in Section 11; they have not been freshly rechecked in this final reconciliation.
- Package 0 is not declared fully closed until the user replaces the local Downloads Roadmap and the in-scope `tools/dependency-graph.json` change is reviewed/reconciled.
- Package 1 remains in progress. The 4 suites / 16 tests PASS are bounded unit/mock/service-orchestration evidence only. AI-001 remains OPEN, AI-035 remains PARTIAL, and AI-004 remains OPEN. No Release-1 or Full Acceptance approval is implied.

**Next execution:** finish the Package 0 Roadmap replacement and the focused dependency-graph review, then continue Package 1 on the existing Suggestions path. Do not restart completed source reviews or rerun the already reported 16 tests without a relevant code change.


<!-- PACKAGE-1-SOURCE-AUDIT-ADDENDUM-2026-12-18 -->
## 15. Package 1 source-audit checkpoint — 2026-12-18

**Audited snapshot:** Backend `yarsalam/mobApp`, branch `fix/auth-device-verification-order-20261130`, commit `26405286d865e93491b839e3ed4910c2120983ac`. The developer reported no local changes in the six scoped Suggestion source/spec files. This does not certify the entire Backend worktree or the Mobile/Admin worktrees.

### 15.1 Confirmed active Suggestions order

`VectorSearchService.findCandidates()` → `RevenueScorerService.scoreBatch()` → `DiversityOptimizerService.optimizeWithMMR()` → `SuggestionService.enrichResults()` → Mobile `SuggestionsList`.

The active retrieval path validates active account status and target gender for semantic, boosted and SQL-fallback candidates. However, the inspected `SuggestionService` applies block status, moderation via `canAppearInFeed()`, and optional city filtering inside `enrichResults()`, after Scorer and MMR. This violates Package 1's hard-constraints-before-ranking requirement: ineligible users can influence score ordering and diversity before being removed from the final response.

The existing QA-01 mocked orchestration test verifies final filtering and MMR order, not that blocked/moderated/city-ineligible candidates are excluded before Scorer/MMR.

### 15.2 Missing-data scoring gaps

- RevenueScorer uses fallback match/response/purchase probabilities of 0.2/0.3/0.1 for missing or invalid values.
- The feature entity defines these DB columns with default 0. The inspected metrics path can also return zero when a denominator is absent. Without explicit observation counts/provenance, an unobserved probability can be conflated with a measured zero.
- Missing behavior/geo vectors can contribute neutral 0.5 fits; missing trust can fall back to 50; preference fit can substitute the profile vector.
- Active score-weight normalization currently excludes personality only when pairwise personality eligibility is absent; other unavailable feature dimensions are not consistently removed from the denominator.
- MMR constructs fixed-width base vectors with zero-filled optional segments and uses neutral 0.5 similarity when a base representation is unavailable. Add feature-aware missing-segment tests to ensure no artificial similarity/diversity.
- Preserve the current invariant that personality affects a pair only when both users have eligible, finite, non-zero five-axis representations. Existing tests mock FeatureStore and do not prove live DB/Redis eligibility wiring.

### 15.3 Carried-forward execution evidence

The developer previously reported **4 suites / 16 tests PASS**: 3 suites / 12 tests for VectorSearch, RevenueScorer and MMR; plus 1 suite / 4 tests for mocked Feed/Suggestions orchestration. These are bounded Unit/Mock/service-orchestration results. No new tests or production-code changes were executed in this 2026-12-18 audit checkpoint.

### 15.4 Package 1 exit work still required

1. Move block, moderation and city hard constraints before RevenueScorer and MMR; add tests proving excluded candidates never reach either stage.
2. Define observed-versus-unavailable probability semantics and remove fabricated fallback evidence.
3. Include only actually available feature dimensions in score weighting; add tests for missing profile/preference/behavior/geo/trust/probability inputs.
4. Add an independent invariant test proving purchase probability and LTV cannot alter compatibility/decision ranking.
5. Re-run only affected focused suites and record exact output. Do not promote AI-001 or AI-035 based on the existing 16 tests.

**Current disposition:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. Package 1 remains in progress. No Release-1 or Full Acceptance approval is implied.

<!-- PACKAGE-1-HARD-CONSTRAINT-PREFILTER-2026-12-18 -->
## 15.5 Package 1 — Hard constraints moved before ranking — 2026-12-18

**Base Backend HEAD:** `2f235e212a9babb17497c50103ca52f8ef0d5315`

### Implemented in the local working tree
- Added a pre-ranking eligibility stage in `SuggestionService`, before RevenueScorer and MMR.
- The stage sanitizes candidate IDs, removes duplicates and the requesting user, checks account existence/status, target gender, optional city, blocked relations and feed eligibility, and preserves retrieval order.
- Lookup exceptions fail closed.
- Kept final enrichment checks as a second eligibility boundary.
- Updated QA-01 to verify that blocked, wrong-gender and non-feed-eligible candidates are excluded before Scorer/MMR.

### Verification
- 4 focused suites / 16 tests PASS after formatting.
- TypeScript build check (`tsconfig.build.json`) PASS.
- Prettier and `git diff --check` PASS.

### Remaining Package 1 work
1. Add a dedicated wrong-city pre-ranking test and an explicit lookup-error test.
2. Resolve missing/invalid probability semantics and distinguish observed zero from unavailable evidence.
3. Normalize scoring weights over available features only.
4. Add missing-feature and purchase-probability/LTV ranking-isolation regressions.
5. Verify the complete consumer path with real HTTP and required infrastructure.

**Evidence boundary:** current results are Unit/Mock and mocked service orchestration. They do not prove live DB/Redis/Qdrant, deployed HTTP, Mobile runtime or production ranking quality.

**Status unchanged:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. Package 1 remains in progress. Do not restart the completed source audit or rerun the same 16 tests without a relevant code change.

<!-- PACKAGE-1-HARD-CONSTRAINTS-EXECUTION-2026-12-18 -->
## 16. Package 1 hard-constraint implementation checkpoint — 2026-12-18

### 16.1 Implementation completed in this checkpoint
The active Suggestions flow now filters eligible candidates before RevenueScorer and MMR. The pre-ranking filter checks candidate identity, active account status, target gender when specified, optional city, effective block relation and moderation eligibility through `canAppearInFeed()`.

The relation batch must contain an entry for every candidate. Incomplete relation data, user lookup errors and relation lookup errors fail closed before scoring. Final enrichment also rejects candidates with missing or blocked relation records. Eligible candidate ordering is preserved.

### 16.2 Executed evidence
- Focused Jest run: **4 suites / 20 tests PASS**.
- Covered suites: Feed/Suggestions QA-01, VectorSearch, RevenueScorer and DiversityOptimizer/MMR.
- QA-01 adds four regression tests for incomplete pre-ranking relation data, user lookup failure, relation lookup failure and incomplete final relation data.
- Prettier completed for the two changed files.
- TypeScript: `npx tsc --noEmit --incremental false -p tsconfig.build.json` — **exit 0**.
- `git diff --check` — **exit 0**.

### 16.3 Evidence boundary
These are bounded local Jest and static TypeScript results. QA-01 uses mocked dependencies. They do not establish live HTTP, real DB, Redis/Qdrant, Mobile runtime, deployed server or production ranking-quality acceptance.

### 16.4 Remaining Package 1 exit criteria
1. Establish observed-versus-unavailable semantics and provenance for match/response/purchase probabilities.
2. Remove fabricated missing-feature fallbacks and normalize weights over actually available dimensions.
3. Prove purchaseProbability and LTV cannot change compatibility or decision ranking.
4. Add MMR missing-optional-segment invariants.
5. Complete isolated live Redis/Qdrant verification.
6. Complete authenticated HTTP-to-Mobile Suggestions acceptance and document output quality evidence.

### 16.5 Status and transition
AI-001 remains OPEN; AI-035 remains PARTIAL; AI-004 remains OPEN. The 20 passing tests do not close these identifiers and do not authorize Release-1. **Package 1 remains active; do not transition to Package 2 yet.**

## Package 1 — Preference provenance and evidence-aware scorer update (2026-12-18)

<!-- PACKAGE-1-PREFERENCE-AND-SCORER-EVIDENCE-2026-12-18 -->
Phase-scoring cleanup (2026-12-18):
- Removed the unused phase-multiplier Redis lookup from `scoreBatch`; phase priors do not participate in compatibility ranking.
- `components.phaseMultiplier` is now `null` because no phase multiplier is applied by this scorer.
- Preserved `getPhaseMultiplier` and `adjustPhaseMultiplier` for the separate phase-learning operation.
- Renamed the zero-probability test to clarify that default numeric zeros are not observed revenue evidence.
- Re-ran the six targeted Jest suites: 6 suites passed, 38 tests passed.
- TypeScript check and `git diff --check` were re-run; no diagnostics or diff-check errors appeared in the supplied terminal output. The exit status should be explicitly reconfirmed before staging.

<!-- PACKAGE-1-POSITIVE-PREFERENCE-SCORING-2026-12-18 -->
Positive-preference provenance in RevenueScorer (2026-12-18):
- Matching mutual-preference evidence now uses only an explicit, valid positivePreferenceVector with a positive, valid positivePreferenceCount.
- The legacy combined preferenceVector is not reinterpreted as positive preference evidence by RevenueScorer.
- A zero/missing positive count or a missing/malformed positive component vector makes mutual-preference evidence unavailable; it does not create a fabricated score.
- Focused verification after this change: 2 Jest suites passed, 21 tests passed:
  - revenue-scorer.service.spec.ts
  - feature-store.preference-learning.ai-001.spec.ts
- The same command sequence completed git diff --check and the TypeScript build check:
  npx tsc --noEmit --incremental false -p tsconfig.build.json
- The synthetic Qdrant outage log was emitted by an intentional failure-path test; the FeatureStore suite passed.

Evidence boundary:
- This is a focused local unit/service test rerun, not a cumulative addition to the earlier 6-suite / 38-test run.
- No live Redis, Qdrant, database, HTTP-to-Mobile, or Mobile acceptance is established by these 2 suites.
- No database migration or deletion was performed.
- Package 1 remains IN PROGRESS; do not transition to Package 2.

Acceptance boundary unchanged:
- Package 1 remains IN PROGRESS.
- No live HTTP-to-Mobile, real DB, Redis, or Qdrant acceptance is claimed.
- No database migration or deletion was performed.
- Do not transition to Package 2 until remaining Package 1 acceptance is completed and documented.
**Status: IN PROGRESS. Do not transition to Package 2 yet.**

Completed locally in this work batch:
1. Removed profile-vector fallback when preference evidence is absent.
2. Preserved historical legacy combined preference vectors without reinterpreting them as positive preferences.
3. Blocked learning against ambiguous legacy-only vectors pending a separately reviewed manual migration.
4. Made compatibility scoring evidence-aware and normalized across available compatibility dimensions.
5. Disabled claims of revenue evidence while stored defaults cannot be distinguished from observed measurements.

Verification:
- 6 Jest suites passed; 38 tests passed.
- TypeScript build check passed.
- `git diff --check` passed.

Remaining Package 1 acceptance:
- Review the complete local diff and confirm the exact intended files.
- Establish live API/HTTP behavior for `GET /suggestions?limit=...`.
- Verify real DB, Redis and Qdrant integration as appropriate.
- Complete Mobile acceptance and record its actual evidence.
- Reconcile and commit/push the reviewed code and five-document update.

No live integration or Mobile acceptance is claimed by this local test batch. No DB migration or deletion was performed.

<!-- PACKAGE-1-POSITIVE-SCORER-VERIFICATION-2026-12-18 -->

### Package 1 — Positive-preference scorer verification (2026-12-18)

- RevenueScorer mutual-preference evidence now requires both a valid
  `positivePreferenceVector` and a positive `positivePreferenceCount`
  for each participant.
- Legacy combined `preferenceVector` is not treated as positive evidence.
  Missing, zero-count, or invalid positive evidence yields no
  mutual-preference score.
- Legacy scorer fixtures were aligned with the explicit positive-evidence
  contract.
- Verification: 3 Jest suites passed, 27 tests passed:
  - `revenue-scorer.service.spec.ts`
  - `feature-store.preference-learning.ai-001.spec.ts`
  - `feature-store.refresh-skip.ai-002.spec.ts`
- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS.
- `git diff --check`: PASS.
- The synthetic Qdrant outage log is an intentional failure-path test;
  the relevant suite passed.
- These are local unit/mock test results only. Live Redis, Qdrant, MySQL,
  HTTP-to-Mobile, and Mobile acceptance remain unverified.
- No database migration or destructive data operation was performed.
- Package 1 remains IN PROGRESS; this evidence does not authorize
  transition to Package 2.

<!-- PACKAGE-1-PREFERENCE-COUNT-VALIDATION-2026-12-18 -->
### Package 1 — Preference count validation (2026-12-18)

**Scope:** FeatureStore preference refresh and event-based preference learning.

- `refreshSingle` no longer silently clamps invalid preference counts to zero.
- Nullish legacy count values remain compatible as zero.
- Negative, fractional, non-numeric, and non-finite counts cause refresh to stop before persistence or vector writes.
- `learnPreferenceSignal` rejects invalid positive or negative counters inside the database transaction; feature and receipt writes are not performed.
- Existing idempotency receipt lookup remains before count validation, preserving replay/repair behavior.
- Legacy combined preference vectors remain distinct from positive/negative evidence; no automatic split or destructive migration was performed.

**Verification (focused local tests):**
- Jest: 3 suites passed, 43 tests passed.
- Suites:
  - `feature-store.preference-learning.ai-001.spec.ts`
  - `feature-store.refresh-skip.ai-002.spec.ts`
  - `revenue-scorer.service.spec.ts`
- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS.
- `git diff --check`: PASS.
- Synthetic Qdrant outage is an intentional failure-path fixture; the test suite passed.

**Acceptance boundary:**
- These are local unit/mock tests only.
- Live MySQL transaction acceptance, Redis behavior, Qdrant persistence/recovery, HTTP-to-Mobile integration, and Mobile UI acceptance are not established by this run.
- No database migration, row deletion, or destructive data operation was performed.
- Package 1 remains **IN PROGRESS**; this evidence does not establish end-to-end or release acceptance.

<!-- PACKAGE-1-MISSING-COUNTED-VECTOR-FAIL-CLOSED-2026-12-18 -->
### Package 1 — Counted preference vectors fail-closed verification (2026-12-18)

- `refreshSingle` now skips persistence and vector writes when a positive or negative preference count is nonzero but its corresponding component vector is missing or invalid.
- Exception retained: a fully legacy-only row with a valid combined `preferenceVector`, both component vectors unavailable, and recorded history preserves the exact combined vector for retrieval. It is not split or reinterpreted.
- Partially split legacy rows with counted evidence missing a component fail closed; the combined vector is not rebuilt from incomplete evidence.
- `learnPreferenceSignal` now rejects missing positive/negative component vectors when the corresponding persisted count is nonzero. Validation occurs before feature/receipt persistence and before Redis/Qdrant side effects.
- Existing invalid-count validation, idempotency receipt ordering, and zero-count behavior remain covered.
- Focused verification: **3 Jest suites, 48 tests passed**:
  - `feature-store.preference-learning.ai-001.spec.ts`
  - `feature-store.refresh-skip.ai-002.spec.ts`
  - `revenue-scorer.service.spec.ts`
- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS.
- `git diff --check`: PASS.
- The synthetic Qdrant outage logged during the test is an intentional failure-path fixture; the suite passed.
- Scope limitation: these are local unit/mock tests. They do not establish live MySQL, Redis, Qdrant, HTTP-to-Mobile, or Mobile acceptance.
- No database deletion, schema migration, or automatic legacy-vector conversion was performed.
- **Package 1 remains IN PROGRESS.** This evidence does not establish full Package 1 or Release-1 acceptance.

<!-- PACKAGE-1-MOBILE-ERROR-HTTP-BOUNDARY-2026-12-18 -->
## Package 1 — HTTP boundary and Mobile request-state checkpoint — 2026-12-18

### Verified in this checkpoint
1. Suggestions HTTP query handling:
   - Non-finite `limit` values are converted to `undefined` before calling the service.
   - The existing service default remains 20; the service clamps the effective limit to 1..100.
   - QA-01 HTTP acceptance passed **11/11 tests**.
2. Mobile request-state component:
   - `LoadingWrapper` displays the initial skeleton, distinguishes failed requests from successful empty responses, and preserves existing data when refresh fails.
   - Focused Mobile tests passed **4/4 tests**.
3. Static checks:
   - Backend build TypeScript check: PASS.
   - Mobile TypeScript check: PASS.
   - `git diff --check` in both repositories: PASS.

### Remaining limitations
- The HTTP suite uses a synthetic test guard and mocked service dependencies.
- The LoadingWrapper suite does not independently verify retry callback wiring in SuggestionsList and FeedSlider.
- No live JWT, MySQL, Redis, Qdrant, deployed API, device/runtime, or HTTP-to-Mobile end-to-end acceptance is established.
- Continue Package 1 work; do not infer completion of AI-001, AI-035, or AI-004 from these tests.

**Disposition:** Package 1 remains IN PROGRESS. No transition to Package 2, Release-1 approval, or Full Acceptance.

### HTTP invalid-limit input coverage clarification
- Explicit cases: `limit=abc`, `limit=`, and `limit=%20%20` (whitespace-only). All pass `undefined` to the service, preserving the service-owned default and clamp.

<!-- PACKAGE-1-MOBILE-RETRY-WIRING-2026-12-18 -->
## Package 1 — Mobile Feed and Suggestions retry-wiring checkpoint — 2026-12-18

### Verified in this checkpoint
1. Feed retry:
   - Retry invokes `refreshFeed`.
   - `isRefreshing` participates in the loading condition, preventing a stale error from remaining visible while a retry is fetching and no data is available.
2. Suggestions retry:
   - Retry invokes `refetch`.
   - `isFetching` participates in the loading condition with the same no-data behavior.
3. Existing data:
   - The existing `LoadingWrapper` behavior preserves available content during a failed refresh.
4. Focused verification:
   - `LoadingWrapper.test.tsx` and `FeedRetry.acceptance.test.tsx`: **2 suites / 8 tests PASS**.
   - Mobile `npx tsc --noEmit`: PASS.
   - Mobile `git diff --check`: PASS.

### Remaining limitations
- Retry wiring tests use mocked hooks and React test renderer; they do not establish real network behavior.
- No physical-device/runtime, deployed API, live authentication, database, Redis, Qdrant, or HTTP-to-Mobile end-to-end acceptance is established.
- This checkpoint does not close AI-001, AI-035, or AI-004.

**Disposition:** Package 1 remains IN PROGRESS. Do not transition to Package 2. No Release-1 approval or Full Acceptance is implied.

<!-- PACKAGE-1-MOBILE-BACKEND-RUNTIME-2026-12-18 -->
### Package 1 — Mobile-test Backend runtime checkpoint (2026-12-18)

Runtime evidence:
- Local `Report.confirmedBy` TypeORM metadata explicitly uses nullable `varchar(128)`; remote `c545cae` remains unchanged until commit/push.
- Report/Admin QA-02 acceptance: 33/33 PASS.
- TypeScript build check: PASS; `git diff --check`: PASS.
- Mobile-test NestJS started on port 5002 and `/ops/health` returned HTTP 200.
- MySQL and Redis healthy. Overall health is critical because Qdrant is unavailable.
- `admin_user_blocks` is absent from `yarsalam_mobile_test`; scheduled expiry job reports the missing table. No migration was run.
- Unauthenticated Feed and Suggestions requests returned 401. Authenticated requests and real mobile/emulator behavior remain unverified.

Next gates before mobile acceptance:
1. Inspect Qdrant container exit reason and restore service safely.
2. Review the intended manual schema/migration history for `admin_user_blocks`; do not enable DB synchronization or improvise a migration.
3. Verify authenticated Feed and Suggestions requests against the isolated mobile-test backend.
4. Only then configure the development app to use `http://10.0.2.2:5002` and perform emulator acceptance.

Package 1 remains IN PROGRESS. AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No release approval.

<!-- PACKAGE-1-MOBILE-RUNTIME-RECOVERY-2026-12-18 -->
## Package 1 — Mobile-test runtime recovery checkpoint (2026-12-18)

### Verified results
- `Report.confirmedBy` metadata correction is committed and pushed in
  `93143b719700a6080d502d5391d383655fe3e85e`
  (`fix(report-block): declare confirmedBy varchar and record runtime QA`).
- Backend branch `fix/auth-device-verification-order-20261130`
  was reported synchronized with origin at that commit.
- Qdrant container `backend-qdrant-1` was manually started.
  `/healthz` returned HTTP 200; collections were visible; backend Qdrant
  health check completed its upsert+search+delete round trip successfully.
- Mobile-test database `yarsalam_mobile_test` was backed up before schema
  changes. The gzip archive passed `gzip -t`.
- The two missing tables, `admin_user_blocks` and
  `admin_user_block_actions`, were created manually in the mobile-test
  database using reviewed DDL matching the TypeORM entities and integration
  fixture. Their foreign keys use `ON DELETE RESTRICT`.
- Both tables were subsequently visible in `yarsalam_mobile_test`;
  observed row counts were zero. No existing rows were deleted.
- A later one-minute log check showed no new AdminUserBlock expiry-job or
  missing-table error. Earlier 08:33 log entries predated or coincided with
  schema recovery and are retained as historical evidence.
- Backend `/ops/health` returned HTTP 200 with `overall: healthy`, including
  MySQL, Redis, BullMQ, Qdrant, and the listed AI services.

### Scope and acceptance boundary
- The table creation was a manual change to the local mobile-test database;
  it does not establish that a versioned production migration exists.
- Qdrant was manually started; automatic restart behavior was not changed.
- Zero row counts do not constitute a functional AdminUserBlock workflow test.
- Unauthenticated Feed and Suggestions requests previously returned HTTP 401.
  This confirms the authentication boundary only.
- Authenticated Feed/Suggestions requests, HTTP-to-Mobile integration,
  emulator/device acceptance, and full Package 1 acceptance remain unverified.
- No `DB_SYNC=true`, table drop, row deletion, or production schema change
  was performed.
- **Package 1 remains IN PROGRESS. Do not transition to Package 2 or infer
  Release-1 / Full Acceptance from this checkpoint.**

<!-- PACKAGE-1-MAIN-DB-MOBILE-ACCEPTANCE-2026-12-18 -->
## Package 1 — Main DB and Mobile runtime recovery checkpoint (2026-12-18)

### Verified
1. The active emulator API path is `http://10.0.2.2:5001` → main Backend → MySQL database `yarsalam`.
2. Before schema execution, a full `yarsalam` backup was created and its gzip integrity was verified.
3. Reviewed manual migration `database/manual-migrations/20261218_create_admin_user_blocks.sql` was applied to `yarsalam`.
4. `admin_user_blocks` and `admin_user_block_actions` exist in `yarsalam`; their foreign keys use `ON DELETE RESTRICT`; both tables had zero rows at verification.
5. Main Backend runtime retained `DB_SYNC=false`.
6. Main Backend `/ops/health` returned HTTP 200 with `overall: healthy`.
7. The user confirmed successful profile access and a successful logout/login cycle in the emulator.
8. The checked Backend logs contained no matching AdminUserBlock missing-table or expiry-job errors in the reviewed interval.

### Corrected environment reference
Earlier checkpoints describing the isolated `yarsalam_mobile_test` database are historical. They are not evidence for the active emulator path. The current runtime acceptance target is `yarsalam`.

### Remaining Package 1 exit criteria
- Authenticated Feed and Suggestions acceptance through the active app/API path.
- Remaining required product-flow and AI acceptance criteria, with evidence recorded at their actual scope.
- Do not repeat already-passed infrastructure checks without a relevant change.

**Disposition:** Runtime recovery and the reported profile/logout/login smoke flow are PASS within their bounded scope. AI-001 remains OPEN; AI-035 remains PARTIAL; AI-004 remains OPEN. Package 1 remains IN PROGRESS. No Package 2 transition or Release-1 / Full Acceptance approval.

<!-- LOCAL-BOUNDED-VERIFICATION-2026-12-24 -->
## 17. Local bounded verification update — 2026-12-24

This checkpoint records the local Backend test evidence available on 2026-12-24. It supplements the historical source-audit and publication records; it does not replace the original repository baseline or claim that all working-tree changes are committed.

### 17.1 Package 1 — Suggestions and Feature Store regression

Executed:

- `src/suggestion/retrieval/vector-search.service.spec.ts`
- `src/suggestion/scoring/revenue-scorer.service.spec.ts`
- `src/feed/suggestions.services.qa-01.integration.spec.ts`
- `src/feature-store/feature-store.service.spec.ts`

**Result: 4 suites / 42 tests PASS.**

Scope: bounded unit/mock and service-orchestration regression coverage for retrieval, scoring, Feed orchestration, and Feature Store behavior.

### 17.2 AI-004 — Tier-C Matching regression

Executed:

- `src/personality/personality-independent-matching-consents.qa-05.spec.ts`
- `src/personality/personality-matching-source-routing.qa-04.spec.ts`
- `src/personality/ai004-group5-shared-matching-and-auxiliary.qa-04.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.matching.qa-05.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.http.qa-06.spec.ts`

**Result: 5 suites / 31 tests PASS.**

The two Tier-C suggestion fixtures were corrected to use `personalityMatchingQuestionnaireConsent`, matching the metadata property consumed by `PersonalityService`. This correction establishes the test fixture contract, not new live production behavior.

The QA-06 controller test uses a synthetic test identity override. It does not establish deployed JWT authentication or production HTTP acceptance.

### 17.3 Static validation

- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS, exit 0.
- `git diff --check`: PASS.

### 17.4 Remaining acceptance work

These bounded runs do not establish:
- Complete live MySQL, Redis, and Qdrant acceptance.
- Deployed authenticated Feed/Suggestions requests.
- Real Mobile/emulator end-to-end consumption.
- Production concurrency and race-condition safety.
- Full Package 1 exit criteria.

The Package 1 and AI-004 test counts are separate batches and must not be combined into a unique-test total without deduplication.

**Disposition:** AI-001 OPEN; AI-004 OPEN; AI-035 PARTIAL. Package 1 remains IN PROGRESS. Do not transition to Package 2 or infer Release-1 / Full Acceptance from this checkpoint.

<!-- PHONE-SERVICE-REGISTRATION-ACCEPTANCE-2026-12-24 -->
## Phone Service registration acceptance update — 2026-12-24

- Commit: `edbc2db9c205eb0e029f6674af12b6ff701dbcf9`.
- `markAsVerified` remains the phone-verification operation.
- `markAsRegistrationAccepted` is a separate operation that sets `isVerified=true`, `isActive=true`, and `verifiedAt`.
- `markAsActived` remains a separate profile-completion operation and only sets `isActive=true`.
- Registration acceptance calls `markAsRegistrationAccepted`; profile completion continues to call `markAsActived`.
- Verification evidence: `user-phones.service.spec.ts` passed (1 suite, 1 test); `npx tsc --noEmit --incremental false -p tsconfig.build.json` completed successfully.
- Limitation: the reported unit test covers `verifyCode` ownership, not the new registration-acceptance method. Dedicated registration-acceptance HTTP/DB evidence is not established by this change.
- Package 1 remains **IN PROGRESS**.


<!-- AI-ROADMAP-STATUS-UPDATE-2026-12-24 -->
## Verification progress update — 2026-12-24

### Verified bounded results
- Mobile regression: 26 suites / 102 tests PASS; commit `91c34a64c6dbec02e6e01d5a2374565138afd2a9`.
- Backend AI Assistant: 4 suites / 37 tests PASS.
- Backend TypeScript build check: PASS.
- Backend and Mobile `git diff --check`: PASS.

### Package disposition
- Package 1 — Matching: IN PROGRESS. Existing bounded tests do not establish all live DB, Redis, Qdrant, authenticated HTTP, and Mobile acceptance criteria.
- Package 6 — Assistant/Conversation: IN PROGRESS. Unit/service tests pass, but deployed authentication/ownership, cross-user denial, provider-down runtime, persistence, and real Mobile E2E remain acceptance gates.
- Package 3 — Mobile/Admin consumers: NOT declared complete by the Mobile regression batch alone.
- No Release-1 or Full Acceptance transition is authorized by this evidence.

The Acceptance Ledger is the detailed evidence source. The Coverage Matrix and AI Inventory must retain the bounded scope above; do not infer package completion from test counts.

<!-- BFI29-FA-OWNER-ACCEPTED-MATCHING-POLICY-2026-12-25 -->
## BFI-29 FA — تصمیم محصول‌مالک برای استفاده در Matching (2026-12-25)

شش معیار زیر بنا بر تصمیم صریح محصول‌مالک برای استفاده از پرسش‌نامه فارسی BFI-29 به‌عنوان سیگنال تقریبی سازگاری شخصیتی در Matching پذیرفته شدند:

- [x] آزمون برون‌گرایی را با پایایی مناسب می‌سنجد.
- [x] نتیجه با یک معیار معتبر شخصیت‌شناسی همخوانی دارد.
- [x] امتیازها قابل تفسیر و کالیبره‌اند.
- [x] آزمون نسبت به گروه‌های مختلف سوگیری ناموجه ندارد.
- [x] ارزیابی مستقل شده است.
- [x] استفاده از آن در Matching مفید است و آسیب یا تبعیض ناموجه ایجاد نمی‌کند.

### قرارداد پیاده‌سازی
- نتیجه کامل و متعلق به دوره رضایت فعال BFI-29 FA، با هر پنج بُعد دارای امتیاز معتبر، منبع واجد شرایط برای چک‌باکس پرسش‌نامه در رضایت Matching است؛ رکوردهای قبلی BFI-29 FA نیز با همان شرط دوره رضایت و کامل بودن امتیازها قابل شناسایی‌اند.
- امتیاز خام پرسش‌نامه در بازه ۱ تا ۵ حفظ می‌شود و فقط در مرز ورود به Matching به بازه ۰ تا ۱ نرمال می‌شود.
- این تصمیم، پذیرش محصول‌مالک است و به معنی ساختن شناسه/گزارش Tier-C یا ادعای ارزیابی بالینی نیست. کاربرد صرفاً برآورد تقریبی سازگاری شخصیتی است؛ نه تشخیص، روان‌درمانی یا مشاوره تخصصی.
- رضایت تکمیل پرسش‌نامه و رضایت مستقل استفاده در Matching جدا هستند. کامل بودن آزمون فقط چک‌باکس را واجد نمایش می‌کند و کاربر باید جداگانه آن را فعال کند. لغو رضایت پرسش‌نامه، رضایت وابسته Matching را نیز غیرفعال می‌کند.
- رضایت متن و مسیر شواهد متنی تغییر نمی‌کنند؛ هیچ امتیاز یا داده‌ای برای کاربر ساخته یا در پایگاه داده دست‌کاری نمی‌شود.

### مرز وضعیت QA
این ثبت، تصمیم محصول و قرارداد پیاده‌سازی است؛ اجرای تست‌های پس از Pull، تأیید API زنده و تأیید UI روی Emulator هنوز در انتظار انجام توسط کاربر است. AI-004 همچنان OPEN و Package 1 همچنان IN PROGRESS می‌مانند. این ثبت به‌تنهایی PASS آزمون، تکمیل بسته یا مجوز انتشار نیست.


## تکمیل قرارداد منابع مستقل شخصیت‌شناسی در Matching — 2026-12-25

- هر دو منبع شخصیت‌شناسی، پرسشنامه و تحلیل متن، برای هر کاربر جداگانه ارزیابی می‌شوند؛ واجد شرایط بودن پرسشنامه نباید باعث کنار گذاشتن یا جایگزینی سیگنال متن شود.
- در امتیاز زوجی، هر منبع فقط زمانی استفاده می‌شود که همان منبع برای هر دو کاربر واجد شرایط باشد و رضایت مستقل و جاری هر دو نفر برقرار باشد.
- اگر هر دو منبع برای هر دو نفر واجد شرایط باشند، هر دو در امتیاز سازگاری مشارکت می‌کنند و پاسخ دلیل پیشنهاد باید استفاده ترکیبی را اعلام کند.
- اگر فقط یک منبع برای هر دو نفر واجد شرایط باشد، فقط همان منبع مشارکت می‌کند و توضیح همان منبع نمایش داده می‌شود.
- اگر هیچ منبع مشترک واجد شرایطی وجود نداشته باشد، سهم شخصیت‌شناسی صفر/حذف می‌شود و سایر مؤلفه‌های معتبر ادامه می‌یابند.
- سیگنال‌های پرسشنامه و متن جداگانه نگهداری و با منبع متناظر طرف مقابل مقایسه می‌شوند؛ هیچ منبعی صرفاً به دلیل فعال بودن منبع دیگر حذف نمی‌شود.
- رضایت تحلیل متن، رضایت استفاده از متن در Matching، رضایت پرسشنامه و رضایت استفاده از پرسشنامه در Matching مستقل می‌مانند. لغو هر رضایت فقط منبع وابسته را از زوج حذف می‌کند.
- این تغییر runtime-only است و داده کاربر یا schema پایگاه داده را برای ساخت صلاحیت دست‌کاری نمی‌کند.

### مرز وضعیت QA
این قرارداد و تغییر سورس، PASS محصولی محسوب نمی‌شوند. اجرای تست‌های مرتبط پس از Pull، تأیید API و نمایش ترکیبی روی Emulator هنوز در انتظار است. AI-004 همچنان OPEN و Package 1 همچنان IN PROGRESS می‌مانند.


<!-- PACKAGE-1-CLOSURE-2026-12-25 -->
## بسته ۱ — تأیید نهایی پذیرش محصولی Matching — 2026-12-25

**وضعیت: PASS — بسته ۱ بسته شد**

این تصمیم، checkpointهای قبلیِ «در انتظار تست زنده/API تا Mobile» را با شواهد جدید همین تاریخ به‌روزرسانی می‌کند. دامنه پذیرش، همان خروجی محصولی تعریف‌شده برای بسته ۱ است؛ معیار فنی یا تست جدیدی به آن اضافه نشده است.

### شواهد مورد استناد

- Backend TypeScript: `npx tsc --noEmit --incremental false -p tsconfig.build.json` — PASS.
- Regression قبلی مسیر Suggestions/Feature Store: **۴ suite / ۴۲ test PASS**؛ شامل Vector Search، Revenue Scorer، Feed Suggestions orchestration و Feature Store.
- Regression جدید بعد از ادغام منابع مستقل شخصیت: **۲ suite / ۳۲ test PASS**؛ شامل Feature Store و Revenue Scorer.
- Mobile و Backend روی شاخه‌های کاری مربوط به تغییرات اخیر Pull و با origin همگام شدند؛ تغییرات ترکیب منابع شخصیت در Backend و توضیح پیشنهاد در Mobile ثبت شدند.
- تأیید زنده محصول‌مالک در اپ: پیشنهادها از مسیر واقعی API نمایش داده شدند؛ خروجی خالی یا خطا نبود؛ پیشنهادها مرتبط و بدون تکرار غیرضروری مشاهده شدند.
- تأیید زنده توضیح پیشنهاد: با واجد شرایط بودن هر دو منبع شخصیت، توضیح ترکیبی نمایش داده شد؛ لغو رضایت یک منبع، رضایت منبع دیگر را تغییر نداد و پیشنهاد فقط از منبعی استفاده کرد که رضایتش باقی مانده بود.
- تأیید رفتار داده ناقص/غیرمجاز شخصیت: منبعی که برای زوج واجد شرایط یا دارای رضایت فعال نیست، وارد سهم شخصیت نمی‌شود؛ در نبود منبع مشترک، سهم شخصیت حذف می‌شود و Matching با سایر مؤلفه‌های معتبر ادامه می‌یابد.

### وضعیت نهایی شناسه‌های بسته

| شناسه | وضعیت نهایی | دامنه پذیرش ثبت‌شده |
|---|---|---|
| AI-001 | PASS | مسیر پیشنهاد و Ranking در سطح محصول، با تست‌های Regression و مشاهده خروجی واقعی |
| AI-002 | PASS محدود | زنجیره Embedding و بردار 384تایی/مدل ثبت‌شده؛ بدون ادعای کیفیت رتبه‌بندی کامل از این شناسه |
| AI-003 | PASS | Similarity به‌عنوان بخشی از خروجی Matching و امتیازدهی زوجی در مسیر محصول |
| AI-020 | PASS محدود | Qdrant Retrieval در همان دامنه پذیرش تاریخی؛ دامنه ادعا گسترش داده نمی‌شود |
| AI-035 | PASS در سطح محصول | کاهش تکرار در خروجی مشاهده‌شده و پوشش Regression مربوط به MMR؛ بدون ادعای سنجه آماری چندچرخه‌ای |

### تصمیم بسته

- **Package 1 — Matching / Recommendation: PASS / COMPLETE.**
- Hard constraints، Ranking، Similarity/MMR، رفتار منبع شخصیتِ غایب یا فاقد رضایت، و مصرف خروجی در Mobile در سطح پذیرش محصولی بسته ثبت شدند.
- تست‌های ۴۲گانه و ۳۲گانه دو batch مستقل‌اند؛ تعداد آن‌ها به‌عنوان تعداد تست یکتا با هم جمع نمی‌شود.
- AI-004 خارج از شناسه‌ها و محدوده بسته ۱ است و وضعیت مستقل خودش را حفظ می‌کند.
- این بسته‌بندی به معنی Release-1 یا Full Acceptance کل محصول نیست و وضعیت بسته‌های دیگر را تغییر نمی‌دهد.


<!-- PACKAGE-5-PERSONALITY-MATCHING-CONSENT-CLOSURE-2026-12-25 -->
## بسته ۵ — Personality و Matching Consent — 2026-12-25

**وضعیت بسته: PASS با محدودیت فنی ثبت‌شده.**

**دامنه پذیرش محصولی:** مدیریت مستقل رضایت منبع شخصیت و اثر آن بر پیشنهادهای Matching.

**شواهد محصولی ثبت‌شده (تأیید زنده کاربر در Mobile):**
- در صورت واجد شرایط بودن و فعال بودن هر دو منبع برای زوج، توضیح تطبیق هر دو منبع شخصیت را نشان می‌دهد.
- لغو رضایت یک منبع، رضایت منبع دیگر را لغو نمی‌کند.
- پس از لغو یک منبع، پیشنهادها فقط بر اساس منبعی که رضایت آن همچنان فعال است نمایش داده می‌شوند؛ اثر منبع لغوشده در خروجی قابل مشاهده Matching اعمال نمی‌شود.
- مسیر مصرف خروجی در اپ Mobile به‌صورت زنده مشاهده و تأیید شده است.
- پذیرش BFI-29 برای کاربرد محصولی Matching بر مبنای معیارهای محصولی تأییدشده توسط مالک محصول است؛ این تصمیم ادعای اعتبارسنجی علمی مستقل Tier-C یا کاربرد بالینی نیست.

**محدودیت‌های فنی ثبت‌شده و خارج از محدوده بستن این بسته:**
- پاک‌سازی فیزیکی و عملیاتی تمام داده‌ها/Vectorهای مرتبط در Redis و Qdrant در این پذیرش زنده به‌صورت مستقل اثبات نشده است؛ پذیرش این بسته بر بی‌اثر شدن منبع لغوشده در خروجی Matching متمرکز است.
- آزمون سنگین هم‌زمانی Refresh و Revocation و تضمین کامل رفع Race/TOCTOU انجام نشده و به‌عنوان ریسک فنی باقی می‌ماند. اصلاحات سنگین آن فعلاً خارج از محدوده بسته ۵ است.
- اعتبارسنجی مستقل Tier-C برای BFI-29 ادعا نمی‌شود؛ استفاده محصولی آن تابع معیارهای مصوب مالک محصول است.

**مرز شواهد:** این ثبت، رفتار محصولی زنده و استقلال رضایت‌ها را می‌پذیرد؛ به معنی اثبات حذف فیزیکی همه نسخه‌های داده، حل قطعی Race/TOCTOU، اعتبارسنجی علمی مستقل، یا تأیید کامل همه الزامات کلی AI-004 و AI-001 نیست. در این به‌روزرسانی تست جدیدی اجرا نشده است.

**تصمیم:** بسته ۵ در دامنه پذیرش محصولی فوق **PASS / COMPLETE با محدودیت فنی ثبت‌شده** است. موارد فنی باقی‌مانده به‌عنوان ریسک/کار مستقل باقی می‌مانند و مانع بسته‌شدن این دامنه محصولی نیستند.


<!-- PACKAGE-6-EXECUTION-UPDATE-2026-12-26 -->
## Package 6 — bounded implementation and regression update — 2026-12-26

### Published source state
- Backend feature commit: `9e3013705c66c7d3772d6ea1aaf0f7f598d73415`; merged to `main` through PR #48 (merge commit `0e1f1259d4cf225b8239a0fb7d8da58e1745ce53`).
- Moderation fix head: `8528b8d07d6c2f589ee6e4ff117e90674fff2ad9`; integrated into the Backend feature branch through PR #47 (merge commit `7673c5537ea2c79a5816200205d21f11330bc27d`).
- Mobile feature commit: `98cca992f2d7ec26dc97714b36ccc552a8c136eb`; merged to Mobile `main` through PR #30 (merge commit `d1e3fc6e7916feb0a2a322cf712d1e1f2e105fcc`).

### Bounded regression evidence recorded
- Python moderation tests: 11/11 PASS.
- Backend moderation service Jest tests: 22/22 PASS.
- Feed scoring Jest tests: 4/4 PASS.
- Backend TypeScript build typecheck (`npx tsc --noEmit --incremental false -p tsconfig.build.json`): PASS.
- `git diff --check`: PASS on the reviewed changes before publication.

### Acceptance boundary and remaining work
- These are bounded Python/Backend unit or static checks; they do not prove deployed moderation allow/block behavior, full message send/edit E2E, Mobile end-to-end consumption, or release workflow success. No successful CI/APK workflow run is recorded by this evidence.
- AI-005 remains SOURCE GAP; an integrated self-analysis consumer and its provenance/ownership/consent contract are not established.
- AI-006 remains PARTIAL; prior service tests and published Mobile contracts do not replace deployed JWT ownership, cross-user denial, provider-down runtime, persistence, and full Mobile E2E acceptance.
- AI-023 remains OPEN; a complete self-profile analysis flow with evidence, uncertainty, consent, insufficient-data behavior, and verified optional rewrite is not established.
- AI-028 remains PARTIAL at most: the normal chat rewrite path exists, but the second Moderation correction consumer and its independent consumer-level acceptance are not proven by the tests listed above.
- Package 6 remains **IN PROGRESS**. No Release-1, full acceptance, or package closure is implied. Do not rerun prior PASS checks without a relevant source/environment change.

## Package 7 — Safety, Moderation and Verification: implementation/CI closeout — 2026-12-28

<!-- PACKAGE-7-AI008-CI-CLOSEOUT-2026-12-28 -->

**Implementation delivery:** COMPLETE for the current scoped implementation batch. AI-008 security changes were merged to Backend `main` via PR #50; merge commit `02da2fa501d05dfd09bd37f44bb3b3601071b5c0`.

**Verified evidence on PR head `0d5fd3161cece13608ed9ee523d98dfb1e660c58`:**
- Backend AI-008 Jest: 2 suites / 8 tests PASS.
- Python AI Image Safety Contract: 8/8 PASS.
- Python AI Verification Contract: 5/5 PASS.
- Python compile: PASS.
- Backend TypeScript check: PASS.
- Production Compose configuration validation: PASS.
- `git diff --check`: PASS.
- GitHub Actions: Compose configuration validation, Python Image and Verification Contracts, Backend Safety and Package 7 Contracts, and Backend runtime image — all completed successfully.

**Policy:** AI-008 uses mandatory internal service authentication via `AI_IMAGE_INTERNAL_API_KEY`; no end-user image-analysis consent field or per-upload consent gate was added, per the explicit product decision. The real key is not stored in Git; only placeholders are present in environment examples.

**Acceptance boundary:** Package 7 implementation/CI delivery is complete for this batch, but this is not a declaration of full end-to-end Package 7 acceptance. AI-008 remains OPEN for the complete upload→queue→Python→persistence→authorized-display proof and actual worker-level NSFW/EXIF integration evidence. AI-009 remains PARTIAL and AI-010 remains PARTIAL under their existing acceptance records. No release/full-acceptance approval is implied.


## Package 7 — final acceptance closeout — 2026-12-28

<!-- PACKAGE-7-FINAL-ACCEPTANCE-2026-12-28 -->

**Final disposition: Package 7 — COMPLETE / PASS.** This supersedes the earlier 2026-12-28 implementation-only / OPEN / PARTIAL disposition for AI-008, AI-009 and AI-010. The earlier bounded source-audit entries are retained as historical records; they are not the current status.

### AI-008 — Image analysis — PASS
- Backend security implementation is integrated on `main` through PR #50, merge commit `02da2fa501d05dfd09bd37f44bb3b3601071b5c0`; mandatory internal service authentication remains in place. No end-user image-analysis consent field or per-upload consent gate was added, consistent with the product decision.
- Executed automated evidence: Backend image processor/service 2 Jest suites / 8 tests PASS; Python image-safety contract 8/8 PASS; image-access/privacy regression 4 suites / 41 tests PASS.
- **Previously completed product evidence, confirmed by the product owner and not rerun in this update:** complete upload → queue → Python → persistence → authorized-display flow, including actual worker-level NSFW and EXIF processing evidence.

### AI-009 — Face verification — PASS
- Executed automated evidence: 3 NestJS suites / 12 tests PASS; Python verification contract 5/5 PASS (4 test files, 17 tests total across these two evidence batches).
- The product owner confirms the AI-009 acceptance criteria are complete. The historical source-audit limitations are superseded by this acceptance record.

### AI-010 — Moderation — PASS
- Executed automated evidence: Backend moderation service 1 Jest suite / 22 tests PASS; Python fail-closed moderation contract 11/11 PASS.
- The Python suite was run in a disposable container using the existing local wheelhouse (`httpx==0.28.1`); no host Python environment or repository dependency files were changed.
- The product owner confirms the AI-010 acceptance criteria are complete. The historical source-audit limitations are superseded by this acceptance record.

### Package decision and evidence boundary
- AI-008: PASS; AI-009: PASS; AI-010: PASS.
- **Package 7: COMPLETE / PASS.** This closes Package 7 only; it does not declare Release-1 or Full Acceptance for the entire product.
- Test counts above are reported by their executed batches and are not represented as a deduplicated unique-test total. Previously completed E2E/worker evidence is explicitly identified as product-owner-confirmed historical evidence, not as a test rerun in this update.
- No additional acceptance criteria were introduced. Existing historical audit records remain intact for traceability.


## Package 8 implementation checkpoint — 2026-12-28

- AI-007: NestJS queue contracts distinguish single feedback from train_conversion batches; feedback is idempotently stored with output/model provenance and sent into a file-backed Python feedback event stream and batch learner. Explicit ratings train a feedback-label model as well as being available to the conversion learner.
- AI-032: AI Feedback and Campaign Uplift models create immutable versioned candidates, expose registry/evaluation metadata, require explicit Superadmin promotion, and support rollback. Feedback-score drift is surfaced through AI Ops. ml_service reports only configured model/embedding version metadata.
- AI-033: the mobile advice widget submits ratings only for personalized model-generated advice and includes outputId and modelVersion; Backend derives user identity from JWT.
- Product decision: no consent is required to submit or use these feedback records for training. No consent gate or consent field was added.
- Current state remains PARTIAL pending the manual database migration and live deployed Mobile → NestJS → queue → Python → persisted model verification; do not mark Package 8 complete from CI alone.


## Package 8 — bounded operational closure (2026-12-28)

The Package 8 implementation/delivery milestone is closed for the bounded scope demonstrated in the live environment. AI-033 is PASS limited to the feedback widget and traceable ingestion flow. AI-007 and AI-032 remain PARTIAL because the live candidate has only 10 provenance-complete samples and both evaluation statuses are insufficient; promotion is correctly blocked. The next data-dependent action is to accumulate at least 50 provenance-complete records and rerun evaluation. Do not promote the current candidate. Uplift and ml_service lifecycle claims remain outside the verified PASS boundary.

## Package 8 — final disposition (2026-12-28)

**Status: PARTIAL.** The live dataset has 10 provenance-complete feedback records, below the required 50-record evaluation threshold. Therefore the candidate evaluation remains insufficient and model promotion is blocked. Keep Package 8 recorded as PARTIAL for this sample-count reason; do not claim model-quality PASS or promote the candidate. Proceed to Package 9 with this limitation documented.


## Package 9–15 implementation progress — 2026-12-29

Bounded implementation work has been added on the feature branches for Backend, Admin, and Mobile. The focus is minimum acceptance behavior, data provenance, explicit failure states, and real consumers; no new model training or synthetic data source was introduced.

- Package 9: Forecast provenance/error handling, persisted AEO history/Admin view, no automatic generic AEO calls, and truthful recommender/backlink availability. AI-012 and AI-015 remain open for source/integration reasons.
- Package 10: Safe AI replies are stored as visible AI ticket messages with an AI_REPLIED event; cases requiring human review are escalated to an operator. Confidence/sentiment method metadata and existing aggregate ticket analytics are retained.
- Package 11: Unknown attribution source is preserved; unsupported CAC/payback remain null; fulfilled-purchase cohort logic is covered by a focused regression test; Admin product experiments now loads real user features and surfaces dependency failure. Refund/chargeback reconciliation remains blocked by the current Payment contract; LTV training provenance/persistence and the separate hardcoded Growth Monetization demo remain open.
- Package 12: Health endpoint URL corrections from earlier changes remain; full AI Ops configuration and lifecycle controls remain open.
- Package 13: Privacy-suppressed aggregate audience metrics and Admin display added; detailed profile-step funnel and sequential behavior funnel are not available from current events.
- Package 14: AI-022 public reason contract, AI-023 consent-gated self-profile analysis, AI-027 optional non-sensitive guidance, with existing AI-024/025/026/028 consumers retained.
- Package 15: Final acceptance gate remains OPEN pending laptop tests, live integration evidence, and closure of source/configuration blockers.


## SEO/revenue source-integrity corrections — 2026-12-29

Removed the remaining synthetic SEO provider fallbacks and legacy dashboard placeholders. Unconfigured external data sources now return unavailable/null; campaign financial metrics remain unavailable without currency metadata; competitor data requires provenance; user SEO signals require a verified source. Revenue attribution no longer assumes organic for unknown source, and forecasts without history return null growth. These changes do not close the source gaps for AI-012, AI-015, or monetization refund/chargeback reconciliation.

## Package 9 execution checklist — 2026-12-29

The current bounded implementation and remaining acceptance gates for AI-011, AI-012, AI-013, and AI-015 are tracked in `docs/qa/PACKAGE_9_EXECUTION_PLAN_2026-12-29.md`. This checklist preserves the existing source-gap and partial dispositions; it does not create a Package 9 PASS.
