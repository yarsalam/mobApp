# Yarsalam Release QA — Coverage Matrix
Date: 2026-12-01
Release QA Run: Coordinated v1 Acceptance
Source of truth for execution results: RELEASE_QA_ACCEPTANCE_LEDGER_2026-12-01.md

## 1. Status Definitions

| Status | Meaning |
|---|---|
| PASS | Test executed and assertions passed |
| FAIL | Test executed and one or more assertions failed |
| PARTIAL | Some acceptance layers passed; required evidence remains |
| NOT RUN | No qualifying test execution recorded |
| BLOCKED | Cannot safely execute until a prerequisite is resolved |
| SOURCE GAP | Product call site, contract, or ownership is not yet verified |

A passing unit test does not prove HTTP, database, mobile, or production integration.

## 2. Execution Summary

| Batch | Scope | Suites | Tests | Result |
|---|---|---:|---:|---|
| 1 | Database configuration safety | 1 | 3/3 | PASS |
| 2 | Core service unit tests | 14 | 75/75 | PASS |
| Historical Auth | Prior Auth acceptance ledger | Multiple | See Auth ledger | Mixed |
| Historical Profile | Prior Profile acceptance manifest | Multiple | See Profile manifest | Mixed |

Batch 1 + Batch 2: 15 suites, 78 tests passed.
This count excludes historical Auth/Profile results and does not represent full product coverage.

## 3. QA-01 — User Identity & Interaction

| ID | Feature / Flow | Verification target | Existing evidence | Status |
|---|---|---|---|---|
| ID-001 | Registration | Register and validation | Auth ledger; 2026-12-08 regression: 3 suites, 27/27 PASS (registration Unit/Mock, auth controller, profile-completion HTTP acceptance) | PARTIAL — live HTTP/DB concurrency remains unverified |
| ID-002 | Login | Valid and invalid credentials | AUTH-004, AUTH-017–019; HTTP evidence | PASS |
| ID-003 | Logout | Token revocation | AUTH-023 HTTP E2E | PASS |
| ID-004 | Device verification | Device binding and verification | AUTH-011-A/B | PASS |
| ID-005 | OTP validation | Wrong OTP and replay rejection | AUTH-007/008 | PASS |
| ID-006 | WhatsApp OTP | Real provider delivery and verification | AUTH-006; selected-channel regression covered in 2026-12-08 run (27/27 combined) | PARTIAL — real provider delivery/verification not established |
| ID-007 | Telegram OTP | Five-digit validation | AUTH-009 | PASS |
| ID-008 | Profile completion | Registration-purpose token to final JWT | AUTH-012; `complete-profile.http.qa-01.acceptance.spec.ts` included in 2026-12-08 regression (14/14 HTTP tests in that suite) | PASS |
| ID-009 | Profile DTO | DTO contract boundaries | PROFILE-CONTRACT-002 | PASS |
| ID-010 | Profile HTTP validation | ValidationPipe boundary | PROFILE-CONTRACT-003 | PASS |
| ID-011 | Profile field boundaries | nickname, aboutme, partner_about, arrays, Jalali date | PROFILE-F-027 (30/30 DTO PASS); complete-profile HTTP (14/14 PASS); Jalali date validation regression (3 suites, 57/57 PASS, 2026-12-08); TypeScript build PASS | PARTIAL — mobile/runtime and real-data integration not verified |
| ID-012 | Profile CRUD | Read/update persistence | `user-crud.qa-01.acceptance.spec.ts`: 5/5 Unit/Mock PASS; `user-crud.mysql.integration.spec.ts`: 1/1 isolated MySQL integration PASS (limited EntitySchema; create/read/update/read-after-update; sensitive fields excluded) | PARTIAL — Unit/Mock + limited MySQL Integration |
| ID-013 | Profile privacy | Visibility and access matrix | Historical privacy evidence; `user-similarity.image-privacy.qa-01.spec.ts`: 4/4 Unit/Mock PASS; recent-similar output allowlist and no internal-field leakage verified | PARTIAL — Unit/Mock + historical evidence |
| ID-014 | Profile authorization | Owner/other-user access | `users.controller.spec.ts`: owner-only profile update; self-suspend/resign identity derived from JWT subject; cross-account and invalid-ID requests rejected; recent-similar authorization mapping 4/4 PASS; AdminApiGuard 9/9 PASS (separate admin-key boundary) | PASS — controller Unit/Mock + source evidence |
| ID-015 | Profile images | Upload, delete, main image, retrieval | PROFILE-PRIVACY-013..023: 23/23 unit tests PASS; `user-similarity.image-privacy.qa-01.spec.ts`: 4/4 Unit/Mock PASS; recent-similar excludes unauthorized main images and returns null when no image is visible; HTTP/runtime flows remain incomplete | PARTIAL — Unit/Mock + historical evidence |
| ID-016 | Relation status | Relation endpoint and authorization | QA-02 `relation-status.qa-02.acceptance.spec.ts`: 8/8 unit tests PASS (shared evidence; no rerun) | PASS — Unit/Mock |
| ID-017 | Profile visitors | Create, list, mark read | `profile-visitors.qa-01.acceptance.spec.ts`: 5/5 unit tests PASS; fail-closed correction verified | PASS — Unit/Mock |
| ID-018 | Feed | Authenticated feed retrieval | D3 image visibility 5/5; runtime smoke; Batch 4 relation enforcement 2/2; Feed/Controller HTTP batch (shared suite 8/8) | PASS — Feed service orchestration + HTTP controller boundary + runtime smoke; DB/provider integration excluded |
| ID-019 | Suggestions | Retrieval and acceptance | D3 image visibility 4/4; Batch 4 relation enforcement 2/2; VectorSearch unit evidence; Feed/Suggestions Controller HTTP batch (shared suite 8/8) | PASS — Suggestions service orchestration + HTTP controller boundary; DB/provider integration excluded |
| ID-020 | Interactions | Like, superlike, view | `interaction.qa-01.acceptance.spec.ts`: 9/9 unit tests PASS; self-interaction rejection and cache invalidation verified | PASS — Unit/Mock |
| ID-021 | Message entry point | Mobile navigation to Chat with correct target | MessageItem component test 5/5 PASS; MessageList/UserProfileMobile/ChatScreen Source Review; Android Emulator Chat entry/render smoke PASS (2026-12-07) | PASS — Component/Unit + Source Review + Android Runtime Smoke (Chat entry/render only) |

