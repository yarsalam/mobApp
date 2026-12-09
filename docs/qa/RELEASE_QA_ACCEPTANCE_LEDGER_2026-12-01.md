# دفتر شواهد و پذیرش QA انتشار یارسلام

نسخه: 2026-12-09
نوع سند: append-only evidence ledger
مخزن مستندات: yarsalam/mobApp / docs/qa
شاخه مستندات: docs/release-qa-execution-2026-12-09

## 1. وضعیت نهایی در زمان تهیه این نسخه

<badge>NO RELEASE APPROVAL</badge>

- QA-01: بسته محدود ارزیابی شده؛ تعدادی PASS و PARTIAL باقی است.
- QA-02: CLOSED WITH ACCEPTED DEFERMENTS؛ COM-016 همچنان PARTIAL برای مرزهای DB/Redis واقعی و Admin-to-Backend deployed.
- QA-03: BLOCKED؛ PAY-015 FAIL و PAY-019/020 BLOCKED.
- QA-04: ارزیابی محدود AI-001..AI-021 بسته شده (2 PASS، 11 PARTIAL، 4 SOURCE GAP، 4 OPEN)؛ AI-022..024 OPEN و AI-025 PARTIAL است.
- QA-05: عمدتاً PARTIAL؛ شواهد APK/Signature/Install/Launch به‌تنهایی Release Approval نیست.
- هیچ production deployment، restart، customer-data export یا گزارش مالی production در این ارزیابی انجام نشده است.

## 2. تاریخچه شواهد QA

### 2026-12-01 — تعریف دامنه و قواعد

- پنج بسته QA تثبیت شدند: QA-01 Identity & Interaction، QA-02 Communications & Safety، QA-03 Payments & Product، QA-04 AI، QA-05 Admin & Release.
- وضعیت‌ها و قواعد شواهد تعریف شدند؛ PASS بدون خروجی تست، بازسازی حدسی یا تعمیم Unit/Mock به HTTP/DB/runtime ممنوع است.
- دامنه QA محدود و مرحله‌ای است؛ تست PASS بدون تغییر مرتبط تکرار نمی‌شود.

### 2026-12-02 — QA-02، QA-03 و QA-04

**QA-02**
- COM-001..020 ارزیابی شدند؛ در آن زمان همه PARTIAL بودند به‌جز COM-016 که FAIL امنیتی داشت.
- COM-016: 4/5 تست PASS، 1/5 FAIL؛ نبود INTERNAL_API_KEY با HTTP 200 پذیرفته می‌شد و adminId ارسالی در body قابل اعتماد فرض شده بود.
- بسته QA-02 BLOCKED شد. Batch 2 برابر 23/23 PASS و Batch 3 برابر 8/8 PASS بود؛ Batch 4 برابر 4 PASS / 1 FAIL.
- COM-013/014 به دلیل HTTP/alternate path و مالکیت/DB ناقص PARTIAL باقی ماندند.

**QA-03**
- PAY-001..010 به‌عنوان PASS قبلی حفظ شدند؛ بدون تغییر مرتبط تکرار نشدند.
- PAY-013 در سطح synthetic processor برابر 5/5 PASS بود، اما وضعیت PARTIAL ماند؛ callback امضاشده، TronGrid واقعی، finality و replay durable اثبات نشده بود.
- PAY-015: 9 تست، 3 PASS و 6 FAIL. مقادیر صفر/منفی/اعشاری/NaN پذیرفته می‌شدند؛ debit همزمان موجودی را به -4 رساند؛ failure ثبت event باعث تغییر موجودی از 20 به 15 شد. وضعیت FAIL.
- PAY-019/020 به دلیل نبود isolated synthetic MySQL proof، BLOCKED ماندند.
- بسته QA-03 BLOCKED اعلام شد.

**QA-04**
- وضعیت نهایی ارزیابی محدود: 2 PASS، 11 PARTIAL، 4 SOURCE GAP، 4 OPEN، صفر FAIL و صفر BLOCKED.
- PASS: AI-020 Qdrant Retrieval و AI-021 Revenue Feature Provenance.
- PARTIAL: AI-006، AI-007، AI-009، AI-010، AI-011، AI-012، AI-013، AI-016، AI-017، AI-018، AI-019.
- SOURCE GAP: AI-003، AI-005، AI-014، AI-015.
- OPEN: AI-001، AI-002، AI-004، AI-008.
- QA-04 با مرز ارزیابی محدود بسته شد؛ این بسته شدن به معنی آماده بودن کل پلتفرم AI برای انتشار نیست.

