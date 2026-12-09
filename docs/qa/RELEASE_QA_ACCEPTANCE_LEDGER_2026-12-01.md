# دفتر شواهد و پذیرش QA انتشار یارسلام

نسخه: 2026-12-09  
نوع سند: append-only evidence ledger  
مخزن مستندات: yarsalam/mobApp / docs/qa  
شاخه مستندات: docs/release-qa-execution-2026-12-09

## 1. وضعیت نهایی در زمان تهیه این نسخه

<badge>NO RELEASE APPROVAL</badge>

- QA-01: بسته محدود ارزیابی شده؛ تعدادی PASS و PARTIAL باقی است.
- QA-02: BLOCKED؛ remediation Guard انجام شده، اما اثبات HTTP/DB و actor identity کامل نیست.
- QA-03: BLOCKED؛ PAY-015 FAIL و PAY-019/020 BLOCKED.
- QA-04: ارزیابی محدود AI-001..AI-021 بسته شده، اما 11 PARTIAL، 4 SOURCE GAP و 4 OPEN باقی است؛ اهداف AI-022..AI-024 نیز OPEN هستند.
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