Relevant routes to verify:
- /auth/*
- /users/*
- /user-image/*
- /profile-visitors
- /relation-status/*
- /suggestions
- /feed
- /messages

## 4. QA-02 — Communications & Safety

| ID | Feature / Flow | Verification target | Existing evidence | Status |
|---|---|---|---|---|
| COM-001 | Send message | Authenticated send and persistence | 9 unit tests PASS; moderation state regression included; HTTP/DB unverified | PARTIAL |
| COM-002 | Inbox | Owner-scoped listing | 2 unit tests PASS; HTTP/DB ownership acceptance unverified | PARTIAL |
| COM-003 | Sent messages | Owner-scoped listing | 2 unit tests PASS; HTTP/DB ownership acceptance unverified | PARTIAL |
| COM-004 | Conversation access | Participant authorization | Conversation query assertions PASS at unit layer; HTTP authorization unverified | PARTIAL |
| COM-005 | Read status | Read mutation and persistence | 2 unit tests PASS; persisted read-state/API unverified | PARTIAL |
| COM-006 | Unread count | Correct per-user count | 1 unit test PASS; API/database count unverified | PARTIAL |
| COM-007 | Edit/delete message | Ownership and state rules | 3 unit tests PASS; HTTP/database behavior unverified | PARTIAL |
| COM-008 | Message report | Report creation and authorization | 2 unit tests PASS; report persistence/HTTP authorization unverified | PARTIAL |
| COM-009 | Notification persistence | Persist before Socket.IO delivery | notification.service.spec.ts: unit | PASS |
| COM-010 | Notification ownership | Recipient-scoped inbox/read/count | notification.service.spec.ts: unit | PASS |
| COM-011 | Offline notification | Persistence without external delivery | orchestrator.notification.spec.ts: unit | PASS |
| COM-012 | Online Socket.IO delivery | Recipient room only | orchestrator.notification.spec.ts: unit | PASS |
| COM-013 | Block/unblock | Access restrictions and state | Batch 2: 6 block/unblock tests PASS; Batch 3: 8 relation-status tests PASS; HTTP/DB still unverified | PARTIAL |
| COM-014 | Block bypass | Blocked users cannot bypass restrictions | Existing message send-path blocked-relation test plus Batch 3 bidirectional block-state tests PASS; bypass via HTTP/alternate paths unverified | PARTIAL |
| COM-015 | User reporting | Report lifecycle | Batch 2 validation/create/update/quota/trust unit assertions PASS; 2026-12-13 isolated MySQL integration 6/6 PASS: confirm/reject receipt + Event/Outbox atomicity, concurrent idempotent replay, payload conflict, rollback on Event failure, three-distinct-reporter 3-day system block; TypeScript PASS; fixtures cleaned. HTTP/deployed Admin integration and production migration remain unverified | PARTIAL |
| COM-016 | Admin report actions | Confirm/reject/block/unblock | Original Batch 4 security findings remediated: AdminApiGuard missing-key fail-closed regression verified separately (9/9 PASS); AdminActorGuard now requires signed actor identity for block action; QA-02 HTTP regression 6/6 PASS (wrong key, configured key, confirm, unsigned block rejected without writes, signed actor used instead of body adminId, missing API key rejected); Admin panel reports service contract 4/4 PASS. | PARTIAL — security regressions verified in isolated tests; real DB persistence and deployed Admin/backend integration deferred |
| COM-017 | Moderation risk | Evidence-based risk summary | moderation.service.spec.ts: unit | PASS |
| COM-018 | Moderation confidence | Reject missing/invalid confidence | moderation.service.spec.ts: unit | PASS |
| COM-019 | Suspension boundaries | Moderation unblock does not lift separate suspension | moderation.service.spec.ts: unit | PASS |
| COM-020 | Moderation HTTP/admin integration | Actual admin-to-backend workflow | Batch 4 Nest HTTP test with mocked repositories: list and block routes exercised; confirm route receives string path ID; no deployed backend/Admin integration or real DB. | PARTIAL |


---

### QA-02 — Batch 1B: COM-001 / COM-004 moderation-state regression

**Result: PASS at unit layer — 10/10. Overall coverage remains PARTIAL.**

| Coverage | Evidence | Result / limitation |
|---|---|---|
| COM-001 send message | `message.qa-02.gaps.acceptance.spec.ts` | 9/9 unit tests PASS; low → approved; confirmed medium → flagged |
| COM-004 conversation query | `message.qa-02.gaps.acceptance.spec.ts` | 1/1 unit test PASS; HTTP authorization not verified |

**Implementation:** `sendMessage` explicitly assigns `moderationStatus` using the low-versus-non-low rule also used by `editMessage`.

**Limitations:** No real database, HTTP/API, deployed backend, or live Socket.IO acceptance. QA-02 remains OPEN.
## 5. QA-03 — Payments & Product

| ID | Feature / Flow | Verification target | Existing evidence | Status |
|---|---|---|---|---|
| PAY-001 | Product bundle CRUD | Create/update/soft-disable and validation | product.service.spec.ts: unit | PASS |
| PAY-002 | Wallet credit | Atomic credit and durable idempotency | wallet.service.spec.ts: unit | PASS |
| PAY-003 | Wallet debit | Atomic debit and insufficient balance | wallet.service.spec.ts: unit | PASS |
| PAY-004 | Duplicate receipt | Concurrent duplicate credit/debit handling | wallet.service.spec.ts: unit | PASS |
| PAY-005 | Purchase attribution | Persist normalized purchase snapshots | payments.service.spec.ts: unit | PASS |
| PAY-006 | Promotion attribution | Purchase event attribution | payments.service.spec.ts: unit | PASS |
| PAY-007 | Promotion eligibility | Only eligible candidates may be selected | promotion-engine.service.spec.ts: unit | PASS |
| PAY-008 | Promotion fail-closed | No fallback on exposure/Redis failure | promotion-engine.service.spec.ts: unit | PASS |
| PAY-009 | Exposure limits | Daily cap, cooldown and impression persistence | promotion-exposure.service.spec.ts: unit | PASS |
| PAY-010 | Feed promotion interaction | Click/dismiss attribution and deduplication | feed-promotion.service.spec.ts: unit | PASS |
| PAY-011 | Promotion HTTP/database flow | Actual persistence and API behavior | Controller HTTP slice: 3/3 PASS; guard/service mocked; persistence not verified | PARTIAL |
| PAY-012 | Payment initiation | Card and crypto initiation, input validation, destination configuration, pending payment and event | `payment-initiation.qa-03.spec.ts`: 6/6 PASS; provider-level mocks, no DB/HTTP verification | PARTIAL |
| PAY-013 | Payment callback / crypto verification | Signature, verification and replay protection | Crypto watcher synthetic verification/replay tests: 5/5 PASS; signed callback endpoint not identified; live TronGrid not tested | PARTIAL |
| PAY-014 | Payment failure recovery | Failure, retry and reconciliation | ManualVerifierService: 4/4 unit tests PASS; repository/wallet mocked | PARTIAL |
| PAY-015 | Credit consumption | Validation, concurrency and event consistency | credits.qa-03.spec.ts: 3/9 PASS, 6 FAIL | FAIL |
| PAY-016 | Boost/VIP entitlement | Grant, idempotency, validation, expiry and payment entitlement mapping | boost-vip.qa-03.spec.ts: 19/19 PASS (mocked service-level) | PASS |
| PAY-017 | Admin revenue | HTTP authorization, report routing, query validation and revenue-report evidence | `revenue-analytics.service.spec.ts` unit evidence; `revenue.qa-03.integration.spec.ts`: 6/6 PASS (HTTP/controller; services mocked) | PARTIAL |
| PAY-018 | Unauthorized grant | HTTP authorization for bundle, manual payment and free Boost admin routes; administrator audit | `payments-admin-authorization.qa-03.integration.spec.ts`: 13/13 PASS (HTTP; downstream services mocked); AdminApiGuard missing-key remediation separately verified in QA-02 (9/9); COM-016 signed AdminActorGuard HTTP regression 6/6 PASS; payment-specific admin identity/audit incomplete | PARTIAL |
| PAY-019 | MySQL wallet integration | Real transaction and schema behavior | Deliberately excluded | BLOCKED |
| PAY-020 | MySQL promotion integration | Real persistence and schema behavior | Deliberately excluded | BLOCKED |

Financial integration tests must use an isolated synthetic environment. No real payment or financial mutation is authorized by this matrix.

## 6. QA-04 — AI & Intelligent Services

| ID | Capability | Backend/Python target | Evidence required | Status |
|---|---|---|---|---|
| AI-001 | Recommendation | /recommend | Product call site, auth, output quality, persistence | OPEN — URL/path/payload contract mismatch; controller guard and input validation not evidenced |
| AI-002 | Embedding | NestJS `POST /ai/embed` → ML `POST /api/embed` → Embedded AI `POST /embed`; Matching `VectorSearchService.findSemanticUsers`; Feature Store refresh | Input/output contract, authentication, 384 dimensions, model/version provenance, timeout, error handling, DTO HTTP validation, Trace ID, semantic consumer query filter, refresh-route authorization, and legacy-vector compatibility boundary | PASS — bounded implementation/QA scope. Live NestJS request with synthetic JWT returned HTTP 201; 384 finite values, model `/app/models/minilm-model`, version `minilm-local-v1`; ML→Embedded AI HTTP 200; unauthenticated Backend HTTP 401; Trace ID `ai002-live-synthetic-002` returned unchanged. Backend focused Jest: 9 suites/45 tests PASS plus refresh-safety test 1 suite/1 test PASS; DTO HTTP negatives 11/11; TypeScript check previously PASS; Python ML client 10/10, Embedded AI auth 8/8, moderation auth 7/7, assistant 1/1, backlink 1/1 PASS. Semantic retrieval requires exact model/version/dimension metadata. Legacy points without metadata are excluded and may be replaced on a successful eligible-user refresh; no guaranteed full backfill. Production rollout and end-to-end ranking quality are outside this bounded acceptance |
| AI-003 | Similarity | /similarity-by-id | Identity, authorization, result quality | SOURCE GAP — no exposed NestJS route or matching Python endpoint |
| AI-004 | Personality | Personality AI client and personality controller | JWT guards, account eligibility, independent source consent, revoke propagation, cache/vector invalidation, account lifecycle | OPEN overall — Package 5 PASS (bounded product acceptance): user-confirmed live Mobile behavior shows combined eligible sources, independent revocation, and suggestions using only the source whose consent remains active. Technical limitations remain: physical Redis/Qdrant cleanup not independently proven; Refresh/Revocation Race/TOCTOU not stress-tested; independent Tier-C validation for BFI-29 is not claimed; broader account lifecycle acceptance remains separate |
| AI-005 | Assistant analysis | /api/assistant/analyze | SOURCE GAP — AssistantClientService is unregistered and has no product call-site; Python analyze endpoint exists but real product flow is unproven. Handler auth/ownership controls are not evidenced. | SOURCE GAP |
| AI-006 | Assistant advice | /api/assistant/advice/:userId | PARTIAL — real NestJS GET /ai-assistant/advice uses JwtAuthGuard and JWT-derived userId; AiAssistantService builds advice from problem, phase and guidance services. Python /api/assistant/advice endpoint is not connected through the unreferenced AssistantClientService; output quality is not runtime-validated. | PARTIAL |
| AI-007 | AI feedback | /feedback/train_incremental + /feedback/train_batch | PARTIAL — live Mobile→Backend→Python path verified. Live batch submitted 16 DB records: IDs 10–19 (10 provenance-complete) were `included_in_candidate`; IDs 4–9 (6 incomplete) were `excluded_missing_provenance`. Candidate evaluation returned `insufficient_evaluation_samples` and `insufficient_labeled_samples`; promotion blocked. Active model unchanged. Need ≥50 provenance-complete samples for evaluation. Consent is not required per 2026-12-28 product decision. | PARTIAL |
| AI-008 | Image analysis | /image/analyze | PASS — complete upload→queue→Python→persistence→authorized-display flow and actual worker-level NSFW/EXIF processing confirmed by product owner; Backend/Python security and image-access/privacy regression suites PASS. | PASS |
| AI-009 | Face verification | /verify | PASS — acceptance criteria confirmed complete by product owner; 12 NestJS tests and 5 Python verification contract tests PASS. | PASS |
| AI-010 | Moderation AI | Moderation provider call site | PASS — acceptance criteria confirmed complete by product owner; 22 Backend Jest tests and 11 Python fail-closed contract tests PASS. | PASS |
| AI-011 | SEO forecast | /api/forecast | PARTIAL — authenticated NestJS SEO dashboard calls GET /api/forecast, but the Python service exposes POST /predict/traffic with a different request contract. The dashboard silently falls back to fabricated 10% growth and fixed seasonal periods; admin-flow integration and valid AI output remain unproven. | PARTIAL |
| AI-012 | SEO recommender | AI_SEO_RECOMMENDER_URL | Admin flow and persistence | PARTIAL — authenticated admin recommendation call sites and matching Python /recommend and /train contracts confirmed; health endpoint integrated and model persistence implemented. No product call site for train() was found, real training-data provenance is unproven, untrained-model behavior is not runtime-verified, NestJS failure returns null, and persistence across container restart is unverified. |
| AI-013 | AEO tracker | /check-mentions | Admin flow and evidence | PARTIAL — guarded admin call site, matching NestJS/Python endpoint and Docker service confirmed; runtime contract, environment URL alignment, input limits and durable history remain unverified. |
| AI-014 | Campaign uplift | AI_UPLIFT_URL | Input/output and decision validation | SOURCE GAP |
| AI-015 | Backlink quality | AI_BACKLINK_QUALITY_URL | Source data and scoring evidence | SOURCE GAP — Python scoring endpoints and NestJS scoring methods exist, but no product call site invokes TrustFlow, topic similarity, or combined backlink scoring; admin routes expose health only. |
| AI-016 | Support sentiment | /analyze_sentiment | User/admin call site and privacy | PARTIAL — real authenticated support-ticket flow invokes Python /api/analyze and persists sentimentAnalysis; active ai_support has no /analyze_sentiment endpoint; BrandSentimentService calls that missing path and fabricates neutral/0.5 on failure; analyzeBrandMentions is a stub; Python endpoint access control, cache durability and runtime contract remain unverified. Source audit only; no runtime test executed. |
| AI-017 | Monetization | /api/predict-promotion | Candidate restrictions and fail-closed behavior | PARTIAL — real Feed product flow invokes PromotionEngineService; feature and exposure failures stop the decision; eligible candidates are validated and ML failure uses a bounded rule-based fallback. However, Python ModelLoader may use an untrained LogisticRegression and heuristic scores, A/B admin flow sends empty features, admin endpoints swallow provider errors, and training-data provenance, prediction quality and live provider contract remain unverified. Existing Jest coverage uses mocks; no runtime provider test executed. |
| AI-018 | Revenue attribution | AI_REVENUE_URL | Source events and reconciliation | PARTIAL — paid-payment records are used and currencies remain separated; real SEO/admin call sites exist. Feature Store records provenance and leaves unavailable features missing, but several of the 12 ML inputs are unavailable. No product training call site was found; refunds/chargebacks are not fully reconciled; CAC/payback remain null; source weights are read but unused in LTV calculation; the AI model has no configured persistent volume in the inspected Compose service. Admin LTV prediction is guarded. Source audit only; no runtime test executed. |
| AI-019 | AI Ops / ML | AI Ops and ML services | Actual operator workflow and authorization | PARTIAL — protected admin overview provides read-only system/ML monitoring; no complete model lifecycle operator workflow (training, deployment, rollback or drift control) was established. Python metrics/issues/test-alert endpoints have no independent authentication in inspected routes. Monetization retrain endpoints are admin-guarded but are not a complete AI Ops workflow. Source audit only; no runtime test executed. |
| AI-020 | Qdrant retrieval | VectorSearchService | Query and point retrieval unit contract | PASS |
| AI-021 | Revenue feature provenance | FeatureStoreRevenueService | No synthetic defaults or fabricated records | PASS |
| AI-022 | Explainable Matching | فهمیدن دلیل پیشنهاد توسط کاربر؛ اولویت: P0 | SuggestionsList فعلی دلیل را نشان نمی‌دهد؛ API و UI حداکثر ۳ دلیل مستند به داده مجاز؛ بدون سیگنال تجاری/حساس | OPEN |
| AI-023 | Self Profile Analyzer | شناخت خود و بهبود معرفی؛ اولویت: P0 | تحلیل متن فارسی، ۲–۳ نکته با شاهد، rewrite اختیاری بدون جعل، consent و insufficient-data | OPEN |
| AI-024 | Other Profile Understanding | شناخت مجاز دیگران؛ اولویت: P1 | خلاصه فقط از فیلدهای عمومی/قابل نمایش؛ منبع گزاره؛ بدون پیام خصوصی یا استنباط حساس | OPEN |
| AI-025 | Conversation Copilot پیشرفته | ادامه هدفمند گفتگو؛ اولویت: P1 | Icebreaker/Suggest Reply موجود؛ summary، open question و next topic کامل نیست؛ ارسال خودکار ممنوع | PARTIAL |
| AI-026 | Compatibility Explainer | مقایسه شباهت‌ها/تفاوت‌ها و موضوعات قابل گفتگو میان دو پروفایل؛ اولویت: P1 | مستقل از AI-022؛ فقط داده مجاز/قابل نمایش، شواهد هر گزاره و عدم استنباط حساس | OPEN |
| AI-027 | Profile Completeness Intelligence | تشخیص بخش‌های ناقص پروفایل و پیشنهاد تکمیل اختیاری؛ اولویت: P1 | مصرف‌کننده Mobile، معیار completeness، عدم فشار به افشای داده حساس و حالت داده ناکافی | OPEN |
| AI-028 | Message Rewrite / Polite Rewrite | بازنویسی اختیاری پیام با حفظ معنا؛ composer و moderation correction؛ اولویت: P2 | مصرف‌کننده چت موجود؛ consumer دوم در Moderation و دو تست مستقل هنوز اثبات نشده؛ عدم ساخت واقعیت و عدم دور زدن high/critical | PARTIAL |
| AI-029 | AI Ticket Reply | پیش‌نویس پاسخ برای اپراتور پشتیبانی؛ اولویت: P1 | تأیید انسانی، audit، عدم ارسال خودکار و رفتار خطا | OPEN |
| AI-030 | Ticket Confidence & Provenance | confidence قابل تفسیر و منشأ تحلیل تیکت؛ اولویت: P1 | calibration/provenance/version/insufficient data؛ confidence کاذب نمایش داده نشود | OPEN |
| AI-031 | Ticket Analytics | تحلیل تجمیعی تیکت برای Admin؛ اولویت: P1 | تعریف شاخص، بازه زمانی، تطبیق با Ticket records و حداقل‌سازی داده شخصی | OPEN |
| AI-032 | Model Lifecycle / Drift / Rollback | مدیریت نسخه، پایش drift و بازگشت مدل؛ اولویت: P2 | Feedback Registry/versioning/drift در محیط زنده تأیید شد؛ backup و named volume حفظ شدند؛ Admin rollback rehearsal ثبت شد. Candidate جدید به‌علت ناکافی‌بودن ارزیابی promotion-blocked ماند. Uplift/ml_service lifecycle و ارزیابی کافی هنوز اثبات نشده‌اند. | PARTIAL |
| AI-033 | Mobile Feedback Widget | ثبت بازخورد کاربر نسبت به خروجی AI؛ اولویت: P1 | PASS محدود — Widget به خروجی شخصی‌سازی‌شده و outputId/modelVersion متصل است؛ ارسال زنده موبایل، ذخیره provenance در Backend و نمایش Inbox در Admin تأیید شد؛ هویت از JWT گرفته می‌شود؛ consent gate لازم نیست. این PASS کیفیت مدل را اثبات نمی‌کند. | PASS محدود |
| AI-034 | Pricing / Conversion Experiments | آزمایش کنترل‌شده قیمت/تبدیل؛ اولویت: P2 | control/treatment، واحد پول، actual conversion و عدم mutation مالی واقعی | OPEN |
| AI-035 | Recommendation Diversity | کاهش تکرار و افزایش تنوع پیشنهاد بدون افت قیود سخت؛ اولویت: P1 | MMR ordering در ID-019 شاهد محدود دارد؛ معیار تنوع، تکرار و consumer acceptance مستقل لازم است | PARTIAL |
| AI-036 | Secure AI Service Configuration | پیکربندی امن و قابل ممیزی سرویس‌های AI در Admin؛ اولویت: P1 | AI Pack Control Center در سورس وجود دارد، اما تست پذیرش مستقل برای role/permission، secret isolation، validation، audit و rollback ثبت نشده | OPEN |


**وضعیت افزوده AI-022..AI-036:** 0 PASS جدید؛ 13 OPEN و 2 PARTIAL (AI-025 و AI-035).
**وضعیت AI-026..AI-036:** 0 PASS جدید؛ 10 OPEN و 1 PARTIAL (AI-035).
**Audience Intelligence:** AUD-001..AUD-005 همگی OPEN و خارج از شمارش AI-001..AI-036 هستند.
AI-022 (Why Recommended) مستقل از AI-026 (Compatibility Explainer) است. Profile Rewriter زیرقابلیت AI-023، Training Pipeline زیرقابلیت AI-007 و Message Rewrite با دو consumer test زیر AI-028 ثبت می‌شوند.
جزئیات کامل مصرف‌کننده‌ها و شکاف‌ها در AI_INVENTORY_MATRIX.md است؛ این Inventory به‌تنهایی شواهد PASS ایجاد نمی‌کند.

Health endpoint availability alone does not establish product-level AI acceptance. The 17-service health registry is infrastructure evidence, not proof of the 17 product capabilities.



### 6.1 Audience Intelligence — AUD-001..AUD-005

| ID | جریان | مصرف‌کننده | حداقل معیار پذیرش | وضعیت |
|---|---|---|---|---|
| AUD-001 | Profile Completion Intelligence | Admin | نرخ تکمیل مرحله‌ای با denominator روشن و بدون نمایش فردی | OPEN |
| AUD-002 | Funnel & Drop-off Intelligence | Admin | قیف رفتاری جدا از Revenue funnel، cohort حداقلی و بازه زمانی | OPEN |
| AUD-003 | Interaction Outcome Intelligence | Admin | فقط metadata/رویداد مجاز، بدون تحلیل پنهانی محتوای پیام خصوصی | OPEN |
| AUD-004 | Feature Adoption & Engagement | Admin | event definition، deduplication و retention قابل بازتولید | OPEN |
| AUD-005 | Purchase Audience Intelligence | Admin | خرید موفق واقعی، جنسیت unknown در نبود داده معتبر، ارز جدا و prediction مستقل | OPEN |

**قانون مشترک AUD:** خروجی‌ها باید تجمیعی و ناشناس باشند، حداقل اندازه گروه داشته باشند، از بازشناسایی جلوگیری کنند و متکی به تحلیل پنهانی محتوای پیام خصوصی نباشند.

**وضعیت:** هر پنج شناسه OPEN هستند؛ این ثبت، شواهد تست یا PASS جدید ایجاد نمی‌کند.

## 7. QA-05 — Admin, Infrastructure & Release

| ID | Feature / Flow | Verification target | Existing evidence | Status |
|---|---|---|---|---|
| ADM-001 | Admin authentication | Login, session, expiry | 20/20 Jest tests PASS across JWT security configuration, admin-user setup, credential login, JWT validation and auth service; inactive-account login rejection fixed; insecure JWT fallback removed from AdminUsersModule; full HTTP/Passport, browser token lifecycle, revocation and deployed flow remain unverified | PARTIAL |
| ADM-002 | Admin roles | Role-based access matrix | Roles/Permissions guard unit tests 9/9 PASS; ReferralsController permission-guard attachment and module provider registration verified by 6 metadata tests; complete role/access matrix and HTTP/Passport authorization remain unverified | PARTIAL |
| ADM-003 | Admin users | Search, view, permitted actions | Service + Controller Jest tests 8/8 PASS; update/deactivation responses restricted to approved fields; missing-user handling verified; search UI/API, input validation and HTTP/Passport behavior remain unverified | PARTIAL |
| ADM-004 | Safety reports | List and report actions | Admin-panel ReportsController + ReportsService Jest tests 11/11 PASS; authenticated actor forwarding and confirm/reject/block/unblock delegation verified at panel layer; backend admin-to-User identity mismatch, unsafe broad unblock semantics, durable audit for rejection and deployed HTTP/DB effects remain unresolved | PARTIAL |
| ADM-005 | Risk dashboard | Fail-closed upstream behavior | Collector 8/8 PASS; all six backend safety queries now propagate failures; incomplete/invalid safety payloads rejected with BadGatewayException; Backend and Admin Panel TypeScript PASS; deployed HTTP/upstream/dashboard behavior remains unverified | PARTIAL |
| ADM-006 | Revenue dashboard | Actual backend data and authorization | RevenueController Jest 10/10 PASS; JWT and dedicated RevenueAccessGuard attached; both view_executive_panel and view_analytics required (AND); missing/malformed permissions denied; proxy and upstream error propagation preserved; TypeScript and git diff --check PASS; HTTP/Passport, live backend authorization, real data and deployed behavior unverified | PARTIAL |
| ADM-007 | SEO/Growth dashboard | Actual provider data and permissions | SeoStudioController Jest 20/20 PASS; JWT and dedicated SeoStudioAccessGuard attached; guard accepts either complete permission pair (view_executive_panel + view_analytics, or view_growth_panel + edit_content) and denies incomplete/malformed permissions; guard registered in GrowthModule; Admin Panel TypeScript and git diff --check PASS; HTTP/Passport, provider runtime/data, and deployed behavior remain unverified | PARTIAL |
| ADM-008 | Debug/Health | Accurate service status | Admin Panel controller/service/security Jest 15/15 PASS; Backend API-key and availability Jest 5/5 PASS; Admin Panel web/server TypeScript and Backend build typecheck PASS; Backend SystemHealthController requires AdminApiGuard; Admin Panel requires JWT plus SystemHealthAccessGuard with both executive and analytics permissions; upstream failures propagate as BadGatewayException; issuesAvailable distinguishes issue-feed availability from metrics availability; UI no longer equates failed/missing data with healthy status; git diff --check PASS. Real HTTP/Passport, deployed secrets/authentication, live ai_ops and browser runtime remain unverified | PARTIAL |
| ADM-009 | Backend connectivity | API and database connection | Configuration/client contract 5/5 PASS; Executive SEO service now uses the shared authenticated UserApiClientService; SEO summary success/error contract and shared client Jest 7/7 PASS; Admin Panel server TypeScript PASS; non-production DB defaults localhost/root/admin123/admin_yarsalam remain flagged; live MySQL, deployed Backend reachability, actual API-key acceptance and end-to-end connectivity remain unverified | PARTIAL |
| ADM-010 | Redis/Qdrant connectivity | Runtime integration | Redis ping and Qdrant upsert/search/delete mocked tests 7/7 PASS; Qdrant cleanup HTTP failure now reports down and is covered by regression test; Backend TypeScript build check PASS; git diff --check PASS; live Redis/Qdrant connectivity and deployed environment remain unverified | PARTIAL |
| ADM-011 | APK provenance | Exact source commit and build identity | GitHub Actions run 44708317969 logs confirm actions/checkout received ref 06d96845ff993ae6f35a6d95adec12ff50550043; checkout completed at that exact commit; runner git log -1 and artifact SOURCE_COMMIT.txt match. APK SHA-256 checksums independently verified. Workflow event headSha 8469f4a01289dddf8a0a548726806d8537d6eec2 identifies the workflow-dispatch commit, not the checked-out build source. | PASS |
| ADM-012 | APK signature | Signed APK and certificate fingerprint | Both downloaded APKs pass apksigner verification; v2 signature; certificate SHA-256 82cc55806f509d38da40fa2247136a6f937490be6bad0a9256b78143f5b7a80b matches expected certificate | PASS |
| ADM-013 | APK installation | Install on target Android device | Signed ARM64 APK installed successfully on the user's physical Android phone after removing the previous 1.0.0 installation; clean install verified | PASS |
| ADM-014 | APK launch | Startup and crash-free launch | User confirmed the installed APK opens and operates without an observed startup error; displayed version reported as 1.0.00, exact embedded version metadata not independently verified | PASS |
| ADM-015 | Mobile backend connectivity | Real mobile-to-backend flow | Emulator login succeeds; physical-phone login not tested because Backend is not deployed/reachable in the current setup; cable is not required in principle but no live phone-to-Backend evidence exists | PARTIAL |
| ADM-016 | Mobile core flows | Signup, login, profile, messaging | Emulator: login, profile view/edit, photo upload/delete/primary selection and propagation, like/dislike/report, promotions and recommendations observed working; message sending blocked because moderation classifies messages as harmful | PARTIAL |
| ADM-017 | Release traceability | Backend/mobile/admin exact commit SHAs | Backend 42adc25e7cc01b910884babbf4e2e98d6d189099; Mobile 2574034d3f9d1af65609f962db4afc64a9c01507; Admin Panel ae15ea3d20c8a3e1585ee2c168fd0b4dbe7c042d; all three working trees contain uncommitted changes; APK workflow HEAD differs from embedded SOURCE_COMMIT | PARTIAL |

## 8. Confirmed Batch 1 PASS Mapping

Spec: `src/config/database.config.spec.ts`

| Test assertion | Result |
|---|---|
| Forbids TypeORM synchronize in production | PASS |
| Keeps production synchronization disabled when false | PASS |
| Allows explicit synchronization only outside production | PASS |

Batch result: 1 suite, 3/3 tests, exit code 0.

## 9. Confirmed Batch 2 PASS Mapping

| Spec | Tests | Result |
|---|---:|---|
| payments.service.spec.ts | Included in 75 total | PASS |
| promotion-engine.service.spec.ts | Included in 75 total | PASS |
| promotion-exposure.service.spec.ts | Included in 75 total | PASS |
| wallet.service.spec.ts | Included in 75 total | PASS |
| product.service.spec.ts | Included in 75 total | PASS |
| personality.service.spec.ts | Included in 75 total | PASS |
| notification.service.spec.ts | Included in 75 total | PASS |
| orchestrator.notification.spec.ts | Included in 75 total | PASS |
| moderation.service.spec.ts | Included in 75 total | PASS |
| feed-promotion.service.spec.ts | Included in 75 total | PASS |
| vector-search.service.spec.ts | Included in 75 total | PASS |
| revenue-analytics.service.spec.ts | Included in 75 total | PASS |
| user-device.service.spec.ts | Included in 75 total | PASS |
| feature-store-rvenue.service.spec.ts | Included in 75 total | PASS |

Batch result: 14 suites, 75/75 tests, exit code 0.

## 10. Historical Acceptance Records

Do not rerun historical PASS tests without source/environment change or an identified evidence gap.

- Auth: `docs/qa/AUTH_ACCEPTANCE_LOG_2026-11-30.md`
- Profile: `docs/qa/PROFILE_ACCEPTANCE_MANIFEST_2026-11-30.md`

Known historical outcomes:
- AUTH-007 wrong OTP: PASS
- AUTH-008 OTP replay: PASS
- AUTH-009 Telegram validation: PASS
- AUTH-011-A/B device verification: PASS
- AUTH-012 profile completion token flow: PASS
- AUTH-015 array maximum validation: PASS
- AUTH-016 controller completion: PASS
- AUTH-023 JWT revocation HTTP E2E: PASS
- AUTH-ME-PASSWORD: PASS
- AUTH-005-RACE-UNIT: PASS — 5/5 tests in `auth-registration.service.spec.ts` (2026-12-07); Unit/Mock only; concurrent HTTP/DB retest pending
- AUTH-006 real WhatsApp OTP: PARTIAL
- PROFILE-CONTRACT-002: PASS
- PROFILE-CONTRACT-003: PASS
- PROFILE-F-027 historical run (2026-12-01): FAIL, 13/30 passed and 17/30 failed; follow-up DTO boundary run (2026-12-07): 30/30 PASS. HTTP ValidationPipe verification: 14/14 PASS. Jalali date validation regression (2026-12-08): 3 suites, 57/57 PASS; calendar-date semantics now covered at DTO and synthetic HTTP boundaries. ID-011 remains PARTIAL pending mobile/runtime and real-data integration evidence.

## 11. Outstanding Safety Constraints

1. Do not execute MySQL integration specs until the active DB target and synchronization behavior are verified.
2. Do not run destructive migrations, synchronize schema, wipe data, or alter DB_SYNC as part of this matrix.
3. Do not run lint commands that auto-fix source files without explicit approval.
4. Preserve all existing local modifications.
5. Unit PASS is not HTTP/E2E/mobile acceptance.
6. Every new test execution must be recorded in the acceptance ledger before moving to the next batch.
7. Record source commit SHA and artifact SHA before release sign-off.

## 12. Release Gate

Release is NOT APPROVED by this matrix yet.

Release decision requires:
- All P0 acceptance flows executed at the required layer.
- No unresolved P0 FAIL.
- P1/P2 gaps explicitly documented and accepted by the owner.
- Admin/mobile/backend integration evidence.
- APK provenance, signature, installation and launch evidence.
- Exact source commits and reproducible evidence linked to the ledger.

---

## Execution Evidence — Batch 3 (2026-12-01)

**Result: PASS — 9/9 suites, 34/34 tests, exit code 0.**

| Coverage area | Evidence | Result / limitation |
|---|---|---|
| Safety advice response and unavailable-service handling | safety-users.controller.spec.ts | PASS — unit |
| AI context grounding and evidence-backed values | user-context.service.spec.ts | PASS — unit |
| Health liveness/readiness and dependency failure response | app.controller.spec.ts | PASS — mocked dependencies |
| Development-only endpoint guard | development-only.guard.spec.ts | PASS — unit |
| Promotion recipient attribution and validation | payments.controller.promotion.spec.ts | PASS — unit |
| Manual card transfer ownership and pending-state protection | card-transfer.provider.spec.ts | PASS — unit |
| Crypto provider destination and amount validation | crypto.provider.spec.ts | PASS — unit |
| TRC20 transfer value validation and one-time settlement logic | crypto-watcher.processor.spec.ts | PASS — unit/mock; no real chain settlement |
| Manual payment rejection compare-and-set behavior | manual-verifier.service.spec.ts | PASS — unit/mock |

**Cumulative execution evidence:** Batch 1–3: 24 suites and 112 tests passed.

**Limitations:** No live MySQL integration, real payment gateway, real blockchain, or end-to-end payment settlement is proven by this batch. The users.controller.routes.acceptance.spec.ts was executed and passed in Batch 4 (2 tests); it is no longer pending preflight review.

---

## Execution Evidence — Batch 4 (2026-12-01)

**Result: PASS — 5/5 suites, 18/18 tests, exit code 0.**

| Coverage area | Evidence | Result / limitation |
|---|---|---|
| Manual campaign pricing, audience restrictions, limits and disabled-by-default creation | manual-promotion.service.spec.ts | PASS — unit/mock |
| Authenticated Socket.IO user-room isolation | notification.gateway.spec.ts | PASS — unit/mock |
| Re-engagement scheduler policy, staged reminders, timezone and cursor rotation | reengagement.service.spec.ts | PASS — unit/mock |
| Separation of compatibility ranking from revenue signals | revenue-scorer.service.spec.ts | PASS — unit/mock |
| Legacy user creation route and public profile privacy boundary | users.controller.routes.acceptance.spec.ts | PASS — isolated Nest HTTP with mocked service/guard |

**Cumulative execution evidence:** Batches 1–4: 29 suites and 130 tests passed.

**Limitations:** No live database, production backend, real Socket.IO client, or mobile end-to-end execution is proven by this batch.

BATCH 5 — USERS CONTROLLER
## Batch 5 — UsersController account authorization

| Coverage area | Evidence | Result / limitation |
|---|---|---|
| Profile update ownership enforcement | users.controller.spec.ts | PASS — mocked controller unit test; rejects cross-account update and permits authenticated self-update |
| Self-suspension and self-resignation identity derivation | users.controller.spec.ts | PASS — target account is derived from authenticated JWT subject |
| Legacy suspend/resign cross-account authorization | users.controller.spec.ts | PASS — unauthorized targets rejected |
| Invalid authenticated user ID handling | users.controller.spec.ts | PASS — invalid subject rejected |

Batch 5 execution: 1 suite, 7 tests, all PASS, exit code 0. Isolated unit tests only; no real database or external service.
Cumulative test result through Batch 5: 30 suites, 137 tests passed.


## Profile privacy coverage update — 2026-12-02
| Test ID | Latest result | Evidence / limitation |
|---|---|---|
| PROFILE-PRIVACY-002 | FAIL | Mocked service output contains `phone`. |
| PROFILE-PRIVACY-003 Explore | FAIL | Explore output contains `phone`; Filter assertion not reached. |
| PROFILE-PRIVACY-003 Filter | NOT VERIFIED | Requires an independent assertion/test. |
| PROFILE-PRIVACY-004 | FAIL | Similar-user output contains `phone`. |
| PROFILE-PRIVACY-005 | FAIL | Visitor image output contains internal `path`; full entity fields are exposed. |
| PROFILE-PRIVACY-006 | FAIL / policy review | Response contains `id` and `filename` beyond `url` and `isMain`; sensitivity of these fields is not established. |
| PROFILE-PRIVACY-007 | FAIL | AI image output contains internal storage `path`. |
| PROFILE-PRIVACY-008 | PASS | Static-root configuration assertion and moderation admin-guard metadata checks passed. This does not establish static-file access control. |

Run evidence: Jest, `--runInBand --no-cache --coverage=false`, one suite, seven tests, one pass and six failures, exit code 1. Tests use mocked fixtures and do not establish HTTP-level authorization behavior. No production code was changed.


## Image HTTP privacy coverage — 2026-12-02
| Test ID | Latest result | Evidence / limitation |
|---|---|---|
| PROFILE-PRIVACY-009 | FAIL | HTTP request as user 10 to `/user-image/22` returned 200, expected 403. |
| PROFILE-PRIVACY-010 | FAIL | HTTP request as user 10 to `/ai-image/user/22` returned 200, expected 403. |
| PROFILE-PRIVACY-011 | FAIL / scope-qualified | Controller HTTP response passed through mocked service `path`; actual UserImageService maps only `url`, `isMain`, `filename`, `id`, so real-service path leakage is not established by this test. |
| PROFILE-PRIVACY-012 | FAIL | AI image HTTP response passed through mocked service `path`; actual service source uses `repo.find()` and returns full entities. |

Run evidence: one Jest suite, four executed tests, zero passed and four failed, exit code 1. Guard was overridden to attach user `sub=10`; Supertest exercised actual Nest HTTP routing. Image services were mocked; no real database was used.

### PROFILE-PRIVACY-013 — User image moderation boundary
- Coverage: UserImageService repository query moderation constraints.
- Result: FAIL — missing `approved: true` and `moderationStatus: 'approved'` conditions.
- Evidence: Actual Jest execution; mocked repository observed query containing only `user.id`.
- Scope: Service-level unit/acceptance test; no real DB, HTTP, or filesystem.
- Production changes: None.

| PROFILE-PRIVACY-017 | Main image moderation / setMainImage | BLOCKED — 0 tests ran | Jest import/transform failure: ESM `uuid` loaded through `helpers/resizeImage.ts`; no behavioral conclusion yet. |

| PROFILE-PRIVACY-017 | Main image moderation / setMainImage | FAIL — 5 failed, 2 passed | Five unapproved/inconsistent moderation states were accepted as main; approved-both and nonexistent-image cases passed. |

## PROFILE-PRIVACY-018..020 — Admin image moderation

| ID | Coverage | Result | Evidence / limitation |
|---|---|---|---|
| 018 | Admin approval updates moderation status and approved flag; audit log | FAIL | Status becomes `approved`, but update omits `approved: true`; audit assertions not reached. |
| 019 | Admin rejection updates moderation status and approved flag; audit log | FAIL | Status becomes `rejected`, but update omits `approved: false`; audit assertions not reached. |
| 020 | Flagged image list repository filter | PASS | Exact query `{ where: { moderationStatus: 'flagged' } }` verified. |

Execution: 3 tests, 2 failed, 1 passed; mocked repositories only. No DB or filesystem access.

### PROFILE-PRIVACY-021..023 — BLOCKED (2026-12-02)
- Scope: image creation initial moderation payload; pending upload as main image; pending replacement as main image.
- Result: BLOCKED before test execution; 0 tests ran.
- Cause: TypeScript Jest globals/types unresolved in the new spec.
- No behavioral conclusion can be drawn. Retry after matching existing spec import conventions.

### PROFILE-PRIVACY-021..023 — EXECUTED (2026-12-02)
- Jest: PASS — 3/3 tests executed.
- 021: create payload contains `approved:false` but omits `moderationStatus`; DB/entity default not verified.
- 022: unapproved upload (`approved:false`) can be saved as main (`isMain:true`).
- 023: pending replacement (`approved:false`, `moderationStatus:'pending'`) can be promoted to main by `deleteMainImageAndSetNew`.
- Security interpretation: 022 and 023 are confirmed service-level moderation bypasses under mocked dependencies.
- Test isolation: repositories and filesystem mocked; no real DB/filesystem mutation.
- Production code unchanged. This execution supersedes the earlier compilation BLOCKED entry.

### PROFILE-PRIVACY-024..029 — EXECUTED (2026-12-02)
- Jest: PASS — 6/6 tests executed.
- 024: pending image auto-selected as main when no current main exists.
- 025: flagged image auto-selected as main when no current main exists.
- 026: rejected image auto-selected as main when no current main exists.
- 027: pending image with higher engagement replaces approved current main.
- 028: getPhotoAdvice ranks/recommends pending image.
- 029: empty ranking list handled; no moderation-filter conclusion.
- Security interpretation: automatic ranking/main selection and photo advice lack moderation-state filtering.
- Test isolation: mocked repository; no real database/filesystem mutation.
- Production code unchanged.

### PROFILE-PRIVACY-030..032 — BLOCKED (0 tests ran)
- Import-time failure: ESM `uuid` in `helpers/resizeImage.ts`.
- No assertions executed. Retry after mocking `src/helpers/resizeImage`.

### PROFILE-PRIVACY-030..032 — EXECUTED (2026-12-02)
- PASS: 3/3 Jest tests.
- 030: arbitrary target user ID reaches image-list service without requester identity.
- 031: controller has JwtAuthGuard, but image-list method has no separate ownership guard.
- 032: generated image URL maps beneath configured public static root.
- Scope limitation: no real HTTP/static-file access test; public unauthenticated file retrieval remains unverified.
- Supersedes prior BLOCKED / 0 tests entry. No production or database changes.

### PROFILE-PRIVACY-033..035 — EXECUTED (2026-12-02)
- Jest: 1 passed, 2 failed.
- 033/034: pending and rejected fixture requests returned 404.
- 035: missing fixture returned 404.
- Static HTTP exposure remains unverified; isolated test harness returned 404 for existing fixtures.


### PROFILE-PRIVACY-036..039 — EXECUTED (2026-12-02)
- PASS: 4/4 HTTP guard tests.
- Missing and incorrect keys: 401; configured key: 200.
- SECURITY FINDING: absent INTERNAL_API_KEY plus absent x-api-key bypasses AdminApiGuard (200).
- Isolated HTTP probe only; production unchanged.

### PROFILE-PRIVACY-040..043 — BLOCKED (2026-12-02)
- Initial Jest run blocked at TypeScript compilation (TS2345: mockResolvedValue argument inferred as `never`).
- 0 tests executed; no behavioral result established.
- Pending: fix mock typing and rerun.

### PROFILE-PRIVACY-040..043 — EXECUTED (2026-12-02)
- PASS: 4/4 moderation audit-log tests.
- Image/message approve/reject audit payloads and update-before-save ordering verified.
- Mock repositories only; no real database or production changes.
- Successful execution supersedes the earlier BLOCKED entry.

### PROFILE-PRIVACY-044..047 — EXECUTED (2026-12-02)
- PASS: 4/4 moderation query tests.
- Flagged image/message filters, image statistics, and user-scoped moderation log query verified.
- Mock repositories only; no real database or production changes.
- Successful execution supersedes the earlier TypeScript BLOCKED entry.

### PROFILE-PRIVACY-048..051 — EXECUTED (2026-12-02)
- Result: PASS — 4/4 tests.
- Coverage: Image/message approval and rejection update failures; error propagation; audit log create/save not called after update failure.
- Evidence: `src/privacy/profile-privacy-048-051.moderation-failure-audit.acceptance.spec.ts`
- Scope: Mock-based controller unit tests; no database or production changes.

### PROFILE-PRIVACY-052..055 — EXECUTED (2026-12-02)
- Result: PASS — 4/4 tests.
- Coverage: Audit-log persistence failure after successful image/message approval or rejection updates; error propagation and partial-operation behavior.
- Finding: Moderation state update and audit-log persistence are not atomic in the tested controller flow.
- Evidence: `src/privacy/profile-privacy-052-055.audit-save-failure.acceptance.spec.ts`
- Scope: Mock-based unit tests; no database or production changes.

### PROFILE-PRIVACY-056..059 — EXECUTED (2026-12-02)
- Result: PASS — 4/4 tests; all four reproduce invalid-type routing.
- Finding: Unknown/empty moderation types are silently processed through the message repository and logged using the supplied invalid type.
- Evidence: `src/privacy/profile-privacy-056-059.moderation-invalid-type.acceptance.spec.ts`
- Scope: Mock-based controller unit tests; no database or production changes.

### PROFILE-PRIVACY-060..063 — EXECUTED (2026-12-02)
- Result: PASS — 4/4 tests; all four reproduce acceptance of invalid numeric IDs.
- Coverage: Zero, negative, fractional, and NaN target IDs forwarded to moderation repositories and audit payload.
- Finding: No controller-level target-ID validation.
- Evidence: `src/privacy/profile-privacy-060-063.moderation-invalid-id.acceptance.spec.ts`
- Scope: Mock-based unit tests; no database or production changes.

### PROFILE-PRIVACY-064..067 — EXECUTED (2026-12-02)
- Result: PASS — 4/4 tests; all four reproduce acceptance of invalid admin IDs.
- Coverage: Undefined, zero, negative, and NaN admin IDs in image/message moderation flows.
- Finding: No controller-level admin identity validation before update and audit creation.
- Evidence: `src/privacy/profile-privacy-064-067.moderation-invalid-admin-id.acceptance.spec.ts`
- Scope: Mock-based unit tests; no database or production changes.

### PROFILE-PRIVACY-068..079 — EXECUTED (2026-12-02)
- Result: PASS — 12/12.
- Coverage: 12 userId input variants for `getLogsForUser()`.
- Finding: No controller-level validation or type conversion before repository query.
- Evidence: `src/privacy/profile-privacy-068-079.moderation-log-user-id.acceptance.spec.ts`
- Scope: Mock-based direct unit tests; HTTP and database behavior remain unverified.

### PROFILE-PRIVACY-080..095 — EXECUTED (2026-12-02)
- Result: PASS — 16/16.
- Coverage: Moderation read/query behavior and repository failure propagation.
- Evidence: `src/privacy/profile-privacy-080-095.moderation-query-behavior.acceptance.spec.ts`
- Scope: Mock-based controller tests; database and HTTP integration remain unverified.


### QA-02 Batch 1 execution evidence — 2026-12-02T06:29:09+03:30

| Acceptance ID | Batch result | Evidence / qualification |
|---|---|---|
| COM-002 | 2 PASS | Inbox recipient ownership and deletion filter; mocked unit test |
| COM-003 | 2 PASS | Sender ownership and deletion filter; mocked unit test |
| COM-004 | OPEN — assertion failure | 1 pagination test PASS; 1 query assertion FAIL; no confirmed service defect |
| COM-005 | 2 PASS | Recipient-scoped read update and not-found behavior |
| COM-006 | 1 PASS | Unread count filters |
| COM-007 | 3 PASS | Sender ownership and unread-only edit/delete restrictions |
| COM-008 | 2 PASS | Message participation and duplicate-report protection |

Batch total: **13 PASS / 1 FAIL / 14 tests**.
Evidence layer: isolated unit tests with mocks; not HTTP, database, or production acceptance.
COM-004 remains OPEN until its assertion is corrected and the relevant test passes.


---

### QA-02 — Batch 1A: COM-001 / COM-004 gap verification

**Result: PARTIAL — 8/9 tests passed.**

| Coverage | Evidence | Result / limitation |
|---|---|---|
| COM-001 allowed message persistence and delivery | message.qa-02.gaps.acceptance.spec.ts | 7 assertions PASS at unit layer |
| COM-001 moderation state persistence | message.qa-02.gaps.acceptance.spec.ts | FAIL — successful send does not explicitly persist `moderationStatus: approved`; entity default is `pending` |
| COM-004 conversation query | message.qa-02.gaps.acceptance.spec.ts | PASS — both participant directions and deletion filters verified |

**Limitations:** Mocked service tests only. No HTTP, real database, or live Socket.IO acceptance. No production-code or database changes. COM-001 remains PARTIAL and has an unresolved implementation finding; COM-004 remains PARTIAL pending higher-layer authorization evidence.


---

### QA-02 — Batch 2: Block / Report / Admin Safety

**Result: PASS — 23/23 unit tests.** This is unit-layer evidence only.

| Coverage | Result | Limitation |
|---|---|---|
| COM-013 Block/Unblock | Service and ownership unit assertions PASS | No real DB/API or end-to-end message restriction proof |
| COM-015 User reporting | Validation, create/update, quota and trust unit assertions PASS | No real DB/API persistence proof |
| COM-016 Admin report | Historical controller/API-key assertions; later signed-actor HTTP regression 6/6 PASS and Admin panel service contract 4/4 PASS | Historical body-identity finding superseded for tested block route; real DB and deployed Admin/backend authorization remain unverified |

**Historical security observation (2026-12-02):** `SafetyReportsController.blockUser` accepted `adminId` from the request body. This finding is superseded for the tested block route by the 2026-12-08 signed-actor HTTP regression (6/6 PASS); it remains part of the historical record.

**Scope:** No real database, HTTP deployment, or live Admin-to-backend integration was exercised.

---

### QA-02 — Batch 3: Relation Status / Block Enforcement

**Result: PASS — 8/8 unit tests.**

- Cache hit returns cached relation without repository calls.
- Block by current user and block by target user are distinguished correctly.
- Unblocked relation remains unblocked.
- Block takes priority over Match in effective state.
- Computed relation is cached with 60-second TTL.
- Empty batch returns an empty map without repository calls.
- Batch lookup identifies blocks in both directions.

**Evidence:** `src/relation-status/relation-status.qa-02.acceptance.spec.ts`  
**Command:** `npx jest src/relation-status/relation-status.qa-02.acceptance.spec.ts --runInBand --no-coverage`

**Limit:** Mocked unit layer only. No real Redis, database, HTTP route, or deployed message flow was exercised.

**Reconciliation note:** Existing COM-004 historical rows contain conflicting statuses. They must be reconciled in the final review; do not treat the old FAIL row as current without checking the later corrected test evidence.

---

### QA-02 — Batch 4: Admin Safety HTTP Integration

**Initial execution:** 3 PASS / 2 FAIL.

| Test | Initial result | Interpretation |
|---|---|---|
| Incorrect API key | PASS | HTTP 401; repository not called |
| Configured API key | PASS | HTTP 200; report listing reached controller |
| Confirm route | Assertion mismatch | HTTP route passes; `@Param('id')` arrives as string `"77"`, not number |
| Block route actor identity | PASS — security observation | Body-supplied `adminId=999` is accepted as actor |
| Missing INTERNAL_API_KEY | FAIL — security defect | HTTP 200 without configured key; guard fails open |

**Evidence:** `src/admin-api/safety-reports.qa-02.integration.spec.ts`  
**Command:** `npx jest src/admin-api/safety-reports.qa-02.integration.spec.ts --runInBand --no-coverage`

**Limit:** Nest HTTP test with mocked repositories. Not a deployed Admin-to-backend integration test and not real DB acceptance.


---

### QA-02 — Final Reconciliation and Disposition

**Final QA-02 disposition — 2026-12-02**

| Scope | Final evidence | Final status |
|---|---|---|
| COM-001..COM-008 | Unit-level evidence recorded in earlier batches; real HTTP/DB persistence and full authorization acceptance remain unproven | PARTIAL |
| COM-009..COM-012 | Unit-level notification/socket evidence recorded; deployed persistence and real Socket.IO recipient isolation remain unproven | PARTIAL |
| COM-013..COM-014 | Block/relation unit evidence recorded; HTTP and alternate-path bypass acceptance incomplete | PARTIAL |
| COM-015 | Report service unit evidence recorded; deployed HTTP/DB acceptance incomplete | PARTIAL |
| COM-016 | Original Batch 4 security failures superseded for the tested assertions: AdminApiGuard missing-key regression 9/9 PASS; signed AdminActorGuard HTTP regression 6/6 PASS; Admin panel service contract 4/4 PASS. Real DB/deployed integration remains unverified. | PARTIAL — accepted integration-evidence deferment |
| COM-017..COM-019 | Earlier moderation/suspension unit evidence recorded; broader deployed integration not established | PARTIAL |
| COM-020 | Nest HTTP/controller test with mocked repositories; no deployed Admin/backend integration or real DB | PARTIAL |

**Final suite result for Batch 4:** 4 PASS / 1 FAIL / 5.  
**QA-02 status: BLOCKED.** All planned QA-02 batches are complete; the security defect and unverified integration criteria prevent acceptance. Earlier historical rows are retained as audit history; this final reconciliation supersedes their status interpretation. No additional QA-02 batch is planned.

QA-03 finite-scope reconciliation: PAY-001..PAY-010 previously PASS; PAY-011..PAY-018 all assessed; PAY-019 and PAY-020 remain BLOCKED pending independent isolated synthetic MySQL proof. No further QA-03 batches are scheduled. Overall disposition: BLOCKED; not release approval.


### ADM-001 — Batch 1 evidence

- **Result:** 5/5 Jest tests passed in `yarsalam/admin-panel`.
- **Evidence:** `apps/server/src/admin/auth/admin-login.qa-05.spec.ts`.
- **Verified:** valid credentials, wrong password, unknown email, missing password hash, and current inactive-account credential acceptance.
- **Finding:** inactive accounts are not rejected by `validateUser()` before token issuance.
- **Not yet verified:** JWT expiry, browser session lifecycle, revocation, protected-route runtime behavior, and deployed login.
- **Status:** PARTIAL — this batch is not complete ADM-001 acceptance.


### ADM-001 — Batch 2 evidence

- **Result:** 4/4 Jest tests passed.
- **Test:** `apps/server/src/admin/auth/admin-jwt.qa-05.spec.ts`
- **Successful execution:** Jest with temporary `moduleNameMapper` for `src/*`.
- **Verified:** valid active-admin JWT payload, missing/inactive admin rejection, expired-token rejection through `JwtService.verify`, and wrong-secret rejection.
- **Initial attempt:** BLOCKED before test execution because Jest could not resolve `src/config/security-config`; the successful rerun used a command-line alias mapping. No project configuration was changed.
- **Combined evidence:** Batch 1 = 5/5; Batch 2 = 4/4; total 9 passing unit tests.
- **Remaining:** full Passport/HTTP guard pipeline, browser token expiry handling, revocation, and deployed authentication remain unverified. Inactive-account credential acceptance remains a security finding.
- **Status:** PARTIAL — ADM-001 is not closed.


### ADM-002 — Batch 1 evidence

- **Result:** 5/5 Jest tests passed.
- **Test:** `apps/server/src/admin/common/guards/admin-roles.qa-05.spec.ts`
- **Evidence boundary:** isolated guard unit tests only; no controller/HTTP integration test.
- **Finding:** `PermissionsGuard` is not attached to the inspected controllers although `@RequirePermissions` metadata is present on Referrals endpoints.
- **Status:** PARTIAL — role/permission enforcement across actual endpoints is not yet accepted.

### ADM-003 — Batch 1 evidence

- **Result:** 4/4 Jest tests PASS.
- **Test:** `apps/server/src/admin/users/admin-users.qa-05.spec.ts`
- **Verified:** duplicate-email rejection, safe initial account state, setup-token flow, default permissions, selected list fields.
- **Unverified:** controller/HTTP authorization, search, role/permission update and deactivation.
- **Status:** PARTIAL.

### ADM-004 — Batch 1 evidence

- Controller Jest test: 5/5 PASS.
- Existing service test inspected: `reports.service.spec.ts`; not rerun in this batch.
- JWT guard metadata and controller-to-service delegation verified.
- Open findings: no explicit role guard on ReportsController; frontend block action sends `adminId: "system"`; deployed HTTP and upstream effects unverified.
- Status: PARTIAL.

### ADM-005 — Batch 1 evidence

- Result: 2/2 Jest tests PASS.
- Upstream request failure propagates.
- Incomplete successful snapshot defaults missing risk metrics to zero.
- Strict fail-closed behavior is not established; deployed upstream/dashboard remains unverified.
- Status: PARTIAL.

### ADM-006 — Batch 1 evidence

- RevenueController Jest: 4/4 PASS after correcting guard assertions to inspect actual guard classes.
- JWT guard metadata and monthly query proxy behavior verified.
- Upstream MRR errors propagate.
- Controller lacks RolesGuard and PermissionsGuard; frontend page permission checks do not establish backend API authorization.
- RevenueAnalyzer uses placeholder churn and estimated LTV; deployed data correctness and reconciliation remain unverified.
- Status: PARTIAL.

### ADM-007 — Batch 1 evidence

- SeoStudioController Jest: 9/9 PASS using explicit Jest `src/` alias mapping.
- Verified endpoint delegation, query/body forwarding, backend proxy paths and upstream error propagation.
- Source audit: JWT guard present; backend role/permission guards absent.
- Frontend page permission checks do not prove API-side authorization.
- Real SEO provider data, freshness/provenance, deployed authorization and end-to-end dashboard behavior remain unverified.
- Status: PARTIAL.

### PROFILE-PRIVACY-013..023 — REMEDIATED UNIT TEST EXECUTION (2026-12-02)

- Result: PASS — 5 suites, 23/23 tests.
- Coverage: approved-only image retrieval and display; main-image moderation; image creation/replacement; admin approve/reject state consistency.
- Scope: mocked unit tests only; no live DB, deployed HTTP, static-file authorization, or production runtime verification.
- ID-015 remains PARTIAL until HTTP and runtime image flows are verified.
- Historical failures remain in this matrix as execution history; this result supersedes them only for the assertions covered by this batch.



## QA-02 — Additional verified evidence (2026-12-03)

| Evidence | Result | Scope / limitation |
|---|---|---|
| Moderation preview + moderation service Jest batch | PASS — 2 suites, 12 tests | Preview side effects and moderation service regression covered by the named tests |
| Message QA-02 gaps acceptance batch | PASS — 1 suite, 11 tests | Includes direct send and edit operationId forwarding assertions |
| Mobile message API tests | PASS — 1 suite, 3 tests | Send/edit operationId request serialization |
| Backend and mobile TypeScript checks | PASS | Static type checks only; not runtime evidence |

Edit-path operationId forwarding is covered by a dedicated backend assertion; no outstanding follow-up remains for this specific test.


## Image visibility D2 — API boundary follow-up (2026-12-04)

| Test ID | Latest result | Evidence / limitation |
|---|---|---|
| PROFILE-PRIVACY-002 | PASS | UsersController all-users response projects allowlisted profile fields and only visible image fields. |
| PROFILE-PRIVACY-003 Explore | PASS | Explore controller response uses an allowlist and filters images using authenticated viewer identity. |
| PROFILE-PRIVACY-003 Filter | PASS | Filter controller response uses an allowlist, derives avatar from visible images, and does not return UserImage entities. |
| PROFILE-PRIVACY-004 | PASS | Similar-user result is explicitly projected; no private User columns or userImages entity collection are returned. Visible avatar selection delegates to UserImageAccessService. |
| PROFILE-PRIVACY-005 | PASS | Profile visitor response projects image data to `url` and `isMain`. |
| PROFILE-PRIVACY-006 | PASS | User-image HTTP controller projects each image to `url` and `isMain`. |
| PROFILE-PRIVACY-007 | PASS | Legacy AI-image HTTP controller is not registered in AiImageModule. AiImageService remains available for internal consumers. |
| PROFILE-PRIVACY-008 | PASS | Existing static-root and moderation guard assertions remain passing. |
| PROFILE-PRIVACY-009 | PASS — scope-qualified | HTTP request forwards target user ID and authenticated viewer ID to UserImageService. The HTTP test uses a mocked service and does not prove database authorization by itself. |
| PROFILE-PRIVACY-010 | SUPERSEDED — route removed | Legacy AI-image HTTP route is no longer registered; no equivalent public controller endpoint remains. |
| PROFILE-PRIVACY-011 | PASS | HTTP response projection excludes internal image fields and returns only `url` and `isMain`. |
| PROFILE-PRIVACY-012 | PASS — route removed | Legacy AI-image HTTP controller is absent from module metadata; AiImageService is retained for internal processing. |
| PROFILE-PRIVACY-014..016 | PASS | Moderation display/filter assertions pass, including rejection of non-approved moderation states and visibility-policy checks. |
| PROFILE-PRIVACY-030..032 | PASS — updated contract | Image listing forwards target and authenticated viewer IDs; response contract is limited to `url` and `isMain`; protected file-delivery route is present. |

Execution evidence:
- TypeScript: `npx tsc --noEmit --incremental false --tsBuildInfoFile /tmp/yarsalam-tsbuildinfo` — completed with no errors.
- Jest: four suites, 22/22 tests passed using `--runInBand`.
- Suites: `profile-privacy-002-008.acceptance.spec.ts`, `profile-privacy-009-012.http.acceptance.spec.ts`, `profile-privacy-014-016.moderation-display.acceptance.spec.ts`, and `profile-privacy-030-032.image-access-boundary.acceptance.spec.ts`.

Limitations:
- HTTP tests use a mocked UserImageService and do not establish live database authorization, real JWT cryptographic validation, or deployed behavior.
- PROFILE-PRIVACY-009 proves authenticated viewer-ID propagation, not a 403 ownership rule. The current policy delegates authorization to image visibility rules.
- Removal of the AI-image HTTP controller does not remove AiImageService or its internal consumers.
- This follow-up supersedes earlier failing results for overlapping assertions; historical entries remain intact. It does not imply QA-01 closure or Release Approval.

<!-- IMAGE_VISIBILITY_D2_API_BOUNDARIES_2026-12-04 -->

## D3 Supplemental Evidence — Feed and Suggestion

Evidence marker: IMAGE_VISIBILITY_D3_FEED_SUGGESTION_2026-12-04

| Surface | Evidence | Result | Scope |
|---|---|---|---|
| Feed image projection | `feed-assembler.image-visibility.d3.spec.ts` | PASS 4/4 | Unit |
| Suggestion avatar projection | `suggestion.image-visibility.d3.spec.ts` | PASS 4/4 | Unit |
| TypeScript compilation | `tsc --noEmit --incremental false` | PASS | Static compilation |

Verified public-only visibility, both moderation approval flags, public-main-image priority, fallback behavior, empty/null behavior, and preservation of candidate order.

Limitation: no full DB-backed or HTTP integration test was executed in this batch.


## Image Visibility — D4 Feed / Discovery Source Review

Marker: `IMAGE_VISIBILITY_D4_REMAINING_FEED_DISCOVERY_2026-12-04`

Status: CLOSED — source-level review.

Evidence:
- `FeedCandidateService.getUsersByIds()` loads candidate relations including `userImages`, but its active consumer is `FeedAssemblerService`.
- Feed user items pass through `mapUserToFeed()`, which filters images through `UserImageAccessService.isPublicApprovedImage()`.
- The Feed projection exposes only the selected eligible image as `{ url, isMain: true }`, or an empty image list.
- `FeedAssemblerService.buildFeed()` returns `finalFeed` without reconstructing raw user entities.
- `FeedController.getFeed()` returns that result directly under `data`.
- Suggestion avatar projection was already covered by D3 and uses the same public-approved-image predicate.

Scope and limitation:
- This is a source call-path and projection review, not a DB-backed or HTTP end-to-end test.
- No source changes were required.
- D2 and D3 test suites were not rerun because their relevant source was unchanged.


## Admin Image Moderation — Bounded Evidence (2026-12-06)

| Evidence | Latest result | Scope / limitation |
|---|---|---|
| Backend image-moderation controller | PASS — 15/15 | Controller tests; not deployed HTTP/runtime proof |
| Admin Panel Server related suites | PASS — 5 suites, 30/30 | Service, API-client, controller and guard unit tests |
| Privacy/message moderation regression after legacy cleanup | PASS — 6 suites, 23/23 | Preserved message moderation, audit, failure, stats and log assertions |
| Admin Web TypeScript | PASS | Static type checking |
| Admin Web ESLint | PASS — zero warnings | Changed files only |
| `git diff --check` | PASS | Whitespace/conflict-marker validation |
| Legacy privacy test reference search | CLEAN | No `approveContent`, `rejectContent`, `getFlaggedImages`, or `flagged-images` references |

Implementation boundary:
- Dedicated image-moderation routes replace the former generic image/message moderation route contract.
- Message moderation remains on explicit message-only routes.
- The dashboard statistics route remains active and was retained because the admin dashboard consumes it.
- Obsolete image moderation tests and old image route expectations were removed; mixed suites retain their message moderation and audit coverage.

Limitations:
- No claim of full HTTP end-to-end, deployed Redis, real filesystem, or production verification.
- Backend image-moderation service suite: 7/7 PASS; combined with the controller suite: 22/22 PASS.
- Historical execution entries remain historical; this addendum records the latest bounded evidence only.


### Feed image visibility correction — 2026-12-07

| Area | Result | Evidence / boundary |
|---|---|---|
| Feed image authorization mapping | PASS — 5/5 | Focused assembler tests delegate filtering with owner/viewer IDs and select an authorized image |
| Suggestion candidate image relation | SOURCE FIX | Reloads candidate users with `userImages` before Feed mapping |
| Backend TypeScript | PASS | Previously checked after implementation |
| Runtime home Feed slider | SMOKE PASS | User confirmed image appeared after Backend container restart |
| Temporary diagnostics | CLEANUP | Removed Feed service traces and temporary AuthorizedImage load logs |

Limitations:
- Runtime smoke evidence is limited to the observed candidate and image.
- Reciprocal chat, block denial, selected-user authorization, visibility revocation, and direct static-URL bypass still require their own bounded coverage.
- No Package 2 closure or Release Approval is implied.

### Mobile image visibility — manual runtime verification — 2026-12-07

| Scenario | Result | Evidence |
|---|---|---|
| `private` → `public` | MANUAL RUNTIME PASS | Save and persistence after reopening page |
| `public` → `private` | MANUAL RUNTIME PASS | Save and persistence after reopening page |
| `chat_contacts` | MANUAL RUNTIME PASS | Two-account authorized/unauthorized viewer check |
| `selected_users` | MANUAL RUNTIME PASS | Two-account selected/non-selected viewer check |

Boundary:
- User-reported manual verification; not an automated test.
- Raw/static URL bypass, cached-image bypass, and immediate revocation under an existing cache remain separate security checks.
- No Package 2 closure or Release Approval is implied.

### Protected image HTTP boundary — 2026-12-07

- Test: `src/privacy/profile-privacy-033-035.static-http-exposure.acceptance.spec.ts`
- Result: **6/6 PASS**; one Jest suite passed.
- Verified HTTP boundary:
  - Unauthenticated image-file request is rejected.
  - Owner can receive an approved private image.
  - Authorized viewer can receive the image; unauthorized viewer receives 404.
  - Pending and rejected images are not served through the protected route.
  - Legacy static URLs do not expose private image files.
  - Unrelated public static assets remain accessible.
  - Response security headers include `Cache-Control: private, no-store, max-age=0`,
    `Pragma: no-cache`, and `X-Content-Type-Options: nosniff`.
- Scope qualification:
  - `JwtAuthGuard` is overridden by a synthetic test guard; real JWT signature,
    expiry, and revocation validation are not proven by this HTTP test.
  - `UserImageService.getAuthorizedImagePath` is mocked; this test proves
    controller-to-service delegation and HTTP behavior, not the underlying
    database-backed authorization algorithm.
  - Reciprocity, selected-user access, Block denial, moderation approval,
    and path validation remain supported by their separate Access/Service tests.
- Classification: **PASS — bounded HTTP boundary evidence only**.
  This result does not establish complete image-security approval, Package 2
  closure, or Release Approval.


### QA-01 — User Phone Verification Ownership — 2026-12-08

| Check | Result | Evidence |
|---|---|---|
| Reject verification when the requested phone is not owned by the authenticated user | PASS — 1/1 Unit/Mock | `src/user-phones/user-phones.service.spec.ts` |

Implementation boundary:
- `verifyCode` queries by both `phone` and `user.id`.
- The test verifies rejection with `BadRequestException` when the repository returns no phone for that owner.
- No real HTTP/JWT/DB integration, concurrent verification, or end-to-end OTP delivery was tested.
- This is a bounded ownership regression check, not full phone-verification acceptance or Release Approval.

<!-- AI-004 PACKAGE 1 — CONSENT EPOCH — 2026-12-15 -->
## AI-004 supplemental coverage — 2026-12-15

| Scope | Result | Evidence |
|---|---|---|
| Consent epoch attached to text OCEAN assessment | PASS — targeted Unit/Mock coverage | `src/personality/personality.service.spec.ts` |
| Persistence rejects a result from a revoked/replaced consent epoch | PASS — targeted Unit/Mock coverage | revoke-in-flight and revoke/re-grant-in-flight tests |
| Prior assessment preserved when replaced | PASS — implementation and targeted tests | `src/personality/personality.service.ts` |
| Old-epoch estimate excluded from current exposure and text-source Matching | PASS — targeted Unit/Mock coverage | stale-epoch eligibility/read tests |
| Re-grant creates a distinct monotonic epoch | PASS — targeted Unit/Mock coverage | fresh consent epoch test |

**Execution:** 17/17 targeted Jest tests PASS; TypeScript build check PASS; `git diff --check` PASS.

**Source:** `yarsalam/mobApp`, branch `ai-004/personality-matching`, commit `9d70d6c4ead05fb63829bf5b815fb7372862c2fd`.

**Boundary:** Unit/Mock and build evidence only. Cache/Qdrant invalidation, sentiment/emotion read paths, account access, deployed HTTP/mobile and production runtime are not covered by this package.

**Overall status:** AI-004 remains OPEN. This supplemental entry does not close or upgrade the overall ID.

<!-- AI-004-PACKAGE-2-ACCOUNT-ACCESS-2026-12-15 -->
## AI-004 Package 2 — Account Access evidence update — 2026-12-15

**Overall AI-004: OPEN. Package 2: implementation + Unit/Mock evidence; HTTP/DB pending.**

| Area | Evidence | Status | Boundary |
|---|---|---|---|
| Account access core | Commit `7e537f2`; related unit suites, including 59 tests across 6 suites in the recorded run | PASS (Unit/Mock) | No HTTP/DB proof |
| Completed-profile filtering | Commit `75766a8`; 7 suites / 67 tests in the recorded run | PASS (Unit/Mock) | No HTTP/DB proof |
| Strict registration state | Commit `ea1c1df`; `auth-registration.account-access.qa-01.spec.ts` 18/18 | PASS (Unit/Mock) | No HTTP/DB proof |
| TypeScript and whitespace validation | Build check and `git diff --check` after strict registration changes | PASS | Static/build checks only |
| HTTP registration and temporary-token boundaries | Not yet executed | OPEN | Required |
| MySQL registration/profile-completion integration | Not yet executed | OPEN | Required |

The earlier suite totals are separate recorded runs and must not be added to the 18-test registration suite as one aggregate.


<!-- AI-004-PACKAGE-2-HTTP-MYSQL-2026-12-15 -->
### AI-004 Package 2 — Account Access supplemental coverage — 2026-12-15

| Area | Evidence | Result | Boundary |
|---|---|---|---|
| Ordinary/temporary JWT route isolation | `account-access.http.qa-01.acceptance.spec.ts` | PASS — 12/12 | NestJS/Supertest acceptance module; not deployed E2E |
| Account state revalidation on HTTP requests | Same HTTP suite | PASS — included in 12/12 | Mocked user repository state changes |
| Registration activation and invalid-state rejection | `user-crud.account-access.mysql.qa-01.integration.spec.ts` | PASS — 4/4 suite total | Real isolated MySQL; limited EntitySchema |
| Protected-field filtering | Same MySQL suite | PASS | Limited EntitySchema projection |
| Concurrent profile completion | Same MySQL suite | PASS | Real isolated MySQL; exactly one completion succeeds |
| TypeScript build and whitespace checks | Final package validation | PASS | Static/build checks |

Source test commit: `87fb339` (`test(account): add HTTP and MySQL acceptance coverage`).

**Boundary:** The MySQL suite uses the production UserCrudService with a limited EntitySchema, not the complete production User entity, relations, or migration chain. No production DB/data was used. This supplemental evidence does not establish production deployment or release readiness.

**Disposition:** Package 2 bounded HTTP and MySQL evidence recorded; AI-004 remains OPEN.

<!-- AI-004-PERSONALITY-UNIT-24-2026-12-15 -->
### AI-004 — Personality service bounded coverage — 2026-12-15

| Coverage area | Evidence | Result | Boundary |
|---|---|---|---|
| Personality service consent, source evidence, and eligibility behavior | `personality.service.spec.ts` | PASS | Unit tests only |
| Persian BFI-29 configuration/scoring fixture | `bfi29-fa.config.spec.ts` | PASS | Configuration/unit coverage; not psychometric validation |
| Feature store behavior | `feature-store.service.spec.ts` | PASS | Unit tests only |
| Aggregate test execution | Commit `7272f20` | **3 suites, 24/24 PASS** | Local developer-reported run |
| Backend build | `npm run build` | PASS | Nest build; no deployed runtime claim |

The evidence fixture was corrected to the required source-indexed structure (`sourceIndex`, `quote`); production quote checks and consent/Tier-C controls were not weakened.

**Disposition:** This closes only the named unit/build verification batch. It does not validate scientific reliability/construct validity/calibration/fairness, live HTTP/DB/Redis/Qdrant operation, or production Matching. BFI-29 remains provisional and `matchingEligible: false`; AI-004 remains OPEN.

<!-- AI-004-STRICT-ANALYSIS-CONSENT-REFRESH-2026-12-17 -->
### AI-004 — Strict analysis and consent-refresh evidence — 2026-12-17

**Source branch:** `ai-004/group4-matching-source-tests`
**Source commit:** `7b67e37c95f7efb2b7d2ddaa0214741a6f07e9ff`

| Coverage area | Evidence | Result | Boundary |
|---|---|---|---|
| Strict personality text-analysis provider failure handling | Focused AI-004 test batch | PASS | Unit/Mock evidence; no live provider call |
| Eligible text evidence limits | Own user messages and assistant prompts capped at 30 each | PASS | Test evidence; no claim about deployed runtime |
| Matching-consent revocation and refresh signaling | Consent-change event and refresh-path coverage | PASS | Does not prove live Redis/Qdrant invalidation |
| Sentiment/emotion route authentication | JWT guards on POST routes | PASS | Route-level test evidence; not deployed HTTP E2E |
| Sentiment/emotion service consent enforcement | Text-analysis consent and consent-epoch checks | PASS | Unit/Mock evidence |
| Focused aggregate test execution | 6 suites, 59/59 tests | PASS | Bounded local Jest batch; not full AI-004 acceptance |
| TypeScript validation | `tsc` validation | PASS | Static validation only |
| Whitespace validation | `git diff --check` | PASS | Diff hygiene only |

**Evidence boundary:** The recorded tests do not establish deployed HTTP acceptance, real Redis/Qdrant invalidation, stale-vector re-upsert prevention, pairwise Matching eligibility/concurrency, or production behavior. They do not establish physical deletion of historical assessments or old Redis entries. No production database or data change is claimed.

**Personality eligibility:** BFI-29 remains provisional, not Tier-C validated, and not Matching-eligible. It must not be treated as calibrated Matching evidence.

**Disposition:** This entry records only the named implementation and bounded verification evidence. AI-004 remains **OPEN**; outstanding acceptance and operational validation are not waived.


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

### AI-004 — Matching-consent revocation and vector safety — 2026-12-17

| Coverage area | Evidence | Result | Boundary |
|---|---|---|---|
| Revocation clears only personality dimensions and preserves the Qdrant point | `feature-store.personality-consent-revocation.ai-004.spec.ts` | PASS | Unit/Mock |
| Invalid stored Qdrant vector fails closed and releases lock | Focused consent-revocation test | PASS | Unit/Mock |
| Consent enablement and invalid user ID do not trigger revocation mutation | Focused consent-revocation test | PASS | Unit/Mock |
| Preference update writes zero personality vector when eligibility lookup fails | Focused preference-update test | PASS | Unit/Mock |
| Preference update retains personality vector only when eligibility is true | Focused preference-update test | PASS | Unit/Mock |
| Aggregate focused test | 1 suite, 5/5 tests | PASS | Bounded local Jest |
| Nest build | `npx nest build` | PASS | Build validation only |
| Whitespace validation | `git diff --check` | PASS | Diff hygiene only |

**Implementation boundary:** Per-user locking coordinates the relevant FeatureStore write paths. The Qdrant point is retained because the merged vector is also used for candidate retrieval; deleting the point would remove the user from that retrieval path.

**Evidence boundary:** No live Redis/Qdrant integration, distributed concurrency test, deployed HTTP acceptance, or production runtime verification is claimed. Full `tsc --noEmit` remains non-clean because of errors in two unrelated test files.

**Disposition:** Incremental evidence only. AI-004 remains **OPEN**; no production or release approval is implied.

<!-- PACKAGE-1-MATCHING-COVERAGE-2026-12-17 -->
## Package 1 — Matching bounded coverage update — 2026-12-17

| Coverage area | Executed evidence | Result | Boundary / remaining work |
|---|---|---|---|
| Semantic candidate retrieval contract | `vector-search.service.spec.ts` | PASS | Unit/Mock; not live Qdrant |
| RevenueScorer behavior and missing primary snapshot | `revenue-scorer.service.spec.ts` | PASS | Unit/Mock; explicit probability/vector/trust fallback policy remains open |
| Pairwise personality use in MMR | `diversity-optimizer.service.spec.ts` | PASS | Unit/Mock FeatureStore; does not prove live eligibility wiring |
| Feed/Suggestions orchestration | `feed/suggestions.services.qa-01.integration.spec.ts` | PASS — 4/4 | Service orchestration with mocks; not HTTP/DB integration |
| Aggregate Package 1 run | 4 suites / 16 tests | PASS | 3 suites / 12 tests plus 1 suite / 4 tests; bounded evidence only |

### Current Matching disposition
- **AI-001: OPEN.** Existing Suggestions consumer path is verified at source/service level; hard constraints, missing-feature normalization, API/security, HTTP and live data boundaries remain.
- **AI-035: PARTIAL.** MMR ordering and pairwise personality gating have bounded unit evidence; multi-cycle diversity/repetition and live consumer acceptance remain.
- **AI-004: OPEN.** BFI-29 Mobile card is mounted in Settings and calls questionnaire endpoints; corresponding Backend questionnaire routes/writer were not found in the inspected Personality controller/module. Whole-repository search did not complete. BFI-29 remains provisional and not Matching-eligible.
- **Release-1 Mobile gate:** hide/feature-gate BFI-29 until its Backend API, persistence, consent and HTTP acceptance are available. Suggestions must continue to work without personality and must not penalize users who do not consent or have no validated assessment.

These results do not establish deployed HTTP, real MySQL, live Redis/Qdrant, Python provider runtime, emulator acceptance or production ranking quality. No identifier status is upgraded by this update.


<!-- PACKAGE-1-MATCHING-SOURCE-AUDIT-2026-12-18 -->
## Package 1 — Additional source coverage gaps — 2026-12-18

| Coverage area | Current source behavior | Result | Required evidence |
|---|---|---|---|
| Active-account and target-gender retrieval constraints | Applied during semantic/boost/SQL candidate retrieval | Source-reviewed | Existing bounded retrieval tests; live retrieval remains unverified |
| Block, moderation and optional city hard constraints | Applied in `enrichResults()` after RevenueScorer and MMR | GAP | Test that each ineligible candidate is excluded before `scoreBatch` and MMR |
| Missing match/response/purchase probability | RevenueScorer defaults to 0.2/0.3/0.1 | GAP | Evidence-aware missing-value policy and regression tests |
| No-observation probability semantics | Entity columns default to zero; metrics may produce zero for no denominator | GAP | Distinguish observed zero from unavailable/no-denominator data |
| Missing behavior/geo/trust/preference evidence | Neutral 0.5, default 50, or profile substitution can contribute | GAP | Available-feature-only weight normalization and missing-data tests |
| MMR optional base segments | Fixed-width zero-filled segments; neutral similarity if base unavailable | GAP | Pairwise tests for missing ordinary features and no artificial diversity |
| Pairwise personality | Personality used only when both vectors are finite, non-zero five-axis representations | Bounded PASS | Current tests mock FeatureStore; live eligibility wiring remains open |

**Execution evidence:** unchanged at 4 suites / 16 tests PASS from 2026-12-17. This 2026-12-18 source audit did not execute new tests or modify production code.

**Disposition:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. Existing test PASS scope is preserved; no HTTP, live DB/Redis/Qdrant, Mobile runtime or Release-1 acceptance is inferred.

<!-- PACKAGE-1-HARD-CONSTRAINT-PREFILTER-2026-12-18 -->
## Package 1 — Pre-ranking hard-constraint implementation coverage — 2026-12-18

| Coverage area | Implementation / executed evidence | Result | Remaining boundary |
|---|---|---|---|
| Invalid, duplicate and self candidate IDs | Sanitized and deduplicated before eligibility lookup | Implemented; covered by code path | Add focused edge-case assertions if not already covered |
| Active account status | Checked before Scorer/MMR and again during enrichment | Implemented | Live DB behavior not verified |
| Target gender | Checked before Scorer/MMR and again during enrichment | Implemented; QA-01 regression | Live retrieval/HTTP not verified |
| Block relation | Checked before Scorer/MMR | PASS in QA-01 mock regression | Live relation store not verified |
| Feed eligibility / moderation | `canAppearInFeed()` checked before Scorer/MMR | PASS in QA-01 mock regression | Live moderation state not verified |
| Optional city constraint | Checked before Scorer/MMR and again during enrichment | Implemented | Dedicated wrong-city pre-ranking regression still required |
| Eligibility lookup error | Fails closed and returns no eligible candidates | Implemented | Explicit failure-path regression still required |
| Candidate order | Preserved from retrieval through filtering | Implemented | Bounded service test only |
| Focused Package 1 tests | QA-01, VectorSearch, RevenueScorer, MMR | **4 suites / 16 tests PASS** | Unit/Mock and mocked orchestration only |
| TypeScript build | `tsconfig.build.json` | PASS | Does not type-check Jest specs |
| Formatting / whitespace | Prettier and `git diff --check` | PASS | Scoped to the two changed files |

**Execution date:** 2026-12-18. The 16 tests were rerun after formatting.

**Disposition:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No live HTTP, MySQL, Redis, Qdrant, Mobile or Release-1 acceptance is claimed.

<!-- PACKAGE-1-HARD-CONSTRAINTS-EXECUTION-2026-12-18 -->
## Package 1 — Hard constraints before ranking: coverage update — 2026-12-18

| Coverage area | Executed evidence | Result | Boundary |
|---|---|---|---|
| Retrieval contract | `vector-search.service.spec.ts` | PASS | Unit/Mock |
| Revenue scoring | `revenue-scorer.service.spec.ts` | PASS | Unit/Mock; missing-data policy remains open |
| MMR and pairwise personality behavior | `diversity-optimizer.service.spec.ts` | PASS | Unit/Mock; live FeatureStore wiring unverified |
| Suggestions orchestration and pre-ranking eligibility | `suggestions.services.qa-01.integration.spec.ts` | PASS | Mocked service orchestration |
| Incomplete pre-ranking relation batch | QA-01 regression test | PASS | Fail-closed before scoring |
| Pre-ranking user lookup failure | QA-01 regression test | PASS | Fail-closed before scoring |
| Pre-ranking relation lookup failure | QA-01 regression test | PASS | Fail-closed before scoring |
| Incomplete final relation batch | QA-01 regression test | PASS | Candidate not exposed |
| Aggregate focused run | 4 suites / 20 tests | PASS | Local Jest only |
| TypeScript | `tsc --noEmit --incremental false -p tsconfig.build.json` | PASS, exit 0 | Static compilation check |
| Diff hygiene | `git diff --check` | PASS, exit 0 | Whitespace validation |

### Implementation disposition
Block, moderation, active-account, target-gender and optional city eligibility are now checked before RevenueScorer/MMR in the inspected Suggestions flow. Missing relation data and lookup failures fail closed. Final enrichment retains a relation safety check.

### Still uncovered
- Live HTTP and authenticated API acceptance.
- Real database, Redis and Qdrant integration.
- Mobile SuggestionsList runtime acceptance.
- Probability observation/provenance and missing-value policy.
- Available-feature-only weight normalization.
- Independent purchaseProbability/LTV compatibility invariants.
- MMR missing optional-feature segment invariants and production ranking quality.

**Disposition:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No identifier promotion and no Release-1 approval.

## Package 1 — Preference provenance and scorer coverage (2026-12-18)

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
Execution result: **6 suites passed, 38 tests passed**.

Suites included:
- `feature-store.preference-learning.ai-001.spec.ts`
- `feature-store.refresh-skip.ai-002.spec.ts`
- `revenue-scorer.service.spec.ts`
- `vector-search.service.spec.ts`
- `diversity-optimizer.service.spec.ts`
- `suggestions.services.qa-01.integration.spec.ts`

Covered behaviors include preference-vector provenance, legacy combined-vector preservation, fail-closed handling of ambiguous legacy data, refresh behavior, evidence-aware compatibility scoring, missing-evidence handling, vector retrieval, diversity optimization and mocked feed orchestration.

Static checks: TypeScript build check passed; `git diff --check` passed.

Coverage boundary: this run does not establish live HTTP, database, Redis, Qdrant or Mobile end-to-end acceptance. The feed orchestration test uses mocks. Package 1 remains IN PROGRESS.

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
## Package 1 — HTTP limit and Mobile request-state coverage — 2026-12-18

| Area | Verification | Result | Boundary |
|---|---|---|---|
| Backend suggestions HTTP | QA-01 controller acceptance | **1 suite / 11 tests PASS** | Synthetic guard and mocked services |
| Invalid/blank query limits | `limit=abc`, `limit=`, and whitespace-only `limit=%20%20` use service default | PASS | Controller trims input; service owns default 20 and clamp 1..100 |
| Backend TypeScript | `tsc --noEmit --incremental false -p tsconfig.build.json` | PASS | Static type check |
| Backend diff hygiene | `git diff --check` | PASS | Whitespace/conflict-marker check |
| Mobile LoadingWrapper | Request-state component tests | **1 suite / 4 tests PASS** | Component-level tests |
| Mobile TypeScript | `npx tsc --noEmit` | PASS | Static type check |
| Mobile diff hygiene | `git diff --check` | PASS | Whitespace/conflict-marker check |

Coverage limitations:
- HTTP tests use a synthetic guard and mocked dependencies; no live JWT, DB, Redis, Qdrant, or deployed API acceptance is established.
- LoadingWrapper tests do not independently exercise retry callbacks in SuggestionsList or FeedSlider and are not device/runtime acceptance.
- No HTTP-to-Mobile end-to-end run is claimed.
- Package 1 remains IN PROGRESS; no Release-1 approval or identifier promotion.

### HTTP invalid-limit input coverage clarification
- Explicit cases: `limit=abc`, `limit=`, and `limit=%20%20` (whitespace-only). All pass `undefined` to the service, preserving the service-owned default and clamp.

<!-- PACKAGE-1-MOBILE-RETRY-WIRING-2026-12-18 -->
## Package 1 — Mobile retry wiring coverage — 2026-12-18

| Area | Verification | Result | Boundary |
|---|---|---|---|
| Feed retry callback | `FeedRetry.acceptance.test.tsx` | PASS | Mocked hook; verifies `refreshFeed` invocation |
| Suggestions retry callback | `FeedRetry.acceptance.test.tsx` | PASS | Mocked hook; verifies `refetch` invocation |
| Feed retry loading state | `FeedRetry.acceptance.test.tsx` | PASS | Mocked `isRefreshing=true`; component-level |
| Suggestions retry loading state | `FeedRetry.acceptance.test.tsx` | PASS | Mocked `isFetching=true`; component-level |
| LoadingWrapper request states | `LoadingWrapper.test.tsx` | **1 suite / 4 tests PASS** | Component-level |
| Combined Mobile focused tests | Both suites | **2 suites / 8 tests PASS** | Local React test renderer |
| Mobile TypeScript | `npx tsc --noEmit` | PASS | Static type check |
| Mobile diff hygiene | `git diff --check` | PASS | Whitespace/conflict-marker check |

Coverage limitations:
- Retry callbacks are verified with mocked hooks; no real HTTP request is exercised by this suite.
- No device/runtime, deployed API, or HTTP-to-Mobile end-to-end acceptance is established.
- No live MySQL, Redis, or Qdrant acceptance is claimed.
- Package 1 remains IN PROGRESS; no Release-1 approval or identifier promotion.

<!-- PACKAGE-1-MOBILE-BACKEND-RUNTIME-2026-12-18 -->
### Package 1 — Mobile-test Backend runtime coverage (2026-12-18)

| Area | Evidence | Result | Remaining gap |
|---|---|---|---|
| Report entity metadata | Explicit nullable `varchar(128)` for `Report.confirmedBy` in local source | Corrected locally; pending remote commit | Remote baseline still old |
| Report/Admin QA-02 | 1 Jest suite, 33 tests | PASS | Bounded suite only |
| TypeScript build check | `tsc --noEmit --incremental false -p tsconfig.build.json` | PASS | Does not prove runtime dependencies |
| Mobile-test API startup | NestJS startup log and `/ops/health` | HTTP 200; aggregate critical | Qdrant unavailable |
| MySQL / Redis | Health endpoint | Healthy | `admin_user_blocks` missing from test DB |
| Feed / Suggestions auth boundary | Unauthenticated GET requests | Both HTTP 401 | Authenticated API and mobile calls not tested |
| Mobile acceptance | No authenticated emulator request | NOT RUN | Requires healthy dependencies and selected API base URL |

Package 1 remains IN PROGRESS. No release approval is implied.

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
## Package 1 — Main DB and emulator runtime coverage update (2026-12-18)

| Coverage item | Result | Evidence / boundary |
|---|---|---|
| Main DB Admin Block schema | PASS — schema presence | Both tables and `ON DELETE RESTRICT` foreign keys verified in `yarsalam`; initial row counts zero |
| DB synchronization safety | PASS — configuration check | Main Backend runtime retained `DB_SYNC=false` |
| Main Backend health | PASS — bounded health check | `/ops/health` HTTP 200, `overall: healthy` |
| Mobile profile access | PASS — user-reported manual smoke test | User confirmed profile opened in the emulator using the main Backend path |
| Logout and subsequent login | PASS — user-reported manual smoke test | User confirmed successful logout and login |
| Authenticated Feed/Suggestions product acceptance | OPEN | Not established by these checks |
| Full Package 1 / Release acceptance | OPEN | No promotion inferred from runtime smoke evidence |

Active path: emulator → `http://10.0.2.2:5001` → main Backend → MySQL `yarsalam`. The isolated `yarsalam_mobile_test` database is not the active emulator acceptance target in this checkpoint.

<!-- BACKEND-MERGE-AND-PACKAGE1-TEST-EVIDENCE-2026-12-19 -->
## Backend merge and Package 1 bounded verification — 2026-12-19

### Git merge state at verification
- Branch: `fix/auth-device-verification-order-20261130`
- HEAD: `97521f94111adf6aa2fe2602d08809144be43044`
- MERGE_HEAD: `7b67e37c95f7efb2b7d2ddaa0214741a6f07e9ff`
- `git diff --name-only --diff-filter=U`: no unresolved paths.
- Merge remained in progress at this checkpoint. No merge commit or push is claimed.
- Staged and unstaged changes coexisted, including files modified in both areas. Untracked backups, environment files and unrelated working-tree content were intentionally preserved.

### Test evidence
- Earlier bounded run: **22 Jest suites passed; 195 tests passed**.
- That 22-suite run preceded the final Matching Consent DTO source-contract adjustment. It must not be represented as a full rerun after that adjustment.
- After the DTO adjustment, the following focused suites passed:
  - `src/personality/dto/personality-matching-consent.dto.spec.ts`
  - `src/personality/personality.service.spec.ts`
  - `src/personality/personality-matching-source-routing.qa-04.spec.ts`
- Focused result after the DTO adjustment: **3 suites passed; 43 tests passed**.
- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: **PASS, exit 0**, after the DTO adjustment.
- `git diff --check`: passed at the time of the focused verification.
- The production build TypeScript check uses `tsconfig.build.json`. The root `tsconfig.json` check had previously reported test-file typing errors; it is not being reported as passing.

### Interpretation and acceptance boundary
- These results are bounded Backend unit/service and static-build evidence.
- The full 22-suite set has not yet been rerun after the final DTO adjustment.
- No full live MySQL/Redis/Qdrant, deployed HTTP, authenticated Feed/Suggestions, emulator/device, or end-to-end Package 1 acceptance is established by these test results.
- The previously observed MySQL account-access integration connection failure remains unresolved evidence; no database integration PASS is inferred.
- AI-001 remains **OPEN**; AI-004 remains **OPEN**; AI-035 remains **PARTIAL**.
- **Package 1 remains IN PROGRESS.** No Release-1, production-readiness, or Full Acceptance approval is implied.
- No commit, push, database deletion, or production schema change is claimed.

### Next verification
- Review the complete merge diff and the staged/unstaged overlap without disturbing unrelated changes.
- After review, rerun the full relevant suite set against the final merged tree and retain the production `tsconfig.build.json` check.
- Only then assess merge completion and Package 1 acceptance. Do not promote Package 1 based solely on this checkpoint.


<!-- PACKAGE1-PUSH-VERIFICATION-2026-12-19 -->
## Package 1 — Git publication evidence (2026-12-19)

| Item | Evidence / status |
|---|---|
| Backend branch publication | PASS — pushed to origin |
| Published HEAD | `b6fc07e40d381040ce1398a9c7814a1b344d0ea9` |
| Commit range | `97521f9..b6fc07e` — 163 commits |
| Committed diff | 59 files; 6609 insertions; 786 deletions |
| Fast-forward | PASS |
| `git diff --check` | PASS |
| Full runtime / device acceptance | Not established by this push |
| Package 1 overall | IN PROGRESS |

<!-- LOCAL-BOUNDED-VERIFICATION-2026-12-24 -->
## Local Backend regression coverage — 2026-12-24

| Coverage area | Executed suites | Result | Evidence boundary |
|---|---:|---:|---|
| Package 1 — Suggestions retrieval, scorer, Feed orchestration, Feature Store | 4 | 42/42 PASS | Unit/mock and service orchestration |
| AI-004 — independent consent, source routing, shared Matching, Tier-C Matching and controller test | 5 | 31/31 PASS | Backend unit/service and test-application HTTP coverage |
| Production TypeScript build configuration | — | PASS | `tsconfig.build.json`, exit 0 |
| Working-tree whitespace validation | — | PASS | `git diff --check` |

### Suite references

Package 1:
- `src/suggestion/retrieval/vector-search.service.spec.ts`
- `src/suggestion/scoring/revenue-scorer.service.spec.ts`
- `src/feed/suggestions.services.qa-01.integration.spec.ts`
- `src/feature-store/feature-store.service.spec.ts`

AI-004:
- `src/personality/personality-independent-matching-consents.qa-05.spec.ts`
- `src/personality/personality-matching-source-routing.qa-04.spec.ts`
- `src/personality/ai004-group5-shared-matching-and-auxiliary.qa-04.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.matching.qa-05.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.http.qa-06.spec.ts`

The Tier-C fixture correction uses the canonical `personalityMatchingQuestionnaireConsent` metadata property.

### Coverage interpretation

The two test batches are separate and may exercise shared dependencies; their test totals must not be summed as unique tests.

These results do not prove live database/cache/vector-store integration, deployed authenticated API behavior, real Mobile acceptance, production concurrency, or complete release criteria.

**Disposition:** AI-001 OPEN; AI-004 OPEN; AI-035 PARTIAL; Package 1 IN PROGRESS. No identifier promotion or Release-1 approval.

<!-- PHONE-SERVICE-REGISTRATION-ACCEPTANCE-2026-12-24 -->
## Registration / Phone Service coverage note — 2026-12-24

- Implementation: registration acceptance uses `markAsRegistrationAccepted`; profile completion retains `markAsActived`.
- Targeted service suite: PASS (1/1), but the test is `verifyCode` ownership and does not cover the new acceptance method.
- TypeScript build typecheck: completed successfully.
- Registration acceptance HTTP/DB behavior: NOT VERIFIED by this evidence.
- Keep registration coverage **PARTIAL** until dedicated acceptance-path evidence is recorded. Do not infer a full registration PASS from the service unit test.


<!-- QA-COVERAGE-UPDATE-2026-12-24 -->
## Bounded verification coverage update — 2026-12-24

| Area | Evidence | Coverage disposition |
|---|---|---|
| Mobile regression | 26 suites / 102 tests PASS; commit `91c34a64c6dbec02e6e01d5a2374565138afd2a9` | Bounded Mobile regression PASS; not full emulator/E2E acceptance |
| Backend AI Assistant | 4 suites / 37 tests PASS using `npx jest --runInBand src/ai-assistant` | Bounded unit/service test PASS; AI-006 remains PARTIAL |
| Backend TypeScript | `npx tsc --noEmit --incremental false -p tsconfig.build.json` PASS | Static validation PASS |
| Backend and Mobile diff validation | `git diff --check` PASS | Whitespace/conflict-marker validation PASS |

### Status preservation
- Package 1: IN PROGRESS.
- Package 6: IN PROGRESS.
- AI-001: OPEN.
- AI-004: OPEN.
- AI-006: PARTIAL.
- AI-035: PARTIAL.

These test batches do not establish live MySQL/Redis/Qdrant acceptance, deployed authenticated HTTP, real provider availability, cross-user authorization, or full device E2E. Do not promote feature/package status based solely on these results.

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
## Package 6 bounded coverage update — 2026-12-26

| Verification area | Recorded result | Coverage disposition |
|---|---|---|
| Python moderation | 11/11 PASS | Bounded Python unit PASS; deployed moderation HTTP behavior remains unverified |
| Backend moderation service | 22/22 PASS | Bounded Jest service PASS; complete message send/edit E2E remains unverified |
| Feed scoring | 4/4 PASS | Bounded deterministic scoring PASS; live feed impact is not statistically established |
| Backend TypeScript | `npx tsc --noEmit --incremental false -p tsconfig.build.json` PASS | Static validation PASS |
| Reviewed diff | `git diff --check` PASS | Diff hygiene PASS |

### Status preservation
- AI-005: SOURCE GAP.
- AI-006: PARTIAL.
- AI-023: OPEN.
- AI-028: PARTIAL — chat consumer exists; Moderation correction consumer and its independent acceptance remain unverified.
- Package 6: IN PROGRESS.

The Backend PR #47 → feature and PR #48 → main, and Mobile PR #30 → main, were merged. Merge success is source-control integration evidence, not product acceptance. No deployed HTTP/E2E or successful APK workflow PASS is inferred from these merges or unit tests.

## Package 7 — bounded implementation and CI coverage update — 2026-12-28

<!-- PACKAGE-7-AI008-CI-CLOSEOUT-2026-12-28 -->

| Area | Executed evidence | Result | Boundary |
|---|---|---|---|
| AI-008 Backend image processor/service | 2 Jest suites / 8 tests | PASS | Bounded unit/service evidence |
| Python image safety contract | 8 tests | PASS | FastAPI TestClient contract; not deployed runtime |
| Python verification contract | 5 tests | PASS | Contract tests; not deployed Admin/Mobile E2E |
| Python source compile | Four targeted modules | PASS | Static compile only |
| Backend TypeScript | `tsc --noEmit --incremental false -p tsconfig.build.json` | PASS | Static typecheck |
| Production Compose | `docker compose ... config --quiet` | PASS | Configuration validation; no containers started |
| GitHub Actions | Compose, Python Image/Verification, Backend Safety/Package 7, Backend runtime image | SUCCESS | PR-head CI on `0d5fd3161cece13608ed9ee523d98dfb1e660c58` |

**Coverage boundary:** This batch closes the listed implementation and CI checks. It does not prove the full upload→queue→Python→persistence→authorized-display path or actual NSFW/EXIF invocation in the production worker. AI-008 remains OPEN; AI-009 PARTIAL; AI-010 PARTIAL. Package 7 implementation/CI delivery is complete, while full acceptance remains open.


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

CI evidence: Backend workflow run 52248398872 (2 Jest suites/4 tests, 6 Python tests, TypeScript build check), Mobile workflow run 52247052516 (TypeScript check), and Admin Panel workflow run 52247841979 (server build and web typecheck) succeeded. These are branch-level code/test results, not deployed E2E or migration evidence. Package 8 remains PARTIAL.


## Package 8 — bounded live acceptance evidence (2026-12-28)

- Backend CI run `52325350539`: backend feedback contract/Jest/TypeScript and Python feedback/uplift lifecycle jobs SUCCESS.
- Mobile CI run `52247052516`: mobile typecheck SUCCESS.
- Admin CI run `52298212900`: Admin server build job SUCCESS (web typecheck was previously verified locally).
- Live service: `ai_feedback` rebuilt and recreated; `/health` HTTP 200; host/container trainer SHA-256 matched; active version remained `feedback-20261228115300-67752ef0`; named model volume was backed up and preserved.
- Live DB batch `feedback-batch-1798479883412`: 16 submitted, 10 provenance-complete included in candidate `feedback-20261228174443-487911c1`, 6 missing-provenance records excluded. Registry recorded `promotionEligible=false` and explicit insufficient evaluation statuses. No promotion performed.
- Rollback rehearsal was performed through Admin; Registry records rollback from `feedback-20261228145418-f5c0dc53` to `feedback-20261228115300-67752ef0` at `2026-12-28T15:15:15.213655+00:00`.
- Package 8 delivery milestone closed for the bounded operational scope. AI-007 and AI-032 remain PARTIAL; AI-033 is PASS limited to feedback widget and traceable ingestion. Do not mark model quality, full AI-007/AI-032, or overall release PASS. Evaluation requires at least 50 provenance-complete records; currently 10 are available.

## Package 8 — final disposition (2026-12-28)

**Status: PARTIAL.** The live dataset has 10 provenance-complete feedback records, below the required 50-record evaluation threshold. Therefore the candidate evaluation remains insufficient and model promotion is blocked. Keep Package 8 recorded as PARTIAL for this sample-count reason; do not claim model-quality PASS or promote the candidate. Proceed to Package 9 with this limitation documented.


## Implementation status addendum — 2026-12-29 (not acceptance PASS)

| Requirement | Current implementation evidence | Remaining acceptance gap |
|---|---|---|
| AI-011 SEO Forecast | Input validation, explicit 503 on provider failure, source/model provenance, Admin provenance display | Proxy is registrations, not organic search visits; backtest and live provider verification pending |
| AI-012 SEO Recommender | Admin no longer labels score-engine actions as collaborative recommendations | No verified interaction source, training trigger/status, persistence, or real consumer |
| AI-013 AEO Tracker | Persisted history API and Admin history view; generic automatic checks removed | Provider/Redis live verification and explicit operator check workflow pending |
| AI-015 Backlink Quality | Provider failures distinct from zero; health not scored as quality | No verified backlink graph/source collector or real scoring consumer |
| AI-029/030/031 Support | Draft-only reply, evidence-method metadata, aggregate ticket statistics | Local tests and real Admin approval/send workflow verification pending |
| Revenue/Monetization | Unknown source preserved; unsupported CAC/payback remain null | Refund/chargeback data model and reconciliation absent |
| AI Ops | Service endpoint defaults fixed in earlier branch changes | Full config authorization/audit/rollback and lifecycle remain open |
| AUD-001..005 | Privacy-suppressed event, completion, adoption, interaction, and paid-purchase aggregates | Completion has no step events; funnel is not sequential; more cohort evidence and live checks pending |
| AI-022 | Public evidence reasons capped at three; internal score components withheld | Mobile/API contract tests and live feed verification pending |
| AI-023 | Consent-gated self-profile analysis with source filtering and mobile consumer | Mobile/backend tests and provider failure-path verification pending |
| AI-024..026 | Existing backend and mobile consumers retained | Live access, privacy, and consent verification pending |
| AI-027 | Optional non-sensitive completion guidance and mobile consumer | Mobile/backend tests and UX verification pending |
| AI-028 | Existing draft-only rewrite flow and mobile consumer retained | End-to-end moderation and draft-send verification pending |
| Package 15 final gate | Evidence ledger updated | Not PASS until all applicable package evidence and laptop/live tests are complete |


## Additional implementation status — 2026-12-29

| Area | Additional correction | Acceptance status |
|---|---|---|
| SEO source provenance | Removed mock fallbacks for GSC, GA4, PageSpeed, SERP, and DataForSEO; old cache keys bypassed | IMPLEMENTED / TEST PENDING |
| Technical SEO | Only measured Lighthouse SEO-category score can contribute; absent fields remain null | IMPLEMENTED / TEST PENDING |
| User SEO signals | Hardcoded geography/engagement/content metrics disabled until a verified source exists | GAP / SOURCE REQUIRED |
| Campaign SEO | Removed placeholder model inputs and AI predictions; no financial ROI aggregation without a currency contract | PARTIAL |
| Competitor SEO | Static competitors and snapshots without provenance disabled | GAP / SOURCE REQUIRED |
| Legacy SEO dashboards | Removed fixed growth/seasonal forecast, fixed server load, and hardcoded learning/impact claims | IMPLEMENTED / TEST PENDING |
| Revenue forecast | Insufficient history returns null growth; heuristic range explicitly marked non-calibrated | PARTIAL |


## Additional acceptance boundaries — 2026-12-29

- SERP features: provider unavailable is distinct from a real empty result; no default keyword/domain and no inferred Featured Snippet/video carousel.
- Backlink quality: embedding failures/PageRank non-convergence are explicit unavailable states, not zero or uniform scores. No verified backlink graph source exists, so AI-015 remains open.
- Revenue funnel: organic acquisition requires explicit `organic` provenance; payment totals are per currency and stored unit; ambiguous Google referrers are not organic.
- Revenue forecast: minimum 14 daily observations and positive baseline; heuristic range is explicitly non-calibrated.
- AEO history provider failure is distinct from no persisted snapshot.
- All newly authored tests remain pending local execution; no package status is promoted to PASS.


## Package 9 — current execution boundary (2026-12-29)

- Search Console provider failure is now distinct from a successful empty query at the Backend route; Admin has separate provider-error and no-data rendering. Backend CI on code-equivalent commit `2576b5b` passed 18 NestJS tests, 9 AEO Python tests, and TypeScript type-check; subsequent commits only updated QA documentation. Latest Admin runtime-image validation passed server/web build, typecheck, runtime login, and image security scan; isolated production-stack smoke remains open because the Admin backend container did not become healthy.
- AI-011 remains PARTIAL: a registration series is only a labelled proxy and cannot be accepted as organic-search traffic; source-aligned forecast and backtest evidence remain required.
- AI-012 remains PARTIAL / NOT READY: no provenance-backed SEO-content interaction dataset, verified training trigger/status, or persistent model lifecycle is established.
- AI-013 remains PARTIAL: provider unavailable; persisted history, Redis lifecycle, and repeatable operator-triggered checks still require verification.
- AI-015 remains SOURCE GAP / UNAVAILABLE: no verified backlink graph/source collector or real scoring consumer is established.
- Package 9 remains IN PROGRESS; no status was promoted to PASS.

Detailed acceptance checklist: `docs/qa/PACKAGE_9_EXECUTION_PLAN_2026-12-29.md`.