### 2026-12-07 — QA-01، Feed و Admin API Guard

**ID-012 Profile CRUD**
- user-crud.qa-01.acceptance.spec.ts: 5/5 Unit/Mock PASS.
- تست MySQL محدود روی EntitySchema مستقل: 1/1 PASS؛ create/read/update/read-after-update، عدم ذخیره platform و recaptchaToken، و invocation رویداد profile update.
- دیتابیس disposable و فایل تست موقت پس از اجرا حذف و نبودشان بررسی شد.
- محدودیت: EntitySchema محدود؛ User Entity کامل، relations، migrations و DB واقعی production/mobile-test اثبات نشد. وضعیت ID-012 PARTIAL باقی ماند.

**ID-013 Privacy**
- user-similarity.image-privacy.qa-01.spec.ts: 4/4 Unit/Mock PASS.
- allowlist خروجی recent-similar بررسی شد؛ فیلدهای داخلی غیرمجاز نباید نشت کنند.
- وضعیت ID-013 PARTIAL باقی ماند؛ HTTP/runtime کامل نبود.

**ID-017 و ID-020**
- Profile Visitors: 5/5 PASS پس از اصلاح fail-closed relation lookup.
- Interactions: 9/9 Unit/Mock PASS؛ رد self-interaction و cache invalidation.
- این PASSها در صورت عدم تغییر کد/قرارداد تکرار نمی‌شوند.

**ID-018 Feed**
- Feed assembler focused test: 5/5 PASS.
- smoke دستی Feed Slider روی runtime پس از restart backend، تصویرهای Feed را نشان داد.
- وضعیت ID-018 PARTIAL باقی ماند؛ تست focused و smoke دستی جایگزین پذیرش کامل HTTP/DB نیستند.

**COM-016 / AdminApiGuard**
- Guard قبلی fail-open اصلاح شد؛ کلید غیرخالی و timingSafeEqual الزامی شد.
- Guard unit + profile admin-key acceptance: 9/9 PASS؛ regression نبود کلید/هدر باید HTTP 401 باشد.
- COM-016 همچنان PARTIAL است؛ این تست‌ها به‌تنهایی actor identity، مالکیت profile و authorization واقعی DB/deployed را ثابت نمی‌کنند.

### 2026-12-08 — QA-03 و QA-05

**QA-03**
- PAY-011: manual-promotion-quote.qa-03.integration.spec.ts، 3/3 PASS؛ وضعیت PARTIAL.
- PAY-012: payment-initiation.qa-03.spec.ts، 6/6 PASS؛ وضعیت PARTIAL؛ providerها mock و DB/HTTP واقعی اثبات نشده‌اند.
- PAY-014: ManualVerifierService، 4/4 Unit PASS؛ وضعیت PARTIAL؛ repository/wallet mock.
- PAY-016: boost-vip.qa-03.spec.ts، 19/19 PASS؛ وضعیت PASS در سطح service/mock.
- PAY-017: revenue.qa-03.integration.spec.ts، 6/6 PASS در HTTP/controller؛ serviceها mock؛ وضعیت PARTIAL.
- PAY-018: 13/13 mocked HTTP و شواهد Guard ثبت شده؛ وضعیت PARTIAL به دلیل audit/identity/DB ناقص.
- PAY-015 همچنان FAIL تاریخی است تا اصلاح و تست جدید دقیقاً روی همان نقص‌ها ثبت شود.
- PAY-019/020 همچنان BLOCKED تا isolated synthetic MySQL proof.

**QA-05**
- ADM-001..010: PARTIAL.
- ADM-001: admin-login.qa-05.spec.ts برابر 5/5 Unit PASS؛ اما inactive account پذیرفته می‌شد. JWT expiry/session/revocation و protected-route runtime هنوز اثبات نشده‌اند.
- ADM-011: PASS.
- ADM-012 signature: PASS.
- ADM-013 physical install: PASS.
- ADM-014 launch: PASS.
- ADM-015 physical phone backend connectivity: PARTIAL.
- ADM-016 emulator flows: PARTIAL؛ بیشتر مسیرها کار می‌کنند، اما پیام‌رسانی با moderation false-positive مواجه است.
- ADM-017 worktree/release mapping: PARTIAL؛ worktree تغییرات commit‌نشده داشته و SHA baseline به‌تنهایی اثبات mapping deploy نیست.

## 3. بازبینی GitHub در 2026-12-09

### 3.1 وضعیت مخازن و commitهای main

| مخزن | شاخه پیش‌فرض | commit بررسی‌شده | CI قابل مشاهده برای همان commit |
|---|---|---|---|
| yarsalam/mobApp | main | 578c06bef0f6956f390b9238419958d1dc723562 | push workflow در ابزار در دسترس برای این commit برنگشت؛ این به معنی اثبات نبود CI در همه رویدادها نیست |
| yarsalam/mobile | main | 2574034d3f9d1af65609f962db4afc64a9c01507 | Android test APK، run 44520239795، success |
| yarsalam/admin-panel | main | 58910452bcbf618eb4da60454672e285f348d5b8 | push workflow برای این commit در نتیجه بررسی مشاهده نشد |

### 3.2 PRهای مرتبط

- Backend PR #17 ادغام شده: Revenue semantics، moderation hardening و OCEAN text consent backend.
- Mobile PR #8 ادغام شده: wallet idempotency، Copilot draft-only، moderation UX و OCEAN UI.
- Mobile PR #14 ادغام شده: رضایت صریح پیش از ارسال متن گفتگو به provider بیرونی.
- Admin PR #37 ادغام شده: RevenueController و dashboard contract؛ PR #38 شاخه تکراری بوده و بسته شده است.
- Admin PR #35 ادغام شده: AI Pack Control Center برای SEO/Revenue/Matching/Safety و کنترل runtime؛ این قابلیت جایگزین Model Quality/Drift/LLM Cost monitoring نیست.
- Backend PR #21 هنوز OPEN + DRAFT است: AI Lab و synthetic moderation evaluation. گزارش 100٪ فقط روی 90 نمونه binary کنترل‌شده است؛ 15 مورد review از معیار binary خارج شده‌اند. این نتیجه ground truth انسانی یا دقت دنیای واقعی نیست.
- Backend PR #6، #7، #11، #12 و Admin PR #42 و Mobile PR #17 در زمان بررسی OPEN/DRAFT بودند؛ کد و تست آن‌ها نباید به‌عنوان main ادغام‌شده گزارش شود.

### 3.3 یافته‌های مهم source review

1. **AI Controller:** در src/ai/ai.controller.ts Guard محلی دیده نشد. AiService به /recommend، /embed و /predict درخواست می‌زند، در حالی‌که Python ml_service router زیر /api قرار دارد. Python routeهای /compare و /similarity-by-id در فایل بررسی‌شده مشاهده نشدند؛ predict ورودی user_a/user_b می‌خواهد اما Nest camelCase می‌فرستد. train از datasetPath استفاده می‌کند و باید role/ownership محدود داشته باشد.
2. **Personality:** consent/OCEAN endpointها JWT دارند؛ sentiment و emotion در همان Controller Guard ندارند. OCEAN متنی consent-gated و غیرکالیبره است و matchingEligible=false؛ همین مرز باید حفظ شود.
3. **Image AI:** upload با user احرازشده انجام می‌شود، اما GET user/:userId کنترل مالکیت صریح ندارد. Worker خروجی quality_score/faces را log/return می‌کند و persistence نتیجه در processor مشاهده نشد. Worker به /image/analyze می‌رود؛ NSFW واقعی این مسیر باید اثبات شود.
4. **Matching UX:** Backend scoreComponents/confidence دارد، اما SuggestionsList موبایل دلیل انسانی پیشنهاد را نشان نمی‌دهد. AI-022 P0 اضافه شد.
5. **Revenue:** RevenueScorerService درآمد/LTV را از decisionScore جدا کرده است؛ این invariant باید تست شود. تمام Revenue endpointها باید حفظ شوند.
6. **AI Ops:** AdminApiGuard روی AI Quality endpoint وجود دارد و AI Pack Control Center runtime را کنترل می‌کند؛ هزینه LLM فعلاً unavailable گزارش می‌شود. accuracy/drift/model lifecycle کامل نیست.

## 4. ثبت تغییرات همین شاخه مستندات

- شاخه کاری: docs/release-qa-execution-2026-12-09
- مبنا: main در yarsalam/mobApp
- سند Specification commit: 08aaeada2f9193fe300b6c9f1aedd6c0fb10c9af
- سند Coverage Matrix commit: 943820455e71954cee266abdde4515185d75ef5d
- در این شاخه فقط مستندات QA اضافه شده‌اند؛ هیچ source code، workflow، database، secret یا deployment تغییر نکرده است.
- فایل‌های محلیِ commit‌نشده از لپ‌تاپ به GitHub قابل دسترسی نبودند. سه سند رسمی در main و شاخه fix/auth-device-verification-order-20261130 پیدا نشدند؛ این نسخه بر اساس سوابق QA موجود و بازبینی واقعی GitHub بازسازی شده است. پیش از merge باید با worktree محلی و هر تغییر commit‌نشده تطبیق داده شود.
- در این نوبت هیچ Jest/Python/Android/Admin test جدیدی اجرا نشده است؛ فقط source review و ثبت مستندات انجام شده است.

## 5. کارهای اجرایی بعدی — حداقل مسیر انتشار

### P0-A — امنیت APIهای AI
- تست بدون JWT/role برای تمام مسیرهای /ai، sentiment/emotion و image read.
- تست مالکیت userId و عدم دسترسی کاربر A به داده AI کاربر B.
- محدود کردن train به Admin عملیاتی؛ DTO و rate limit.
- **PASS:** همه درخواست‌های غیرمجاز 401/403؛ مالکیت فقط از JWT؛ هیچ route آموزشی عمومی نیست.

### P0-B — Matching و دلیل پیشنهاد
- اصلاح قرارداد Nest/Python یا حذف مسیر غیرقابل استفاده فقط پس از اثبات مصرف‌کننده و حفظ compatibility؛ endpointهای موجود حذف نشوند.
- تست 384-dimensional embedding، matching contract، Qdrant retrieval و fallback.
- تست invariant: تغییر LTV/purchaseProbability نباید ترتیب compatibility را تغییر دهد.
- افزودن explanation DTO و نمایش در SuggestionsList.
- **PASS:** هر کارت پیشنهاد حداکثر سه دلیل مستند به داده مجاز نشان می‌دهد؛ هیچ درآمد/ویژگی حساس دلیل پیشنهاد نیست؛ خطای dependency به fallback پنهان تبدیل نمی‌شود.

### P0-C — Self-understanding و Personality
- sentiment/emotion را با JWT/DTO محافظت کن.
- consent on/off، revoke/delete، insufficient data، PII و provider outage را تست کن.
- برای AI-023 خروجی evidence-backed و بازنویسی اختیاری بساز؛ بدون جعل واقعیت.
- **PASS:** رضایت خاموش = هیچ متن به provider ارسال نمی‌شود؛ لغو رضایت estimate ذخیره‌شده را پاک می‌کند؛ OCEAN text در Matching استفاده نمی‌شود.

### P0-D — Moderation و Chat
- تست contract Python/Nest برای allowed/medium/high/critical/unavailable.
- تست موبایل: cancel پیشنهاد پاسخ، confirm، medium acknowledgement، high/critical block، provider outage.
- **PASS:** هیچ پیام در pending/unavailable ارسال نمی‌شود؛ medium فقط با تأیید صریح؛ high/critical bypass ندارد؛ Copilot فقط draft می‌سازد.

### P0-E — Image AI
- تست file size/type/pixel bounds، owner check، NSFW و safe image، EXIF cleanup، worker retry و ذخیره نتیجه.
- تست image visibility: فقط approved=true و moderationStatus=approved با visibility مجاز نمایش داده شود.
- **PASS:** تصویر نامجاز/در انتظار منتشر نمی‌شود؛ نتیجه تحلیل قابل بازیابی است؛ دسترسی cross-user رد می‌شود.

### P0-F — Revenue و Admin AI Ops
- فهرست endpointهای Revenue را قبل/بعد diff کن؛ هیچ route حذف نشود.
- synthetic fixtures برای deposit/debit/fulfilled purchase، currency/unit، female/male/unknown، refund و missingness.
- Admin routeها با نقش/کلید معتبر و نامعتبر؛ نمایش صریح data unavailable.
- **PASS:** شارژ کیف پول، برداشت کیف پول و فروش موفق جدا؛ ارزها با هم جمع نمی‌شوند؛ مقدار missing صفر ساختگی نمی‌شود؛ Admin private می‌ماند.

### P0-G — QA-03/QA-05 و بسته انتشار
- PAY-015 را با validation، atomic debit و transaction-bound event logging اصلاح و با synthetic MySQL concurrency تست کن.
- PAY-019/020 را فقط با DB مستقل synthetic تعیین تکلیف کن.
- physical phone backend connectivity، messaging false-positive، APK source SHA/signature و admin private runtime را verify کن.
- backup/restore/rollback و readiness را پیش از deploy اثبات کن.
- **PASS:** همه P0 بالا PASS، QA-03 دیگر BLOCKED نباشد، QA-05 deploy mapping/rollback روشن باشد، و هیچ P0 امنیتی باز نماند.

## 6. معیار توقف

- پس از PASS تمام P0 و گیت‌های release، تست‌های P1/P2 که در UI/تبلیغات فعال نیستند به بعد از انتشار منتقل می‌شوند.
- تست‌های PASS قبلی بدون تغییر مرتبط تکرار نمی‌شوند.
- عدم دسترسی به DB/Provider/Runtime باید BLOCKED بماند، نه PASS.
- هیچ آمار تولیدی Revenue یا جنسیتی از داده واقعی ادعا نمی‌شود تا نتیجه مجاز read-only با دوره، واحد، منبع و پوشش ثبت شود.
- هر تغییر production، deploy، restart یا دسترسی به داده مشتری نیازمند تأیید صریح جداگانه است.


---

## 2026-12-09 — Reconciliation from ASNAD(2) and GitHub main source review

**Purpose:** This addendum reconciles the prior local QA evidence supplied as ASNAD(2).txt with the documentation branch and the GitHub main source review. It does not claim that tests were rerun on 2026-12-09.

### Source and version boundary

- Uploaded evidence source: ASNAD(2).txt (4,425 lines), containing the historical execution ledger, coverage matrix and QA specification.
- Backend main reviewed: 578c06bef0f6956f390b9238419958d1dc723562.
- Mobile main reviewed: 2574034d3f9d1af65609f962db4afc64a9c01507.
- Admin main reviewed: 58910452bcbf618eb4da60454672e285f348d5b8.
- Existing docs branch: docs/release-qa-execution-2026-12-09; PR #38 remains Draft and unmerged.
- The laptop worktree and uncommitted local changes are not accessible through GitHub. No claim is made that GitHub main equals the laptop state.
- No production code, schema, workflow, secret, database or deployment was changed in this documentation update. No test was executed in this source-review pass.

### Status reconciliation — superseding interpretation, not deleting history

1. **QA-01 Feed/Suggestions:** retain the historical controller HTTP boundary 8/8 and service orchestration 3/3. ID-018 and ID-019 are PASS only for the recorded application/service and controller scope. Live DB, Redis, Qdrant and full deployed runtime are not implied.
2. **QA-01 Message entry:** ID-021 is PASS only for MessageItem 5/5, source review and Android Chat entry/render smoke. Sending a new message, Socket delivery, Backend persistence and real JWT are outside that PASS.
3. **QA-01 Profile authorization:** ID-014 is PASS only for the controller Unit/Mock and source-evidence scope recorded 2026-12-08. It does not close image privacy or prove deployed authorization.
4. **QA-01 date/profile:** ID-011 calendar validation has 57/57 DTO/HTTP tests and TypeScript PASS; ID-011 remains PARTIAL for mobile/runtime and real-data integration. ID-012 remains PARTIAL after 5/5 Unit/Mock plus 1/1 limited EntitySchema MySQL test.
5. **QA-02:** latest disposition is CLOSED WITH ACCEPTED DEFERMENTS, not simply BLOCKED. COM-016 remains PARTIAL for real DB, deployed Redis and Admin-to-Backend integration. The 2026-12-02 fail-open/body-actor findings remain historical; the exact tested assertions were remediated by the 2026-12-08 6/6 HTTP and 9/9 guard evidence.
6. **QA-03:** remains BLOCKED. PAY-015 remains FAIL; PAY-019/020 remain BLOCKED. Mock PASS evidence does not supersede these findings.
7. **QA-04:** historical bounded AI-001..AI-021 disposition remains 2 PASS, 11 PARTIAL, 4 SOURCE GAP and 4 OPEN. AI-020 and AI-021 remain PASS and are not rerun without relevant change. AI-022, AI-023 and AI-024 are new OPEN product goals; AI-025 is PARTIAL.
8. **QA-05:** ADM-001..010 remain PARTIAL despite targeted remediations and focused PASS suites; ADM-011..014 are PASS within their recorded artifact/signature/install/launch scope; ADM-015..017 remain PARTIAL.

### GitHub source review findings — main branches

**Matching**
- Backend src/ai/ai.controller.ts exposes recommend/embed/compare/predict/train; the inspected controller has no local Guard.
- Backend src/ai/ai.service.ts calls /recommend, /embed, /compare, /predict and /similarity-by-id. The Python ml_service app mounts its matching router under /api. The inspected predict request uses camelCase while the prior source audit found the Python model expects user_a/user_b. Recommendation failure returns a fixed 0.5 fallback.
- Mobile src/components/user/SuggestionsList.tsx renders profile basics and actions but no matching explanation. AI-022 is therefore a real product/UI gap.
- PASS gate: protect active endpoints; align only the real active contract; prove ranking and candidate constraints; add evidence-backed explanation to API and Mobile; assert revenue/LTV cannot change compatibility ordering.

**Personality**
- Backend src/personality/personality.controller.ts protects consent and OCEAN text-estimate routes with JWT; sentiment and emotion routes in the inspected source have no local Guard.
- Mobile TextPersonalityAnalysisCard.tsx discloses external processing, asks separate consent, supports revoke, and describes the estimate as uncalibrated and not used for Matching.
- PASS gate: protect sentiment/emotion; preserve consent/revoke/delete; verify no provider call without consent; keep text-derived OCEAN out of Matching.

**Image AI**
- Backend src/ai-image/ai-image.processor.ts calls Python /image/analyze, logs quality_score and returns data; durable persistence of the analysis result was not observed in the inspected processor.
- Python ai_image app applies NSFW and EXIF cleaning in /image/upload, while /image/analyze performs enhancement, face analysis and quality scoring. The Worker calls /image/analyze, so the complete NSFW/EXIF path is not proven by that call.
- PASS gate: unify the actual worker path with required safety controls; enforce owner and upload bounds; persist status/result/failure; test approved+moderation+visibility before display.

**Moderation and Copilot**
- Backend ModerationController protects message check with JWT and administrative routes with AdminApiGuard.
- Mobile ChatScreen and requestReplySuggestionConsent disclose external AI processing; suggestion remains draft-only.
- PASS gate: one contract test for low/medium/high/critical/unavailable and one consumer-path test for cancel/confirm/acknowledgement/fail-closed. Do not open the path on provider failure.

**AI Support**
- Backend TicketController is JWT-protected and derives owner identity from the authenticated request.
- AiSupportProcessor posts to Python /api/analyze and persists category, priority, confidence and sentiment fields; processing errors are logged. Admin human review, durable failure state and full Admin-to-ticket flow remain to be verified.
- AI Support is ticket intelligence, not user-to-user Conversation Copilot.

**Admin AI Ops**
- Admin AI Ops page and panel exist; the inspected Admin AiOpsService catches upstream failure and returns null. A null result must not be presented as confirmed healthy/empty.
- Monitoring exists; full model lifecycle, drift, model accuracy and LLM cost are not proven complete.

**Revenue**
- Admin RevenueController exposes monthly, historical, forecast, anomalies, strategic-decisions, ltv-by-source, mrr, by-product, by-gender, arppu, cohort, funnel, churn, concentration and forecast-accuracy; overview is also retained for backward compatibility.
- Backend AdminApiRevenueController uses AdminApiGuard and validates supported currencies IRT, USDT, BTC and USD.
- No Revenue endpoint is to be deleted. Actual successful payments/purchases remain separate from deposits, debits and ML predictions.

### Minimum next work

1. P0 security/contract for active AI endpoints and ownership.
2. P0 Matching + AI-022 explanation end-to-end; preserve the revenue/compatibility separation.
3. P0 Personality consent/security and minimum AI-023 evidence-backed self-analysis.
4. P0 moderation/chat fail-closed consumer path.
5. P0 Image AI worker safety/result persistence for the image capability actually exposed.
6. P0 Revenue endpoint preservation and real-data reconciliation; keep all currency/gender missingness explicit.
7. P0 Admin AI Ops truthful availability and private access.
8. Close PAY-015 and decide PAY-019/020 only in isolated synthetic DB; finish QA-05 artifact/device/backend gate.

### Evidence integrity

- Earlier FAIL/BLOCKED entries remain in the ledger as historical executions. A later successful remediation supersedes only the exact assertions it covers.
- No new test PASS is created by this addendum.
- No local uncommitted change is assumed to be present in GitHub.
- Release Approval remains NOT GRANTED.


## 2026-12-09 — AI Product Inventory Reconciliation

**نوع ثبت:** اصلاح موجودی و نگاشت محصولی؛ این بخش شواهد تست جدید نیست و هیچ PASS تازه‌ای ایجاد نمی‌کند.

### تصمیم‌های نگاشت و جلوگیری از دوباره‌شماری

- AI-022 به معنی Why Recommended است: توضیح دلیل نمایش یک پیشنهاد مشخص. Compatibility Explainer هدف و معیار پذیرش متفاوت دارد و با شناسه AI-026 ثبت شد.
- AI-023 شامل Self Profile Analyzer است؛ Profile Rewriter زیرقابلیت آن است. Profile Completeness معیار مستقل و شناسه AI-027 دارد.
- Message Rewrite و Polite Rewrite یک قابلیت مشترک AI-028 هستند، اما composer و moderation correction دو consumer path با تست پذیرش جداگانه‌اند.
- Training Pipeline زیرقابلیت AI-007 است و شناسه تکراری دریافت نکرد.
- AI-029 Ticket Reply، AI-030 Ticket Confidence/Provenance و AI-031 Ticket Analytics خروجی‌های جداگانه‌اند.
- AI-032 Model Lifecycle/Drift/Rollback، AI-033 Mobile Feedback Widget، AI-034 Pricing/Conversion Experiments، AI-035 Recommendation Diversity و AI-036 Secure AI Service Configuration اضافه شدند.
- Audience Intelligence با AUD-001..AUD-005 ثبت شد و از شمارش AI-001..AI-036 جداست.

### وضعیت پس از reconciliation

- AI-001..AI-025 بدون تغییر در شواهد تاریخی: 2 PASS، 12 PARTIAL، 4 SOURCE GAP و 7 OPEN.
- AI-026..AI-036: 10 OPEN و 1 PARTIAL (AI-035 فقط به اتکای شواهد محدود MMR در ID-019؛ AI-036 با وجود AI Pack Control Center در سورس، به‌دلیل نبود تست پذیرش مستقل OPEN است).
- مجموع AI-001..AI-036: 2 PASS، 13 PARTIAL، 4 SOURCE GAP و 17 OPEN.
- AUD-001..AUD-005: همگی OPEN؛ هیچ تست/مصرف‌کننده end-to-end جدید اثبات نشده است.
- PASSهای تاریخی AI-020/021، FAIL تاریخی PAY-015 و BLOCKEDهای PAY-019/020 بدون تغییر باقی می‌مانند.

### Inventory و مرز شواهد

- سند جدید AI_INVENTORY_MATRIX.md شامل 36 قابلیت AI، پنج جریان Audience Intelligence، 17 جزء Pack و نگاشت زیرقابلیت‌هاست.
- این reconciliation صرفاً بر مبنای اسناد QA/ASNAD(2) و source review ثبت‌شده انجام شده است؛ هیچ تست Jest/Python/Mobile/Admin در این مرحله اجرا نشده است.
- وضعیت «کد/مسیر مشاهده‌شده» معادل تکمیل یا اتصال end-to-end نیست. consumerهایی که در سورس اثبات نشده‌اند صریحاً نامشخص باقی مانده‌اند.
- Revenue endpoint inventory حذف یا تضعیف نشده؛ همه endpointهای قبلی باید حفظ شوند و actual purchase از deposit/debit و ML prediction جدا بماند.
- Release Approval همچنان NOT GRANTED است؛ این تغییر صرفاً مستندسازی و reconciliation است.
