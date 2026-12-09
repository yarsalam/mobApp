# ماتریس پوشش و وضعیت QA انتشار یارسلام

نسخه بازبینی: 2026-12-09
مبنای کد: شاخه main سه مخزن؛ جزئیات تست‌های QA قبلی از سوابق ثبت‌شده تا 2026-12-08 حفظ شده‌اند.
این سند جایگزین حدس زدن وضعیت‌ها نیست؛ هرجا ریزنتیجه در سوابق موجود نبوده، صریحاً «ثبت نشده» نوشته شده است.

## 1. وضعیت کلی بسته‌ها

| بسته | دامنه | وضعیت آخرین ثبت‌شده | تصمیم |
|---|---|---|---|
| QA-01 | Identity & Interaction — ID-001..021 | بسته محدودشده؛ PASS و PARTIAL باقی است | بسته ارزیابی‌شده، نه همه قابلیت‌ها Release PASS |
| QA-02 | Communications & Safety — COM-001..020 | CLOSED WITH ACCEPTED DEFERMENTS (2026-12-08)؛ COM-016 security regressions PASS در مرز isolated HTTP | DB/deployed integration و برخی معیارهای پیام/Block به‌عنوان deferment باقی است؛ Release Approval نیست |
| QA-03 | Payments & Product — PAY-001..020 | BLOCKED؛ PAY-015 FAIL و PAY-019/020 BLOCKED | مانع انتشار مالی تا رفع PAY-015 و تعیین تکلیف DB |
| QA-04 | AI — AI-001..AI-028 | AI-001..021: 2 PASS، 11 PARTIAL، 4 SOURCE GAP، 4 OPEN؛ AI-022..024 OPEN؛ AI-025 PARTIAL؛ AI-026..028 NOT VERIFIED/PARTIAL | ارزیابی محدود بسته شده؛ اهداف اصلی خودشناسی، شناخت دیگران و توضیح پیشنهاد هنوز P0 و باز هستند |
| QA-05 | Admin & Release — ADM-001..017 | ADM-001..010 PARTIAL؛ ADM-011..014 PASS؛ ADM-015..017 PARTIAL | Release Approval صادر نشده؛ اتصال فیزیکی، runtime و تطبیق دقیق artifact/deploy باز است |

## 2. QA-01 — Identity & Interaction

| ID | قابلیت | آخرین وضعیت | شواهد ثبت‌شده | مانده تا PASS |
|---|---|---|---|---|
| ID-001 | Registration | PARTIAL | شواهد قبلی ثبت شده | مسیر HTTP/DB و race ثبت‌نام هنوز کامل نیست |
| ID-002 | Login | PASS | AUTH-017..019 و AUTH-004: HTTP success/invalid credentials/unknown/blocked account evidence ثبت شده | rate-limit و session lifecycle خارج از ادعای این ID هستند |
| ID-003 | Logout | PASS | شواهد قبلی PASS | فقط در صورت تغییر کد/قرارداد تکرار شود |
| ID-004 | Device | PASS | شواهد قبلی PASS | فقط در صورت تغییر کد/قرارداد تکرار شود |
| ID-005 | OTP | PASS | شواهد قبلی PASS | فقط در صورت تغییر کد/قرارداد تکرار شود |
| ID-006 | WhatsApp OTP | PARTIAL | شواهد قبلی ثبت شده | provider واقعی و مسیر انتها‌به‌انتها |
| ID-007 | Telegram | PASS | شواهد قبلی PASS | فقط در صورت تغییر کد/قرارداد تکرار شود |
| ID-008 | Profile completion | PASS | شواهد قبلی PASS | فقط در صورت تغییر کد/قرارداد تکرار شود |
| ID-009 | DTO | PASS | شواهد قبلی PASS | فقط در صورت تغییر قرارداد تکرار شود |
| ID-010 | HTTP validation | PASS | شواهد قبلی PASS | فقط در صورت تغییر قرارداد تکرار شود |
| ID-011 | Profile field boundaries | PARTIAL | PROFILE-F-027: 30/30؛ HTTP: 14/14؛ Jalali calendar regression: 3 suites, 57/57 PASS (2026-12-08) | mobile/runtime و real-data integration باقی است؛ calendar semantics در DTO/HTTP پوشش دارد |
| ID-012 | Profile CRUD | PARTIAL | user-crud.qa-01.acceptance.spec.ts: 5/5 Unit/Mock؛ تست MySQL محدود: 1/1 PASS | EntitySchema محدود بوده؛ Entity/relations/migrations کامل production بررسی نشده |
| ID-013 | Similarity/image privacy | PARTIAL | user-similarity.image-privacy.qa-01.spec.ts: 4/4 Unit/Mock | مسیر HTTP و تمام مصرف‌کننده‌های runtime تکمیل نشده |
| ID-014 | Profile authorization | PASS | users.controller.spec.ts + recent-similar privacy evidence؛ owner-only update و JWT-subject actions | PASS محدود به Controller Unit/Mock و source evidence؛ real JWT/DB/deployed authorization ادعا نمی‌شود |
| ID-015 | Images | PARTIAL | PROFILE-PRIVACY-013..023: 23/23 Unit/Mock | HTTP/static/runtime و یکپارچگی کامل مسیر فایل باقی است |
| ID-016 | Relation status | PASS | تست مشترک QA-02: 8/8 Unit/Mock | این شواهد فقط Unit/Mock است؛ DB/Redis/HTTP محسوب نمی‌شود |
| ID-017 | Profile Visitors | PASS | 5/5 پس از اصلاح fail-closed relation lookup | در صورت عدم تغییر کد تکرار نشود |
| ID-018 | Feed | PASS (bounded) | Feed assembler 5/5؛ service orchestration 3/3؛ shared HTTP controller 8/8؛ runtime Feed image smoke | PASS در service/controller + runtime smoke؛ DB/provider integration خارج از scope |
| ID-019 | Suggestions | PASS (bounded) | service orchestration 3/3 shared; HTTP controller 8/8; D3 visibility 4/4 | PASS در service/controller؛ DB/Redis/Qdrant/provider runtime خارج از scope؛ NaN limit در HTTP همچنان edge-case است |
| ID-020 | Interactions | PASS | 9/9 Unit/Mock؛ self-interaction rejection و cache invalidation | در صورت عدم تغییر کد تکرار نشود |
| ID-021 | Message entry | PASS (entry/render only) | MessageItem 5/5؛ source review؛ Android Emulator Chat entry/render smoke 2026-12-07 | ارسال/دریافت جدید، socket، Backend و DB در این PASS نیست |

**مرز مهم:** PASSهای فوق نباید به‌عنوان اثبات HTTP/DB/runtime تعمیم داده شوند. برای ID-012 تست MySQL روی EntitySchema محدود بوده و محیط production یا دیتابیس mobile-test استفاده نشده است. شواهد تصویری نیز باید با سیاست مستقل visibility و moderation سنجیده شوند.

## 3. QA-02 — Communications & Safety

| شناسه‌ها | آخرین وضعیت ثبت‌شده | توضیح |
|---|---|---|
| COM-001..008 | PARTIAL | تست‌های محدود قبلی وجود دارند؛ پذیرش انتها‌به‌انتها کامل نیست |
| COM-009..012 | PARTIAL | تست‌های محدود قبلی وجود دارند؛ مرزهای HTTP/DB/runtime کامل نیست |
| COM-013..014 | PARTIAL | مسیر HTTP/alternate path و مالکیت/رفتار واقعی هنوز کامل اثبات نشده |
| COM-015 | PARTIAL | شواهد قبلی ثبت شده؛ PASS نهایی ثبت نشده |
| COM-016 | PARTIAL | در ارزیابی 2026-12-02، 4/5 PASS و 1 FAIL بود: نبود INTERNAL_API_KEY با HTTP 200 پذیرفته می‌شد و adminId از body قابل اعتماد فرض شده بود. اصلاح Guard بعدی با تست‌های fail-closed و Admin API در مجموع 9/9 PASS شد؛ اما هویت actor و HTTP/DB/deployed authorization هنوز کامل اثبات نشده است. |
| COM-017..019 | PARTIAL | شواهد محدود ثبت شده؛ مرزهای واقعی باقی است |
| COM-020 | PARTIAL | Admin-to-Backend واقعی و داده/مجوزهای محیط deploy اثبات نشده |

- وضعیت QA-02 در reconciliation مورخ 2026-12-08 به **CLOSED WITH ACCEPTED DEFERMENTS** تغییر کرده است؛ 9/9 تست Guard به‌تنهایی همه COMها را PASS نمی‌کند و محدودیت‌های DB/deployed integration همچنان defer شده‌اند.
- تست مشترک Relation Status با QA-01 ID-016 برابر 8/8 Unit/Mock است و نباید بی‌دلیل تکرار شود.
- نتیجه قبلی 4 PASS/1 FAIL در COM-016 باید در Ledger به‌عنوان تاریخچه نگه داشته شود؛ نتیجه جدید 9/9 باید به‌عنوان remediation جدا ثبت شود.
- برای PASS نهایی COM-016: نبود/خالی بودن کلید باید fail-closed باشد، مقایسه constant-time حفظ شود، actor از هویت احرازشده بیاید نه body، و تست HTTP با کلید معتبر/نامعتبر و بدون کلید انجام شود.

## 4. QA-03 — Payments & Product

| ID | قابلیت | آخرین وضعیت | شواهد ثبت‌شده | مرز/مانده |
|---|---|---|---|---|
| PAY-001..010 | پایه پرداخت | PASS تاریخی | PASS قبلی؛ طبق قاعده بدون تغییر کد تکرار نشود | PASS تاریخی به معنی تأیید تمام سناریوهای جدید نیست |
| PAY-011 | Manual promotion quote | PARTIAL | manual-promotion-quote.qa-03.integration.spec.ts: 3/3 PASS | DB/settlement و مسیر کامل provider اثبات نشده |
| PAY-012 | Payment initiation | PARTIAL | payment-initiation.qa-03.spec.ts: 6/6 PASS | provider mock؛ DB/HTTP واقعی اثبات نشده |
| PAY-013 | Crypto watcher | PARTIAL | 5/5 تست synthetic processor PASS | callback امضاشده، TronGrid واقعی، finality و replay durable اثبات نشده |
| PAY-014 | ManualVerifierService | PARTIAL | 4/4 Unit PASS | repository و wallet mock شده‌اند |
| PAY-015 | CreditsService | FAIL | 9 تست: 3 PASS / 6 FAIL؛ مقدار صفر/منفی/اعشاری/NaN پذیرفته شده؛ debit همزمان موجودی را به -4 رسانده؛ failure ثبت event موجودی 20 را به 15 تغییر داده | اصلاح validation، atomicity، concurrency و event transaction؛ سپس تست مستقل DB |
| PAY-016 | Boost/VIP | PASS | boost-vip.qa-03.spec.ts: 19/19 PASS | این PASS در سطح service/mock است؛ فقط با تغییر کد تکرار شود |
| PAY-017 | Revenue analytics | PARTIAL | revenue.qa-03.integration.spec.ts: 6/6 PASS؛ HTTP/controller با service mock | DB، identity، data lineage و reconciliation واقعی کامل نیست |
| PAY-018 | Payment audit/identity | PARTIAL | 13/13 mocked HTTP؛ شواهد Guard 9/9 و COM-016 نیز ثبت شده | actor identity، audit واقعی و DB/deployed path کامل نیست |
| PAY-019..020 | Isolated DB reconciliation | BLOCKED | دیتابیس synthetic مستقل برای اثبات کامل در زمان ارزیابی در دسترس نبود | اجرای محدود و مستقل MySQL integration؛ نه دیتابیس واقعی مشتری |

**وضعیت بسته QA-03: BLOCKED.** PAY-015 مانع واقعی است؛ PASSهای mock آن را خنثی نمی‌کنند. PAY-019/020 فقط با تست MySQL مستقل و synthetic قابل adjudication هستند. هیچ پرداخت واقعی یا داده مالی مشتری در QA استفاده نمی‌شود.

## 5. QA-04 — AI Platform

### 5.1 ماتریس تاریخی AI-001..AI-021

این وضعیت‌ها آخرین adjudication ثبت‌شده QA-04 هستند. کد main در 2026-12-09 بازبینی شده، اما تست جدیدی در این بازبینی اجرا نشده؛ بنابراین وضعیت‌ها بدون شواهد تازه به PASS ارتقا نمی‌یابند.

| ID | قابلیت/سرویس | وضعیت QA-04 | اولویت | نقص اصلی و معیار حداقلی PASS |
|---|---|---|---|---|
| AI-001 | Recommendation | OPEN | P0 | قرارداد Nest/Python و مسیر مصرف واقعی؛ رتبه‌بندی با ترجیحات دوطرفه؛ نمایش دلیل پیشنهاد در Mobile؛ تست fallback و عدم اثر Revenue |
| AI-002 | Embedding | OPEN | P0 | مسیر /embed و /api/embed، ابعاد 384، نسخه مدل و timeout باید یک قرارداد شوند؛ تست Nest→Python |
| AI-003 | Similarity | SOURCE GAP | P1 | مسیر similarity-by-id در Python مشاهده نشد؛ predict ورودی user_a/user_b می‌خواهد اما Nest camelCase می‌فرستد؛ مسیر واقعی یا حذف مجاز نیست، باید تکمیل شود |
| AI-004 | Personality | OPEN | P0 | consent/revoke، امنیت sentiment/emotion، PII، کیفیت فارسی، evidence و عدم استفاده OCEAN متنی در Matching |
| AI-005 | Assistant Analysis | SOURCE GAP | P1 | AssistantClientService در module ثبت/مصرف واقعی اثبات نشده؛ مسیر Python و مالکیت باید مشخص شود |
| AI-006 | Assistant Advice | PARTIAL | P0 | endpoint احرازشده و Advice موجود است؛ خروجی باید مستند، کاربردی، غیرساختگی و در موبایل قابل فهم باشد |
| AI-007 | Feedback | PARTIAL | P1 | payload صف Nest با مدل Python و train_conversion هم‌قرارداد نیست؛ consent/provenance و outcome واقعی لازم است |
| AI-008 | Image Analysis | OPEN | P0 | مسیر upload/analyze، NSFW، persistence نتیجه، محدودیت فایل، مالکیت و visibility باید end-to-end کار کند |
| AI-009 | Face Verification | PARTIAL | P1 | endpoint و admin reverify وجود دارد؛ consent، محدودیت upload، حفاظت Python و اعتبارسنجی زنده لازم است؛ ادعای liveness/هویت رسمی ممنوع |
| AI-010 | Moderation | PARTIAL | P0 | قرارداد Nest/Python، severity/action، warning acknowledgement، fail-closed و retry باید در مسیر واقعی پیام PASS شود |
| AI-011 | SEO Forecast | PARTIAL | P2 | Nest /api/forecast با Python POST /predict/traffic هم‌قرارداد نیست؛ fallback 10٪ ساختگی ممنوع |
| AI-012 | SEO Recommender | PARTIAL | P2 | /recommend و /train وجود دارد؛ callsite آموزش، مدل آموزش‌ندیده، provenance و persistence باید روشن باشد |
| AI-013 | AEO Tracker | PARTIAL | P2 | مسیر check-mentions/history وجود دارد؛ history باید engine/model-scoped و provider provenance داشته باشد |
| AI-014 | Campaign Uplift | SOURCE GAP | P2 | سرویس Python train/predict-uplift دارد؛ داده آزمایش معتبر، callsite و کنترل/درمان واقعی اثبات نشده |
| AI-015 | Backlink Quality | SOURCE GAP | P2 | endpointهای trust-flow/topic-similarity وجود دارند؛ اتصال به محصول/داشبورد و منبع داده معتبر کامل نیست |
| AI-016 | Support Sentiment | PARTIAL | P1 | TicketController و processor به /api/analyze وصل‌اند؛ خطاها نباید به موفقیت خاموش تبدیل شوند؛ auto-response و feedback باید audit شوند |
| AI-017 | Monetization | PARTIAL | P1 | PromotionEngine و Admin routes موجودند؛ مدل آموزش‌ندیده/heuristic، empty features و fallback باید صریح باشند |
| AI-018 | Revenue Attribution | PARTIAL | P0 | LTV از provenance ورودی استفاده می‌کند؛ پرداخت واقعی، ارز، refund/chargeback، gender snapshot و nullهای معتبر لازم‌اند |
| AI-019 | AI Ops | PARTIAL | P0 | overview و monitor موجود است؛ مدل lifecycle، drift، accuracy و LLM cost فعلاً کامل نیست؛ llmCost unavailable باید صادقانه نمایش داده شود |
| AI-020 | Qdrant Retrieval | PASS | P0 | PASS قبلی حفظ شود؛ تغییر Qdrant در PR #35 ادغام شده؛ بدون تغییر مرتبط تکرار نشود |
| AI-021 | Revenue Feature Provenance | PASS | P0 | PASS قبلی حفظ شود؛ status observed/derived/missing و عدم جعل ورودی حفظ شود |

### 5.2 هدف‌های محصولی جدید که در ماتریس قدیمی شناسه مستقل نداشتند

| ID | هدف | وضعیت | اولویت | معیار حداقلی PASS |
|---|---|---|---|---|
| AI-022 | دلیل قابل فهم هر پیشنهاد | OPEN | P0 | API و کارت Mobile حداکثر سه دلیل مستند به داده مجاز نشان دهند؛ درآمد/سیگنال تجاری/داده حساس دلیل تطبیق نباشد؛ missingness و confidence قابل فهم باشند |
| AI-023 | تحلیل کاربردی معرفی خود | OPEN | P0 | متن خوداظهاری کاربر تحلیل شود؛ نکته‌ها evidence quote داشته باشند؛ بازنویسی اختیاری بدون جعل واقعیت؛ consent و حالت insufficient data |
| AI-024 | خلاصه مجاز پروفایل دیگران | OPEN | P0 حداقلی / P1 پیشرفته | v1: خلاصه محدود از فیلدهای عمومی/قابل نمایش با provenance؛ توسعه عمیق‌تر P1؛ بدون پیام خصوصی یا استنباط حساس |
| AI-025 | Copilot پیشرفته گفتگو | PARTIAL | P1 | Suggest Reply و Icebreaker موجودند؛ خلاصه، پرسش باز و موضوع بعدی هنوز معیار توسعه است؛ هیچ ارسال خودکار مجاز نیست |

### 5.3 یافته‌های مهم کد در main

| محل | یافته | اقدام لازم |
|---|---|---|
| Backend: src/ai/ai.controller.ts و src/ai/ai.service.ts | Controller Guard محلی ندارد؛ بعضی URLها با prefix /api در Python mismatch هستند؛ compare و similarity-by-id در router مشاهده نشد؛ predict camelCase می‌فرستد؛ train ورودی datasetPath می‌گیرد | قبل از مصرف عمومی، auth/role/DTO و قراردادها؛ محدودسازی train به Admin عملیاتی |
| Backend: src/personality/personality.controller.ts | sentiment و emotion Guard ندارند؛ DTO سخت‌گیر در signature فعلی دیده نشد | JWT/rate limit/DTO و تست عدم دسترسی ناشناس |
| Backend: src/ai-image/ai-image.controller.ts | GET user/:userId فقط JWT دارد؛ مالکیت userId صریحاً بررسی نشده | فقط صاحب تصویر یا نقش مجاز بتواند نتیجه را بخواند |
| Backend: src/ai-image/ai-image.processor.ts | کیفیت/چهره log و return می‌شود؛ persistence نتیجه در processor مشاهده نشد؛ Worker به /image/analyze می‌رود | نتیجه در رکورد تصویر ذخیره و در API خوانده شود؛ مسیر NSFW واقعی Worker اثبات شود |
| Backend: src/suggestion/suggestion.service.ts و Mobile: SuggestionsList.tsx | scoreComponents و confidence در Backend وجود دارند؛ UI دلیل پیشنهاد را نشان نمی‌دهد | AI-022 را به عنوان قابلیت P0 توسعه بده |
| Backend: src/suggestion/scoring/revenue-scorer.service.ts | Revenue/LTV از decisionScore جداست | این invariant با regression test حفظ شود |
| Mobile: TextPersonalityAnalysisCard.tsx | رضایت، لغو، disclosure، evidence و محدودیت OCEAN نمایش داده می‌شود | آزمون دقیق consent/revoke و عدم استفاده در Matching؛ ادعای علمی ممنوع |
| Mobile: ChatScreen.tsx و useModeratedSend.ts | پیشنهاد پاسخ با رضایت بیرونی و پیش‌نویس؛ moderation fail-closed | تست consumer مسیر cancel/confirm، medium و outage |
| Admin: ExecutiveModule و RevenueController | RevenueController ثبت شده و داشبورد Revenue موجود است | تطبیق همه endpointها و داده واقعی فقط با read-only مجاز |
| Admin: system-health و AI Pack Control Center | کنترل چهار Pack و health/runtime وجود دارد | از این UI ادعای دقت مدل، drift یا هزینه LLM نکن؛ lifecycle جداگانه است |

### 5.4 PRهای AI باز در زمان بازبینی

| PR | وضعیت در GitHub | کاربرد/مرز |
|---|---|---|
| Backend #21 | OPEN + DRAFT | AI Lab جدا و synthetic evaluation؛ نتایج 90 مورد binary و 100٪ فقط synthetic کنترل‌شده‌اند؛ 15 مورد review از معیار binary خارج شده‌اند؛ ground truth انسانی نیست و وارد main نشده |
| Backend #6 | OPEN + DRAFT | سخت‌سازی مستقل 17 سرویس، image limits، EXIF/NSFW، health و مدل‌ها؛ تا ادغام و exact-head runtime تست نشود، main محسوب نیست |
| Backend #7 | OPEN + DRAFT | SEO URL audit؛ SSRF/DNS rebinding نیازمند egress policy |
| Backend #11 | OPEN + DRAFT | عدم ACK کردن matching event هنگام شکست Redis؛ stacked روی PR #6 |
| Backend #12 | OPEN + DRAFT | AEO history engine-specific؛ stacked روی PR #6 |
| Admin #42 | OPEN + DRAFT | Growth/CAC dashboard؛ هزینه دستی، gross revenue IRT-only و بدون اتصال Search Console/Ad spend |
| Mobile #17 | OPEN + DRAFT | first/last-touch acquisition؛ برای Attribution مهم، اما ادغام/اعتبارسنجی نهایی نشده |

## 6. QA-05 — Admin & Release

| ID | قابلیت | آخرین وضعیت | شواهد/مرز |
|---|---|---|---|
| ADM-001..010 | Admin auth، roles، users، safety، revenue، SEO، health و connectivity | PARTIAL | ADM-001: 13/13 + 20/20 regression suites؛ ADM-002 15/15؛ ADM-003 8/8؛ ADM-004 11/11؛ ADM-005 8/8؛ ADM-006 10/10؛ ADM-007 20/20؛ ADM-008 مجموع 20/20 در پنل/backend؛ ADM-009 5/5+7/7؛ ADM-010 7/7 mock |
| ADM-011 | APK provenance | PASS | شواهد Workflow و source commit ثبت شده؛ فقط همان run/ref را مرجع بدان |
| ADM-012 | Signature | PASS | signature evidence ثبت شده |
| ADM-013 | Physical install | PASS | نصب فیزیکی ثبت شده |
| ADM-014 | Launch | PASS | اجرای اولیه ثبت شده |
| ADM-015 | Physical phone backend connectivity | PARTIAL | اتصال گوشی فیزیکی به Backend کامل اثبات نشده |
| ADM-016 | Emulator flows | PARTIAL | بیشتر مسیرها کار می‌کنند؛ پیام‌رسانی به‌دلیل classification پیام به‌عنوان harmful مانع دارد |
| ADM-017 | Worktree/release mapping | PARTIAL | تغییرات محلی commit‌نشده وجود داشته؛ SHA baseline به‌تنهایی mapping فایل‌های محلی به deploy را اثبات نمی‌کند |

در GitHub، تست‌های جدید Admin مانند PR #46 و #47 در main ادغام شده‌اند و خطاهای ticket/User360 را شفاف‌تر می‌کنند؛ اما فایل‌های QA-05 محلیِ قبلی در main پیدا نشدند. آزمون‌های محلی و وضعیت GitHub باید از هم جدا بمانند.

## 7. ترتیب کار بعدی و گیت هر مرحله

| ترتیب | کار | تست حداقلی | PASS وقتی |
|---|---|---|---|
| 1 | امنیت مسیرهای عمومی AI | تست بدون JWT/role، DTO و مالکیت | مسیرهای /ai، sentiment/emotion و image read فقط به actor مجاز پاسخ دهند |
| 2 | Matching contract + why | Nest↔Python contract، score invariant، یک consumer test | پیشنهاد واقعی و دلیل قابل فهم در Mobile؛ درآمد در ranking دخیل نیست |
| 3 | Personality/self insight | consent/revoke، evidence، insufficient data، Persian fixtures | خروجی مستند و قابل فهم؛ OCEAN غیرکالیبره و خارج از Matching |
| 4 | Moderation/chat | allowed/medium/high/unavailable + cancel/confirm + send | هیچ bypass و ارسال در وضعیت نامشخص وجود نداشته باشد |
| 5 | AI Image | مالکیت، فایل نامعتبر، NSFW، persistence و visibility | تصویر نامجاز/در انتظار منتشر نشود؛ نتیجه تحلیل ذخیره شود |
| 6 | Revenue/Admin AI Ops | endpoint inventory، synthetic currency fixtures، role guard | هیچ endpoint حذف نشود؛ مقادیر missing صفر نشوند؛ Admin خصوصی بماند |
| 7 | Runtime release gate | readiness، APK signature/provenance، backup/restore/rollback | فقط پس از PASS تمام P0 و گیت‌های QA-03/05 |

## 8. قواعد عدم تکرار و توقف

- PASSهای QA-01/02/03/04/05 فقط با تغییر مرتبط در code/env/contract دوباره اجرا شوند.
- تست 8/8 Relation Status مشترک QA-01/02 دوباره اجرا نشود مگر تغییر وابستگی رخ دهد.
- PASSهای mock را به HTTP/DB/runtime ارتقا نده.
- QA-04 ارزیابی محدود آن بسته شده است؛ فقط شکاف‌های P0 بالا باز شوند، نه اینکه دامنه تست نامحدود شود.
- انتشار وقتی مجاز است که P0 PASS باشد؛ قابلیت P1/P2 ناقص باید از ادعای محصولی و UI تبلیغاتی خارج بماند.


## 9. Reconciliation مرجع بر اساس دفتر محلی ASNAD(2).txt — 2026-12-09

این بخش بر ریزشواهد ارسالی محلی تا 2026-12-08 اولویت دارد و هر جدول قدیمی‌تر که با آن تعارض دارد از نظر وضعیت جاری superseded است؛ تاریخچه حذف نشده است.

### 9.1 QA-01 — وضعیت‌های نهایی تصحیح‌شده
| ID | وضعیت جاری | دلیل/مرز |
|---|---|---|
| ID-001 | PARTIAL | 27/27 regression suites و 5/5 race-unit؛ HTTP/DB concurrent registration هنوز انجام نشده |
| ID-002 | PASS | HTTP login assertions AUTH-017..019 و blocked account AUTH-004؛ rate-limit خارج از ادعای این ID |
| ID-003..010 | PASS | شواهد تاریخی معتبر؛ بدون تغییر مرتبط تکرار نشوند |
| ID-011 | PARTIAL | DTO 30/30، HTTP 14/14، Jalali 57/57؛ mobile/runtime و real DB باقی |
| ID-012 | PARTIAL | Unit/Mock 5/5 + isolated MySQL 1/1 با EntitySchema محدود؛ production entity/relations/migrations اثبات نشده |
| ID-013 | PARTIAL | privacy allowlist 4/4 + شواهد تاریخی؛ runtime کامل نیست |
| ID-014 | PASS | owner-only controller/source evidence؛ real JWT/DB/deploy در این PASS نیست |
| ID-015 | PARTIAL | privacy 23/23 + access HTTP boundary 6/6 + manual visibility smoke؛ DB/real JWT/static deployment کامل نیست |
| ID-016 | PASS | shared relation status 8/8 Unit/Mock؛ تکرار نشود |
| ID-017 | PASS | visitors 5/5 Unit/Mock |
| ID-018 | PASS محدود | Feed service/controller + smoke؛ DB/provider کامل نیست |
| ID-019 | PASS محدود | Suggestions service/controller؛ DB/provider کامل نیست |
| ID-020 | PASS | interaction 9/9 Unit/Mock |
| ID-021 | PASS محدود | Chat entry/render؛ message delivery/socket/backend خارج از scope |

### 9.2 QA-02 — وضعیت نهایی
**CLOSED WITH ACCEPTED DEFERMENTS (2026-12-08).** این وضعیت فقط پس از اصلاح دو یافته امنیتی COM-016 ثبت شده است:
- AdminApiGuard: نبود key/header اکنون در تست Unit/HTTP با 401 رد می‌شود؛ 9/9 PASS.
- AdminActorGuard: signed actor identity؛ unsigned block HTTP 401؛ actor از امضای معتبر استفاده می‌شود، نه body adminId؛ 6/6 PASS.
- Admin Panel reports service contract: 4/4 PASS.
- COM-016 همچنان PARTIAL از نظر DB/deployed integration؛ این محدودیت به‌عنوان deferment پذیرفته شده است.
- COM-001..008 و COM-013..015 و COM-020 محدودیت‌های HTTP/DB/runtime دارند؛ Unit PASS به‌عنوان integration PASS تعبیر نشود.
- بسته QA-02 بسته شده با deferment؛ Release Approval نیست.

### 9.3 QA-03 — وضعیت نهایی
**BLOCKED.** PAY-015 همچنان FAIL (3/9 PASS، 6/9 FAIL: zero/negative/fractional/NaN، race به balance=-4، و عدم atomicity event failure). PAY-019 و PAY-020 همچنان BLOCKED تا isolated synthetic MySQL proof. PAY-016 PASS فقط در service/mock. هیچ پرداخت واقعی یا داده مالی مشتری در تست‌ها مجاز نیست.

### 9.4 QA-05 — وضعیت جاری پس از follow-upهای 2026-12-08
| ID | وضعیت | شواهد جدید | مانده |
|---|---|---|---|
| ADM-001 | PARTIAL | 13/13 و 20/20 در regression و JWT hardening | HTTP/Passport، browser lifecycle، revocation، deployed |
| ADM-002 | PARTIAL | 15/15؛ Referrals guard metadata اصلاح شد | سایر role matrix و HTTP |
| ADM-003 | PARTIAL | 8/8؛ safe response و missing user | search/UI و HTTP |
| ADM-004 | PARTIAL | 11/11 panel tests | AdminUser.id/User.id mismatch، unblock semantics، audit persistence، backend DB |
| ADM-005 | PARTIAL | 8/8; backend zero-fallback removed; TS checks | deployed HTTP/upstream/dashboard |
| ADM-006 | PARTIAL | 10/10; RevenueAccessGuard AND permissions | HTTP/Passport و live data |
| ADM-007 | PARTIAL | 20/20; SeoStudioAccessGuard | HTTP/provider/deploy |
| ADM-008 | PARTIAL | 15/15 panel + 5/5 backend; TS checks | deployed auth/secrets/runtime |
| ADM-009 | PARTIAL | 5/5 config/client + 7/7 shared client/SEO | live MySQL/backend reachability; unsafe dev defaults flagged |
| ADM-010 | PARTIAL | 7/7 mocked Redis/Qdrant connectivity | live Redis/Qdrant |
| ADM-011 | PASS | workflow run 44708317969 exact checkout/source SHA and APK checksum verified | only that artifact/run |
| ADM-012 | PASS | apksigner + certificate fingerprint | only tested APKs |
| ADM-013 | PASS | physical install | exact target/device |
| ADM-014 | PASS | launch smoke | exact installed build |
| ADM-015 | PARTIAL | emulator backend login; physical phone connectivity not verified | physical phone→Backend |
| ADM-016 | PARTIAL | emulator core flows; message send blocked by moderation false-positive | fix/test legitimate Persian messages |
| ADM-017 | PARTIAL | local dirty worktrees and SHA snapshots | exact local source→artifact→deployment mapping |

### 9.5 AI-022..AI-028 — اهداف محصولی
| ID | قابلیت | وضعیت | اولویت | خروجی/معیار |
|---|---|---|---|---|
| AI-022 | Explainable Matching | OPEN | P0 | حداکثر 3 دلیل مستند در هر کارت پیشنهاد Mobile؛ عدم استفاده Revenue/PII/private message |
| AI-023 | Self Profile Analyzer | OPEN | P0 | 2–3 مشاهده مستند به متن خود کاربر، insufficient-data، بازنویسی اختیاری بدون جعل، consent/revoke |
| AI-024 | Public Profile Understanding | OPEN | P0 حداقلی | خلاصه فقط از داده عمومی/مجاز با provenance؛ هیچ پیام خصوصی/استنباط حساس |
| AI-025 | Advanced Conversation Copilot | PARTIAL | P1 | Suggest Reply و Icebreaker موجود؛ summary/topic/open question کامل نیست؛ ارسال خودکار ممنوع |
| AI-026 | Audience Intelligence | NOT VERIFIED | P1 | cohort ناشناس، حداقل اندازه گروه، بدون تحلیل پنهانی پیام خصوصی |
| AI-027 | Profile Rewriter | NOT VERIFIED | P1 | بازنویسی اختیاری با حفظ معنا و عدم افزودن واقعیت |
| AI-028 | Message Assistant / Icebreaker | PARTIAL | P1 | رضایت و draft-only موجود؛ polish، کیفیت فارسی و contract مسیر واقعی لازم |

### 9.6 گیت عبور به اجرا
1. P0-A: AI auth/ownership/DTO/security.
2. P0-B/C: matching/embedding و explanation در Mobile.
3. P0-D: self-understanding و public profile understanding.
4. P0-E/F: moderation و image AI.
5. P0-G/H: revenue integrity و Admin AI Ops.
6. P0-I: PAY-015، PAY-019/020 و release runtime.

PASS فقط وقتی ثبت می‌شود که هدف محصول، مسیر مصرف‌کننده، قرارداد، تست مرزی/امنیتی و شواهد commit-bound همگی برقرار باشند. تست Unit/Mock به تنهایی PASS محصولی نیست. موارد P1/P2 فقط وقتی قابل تعویق‌اند که در UI و تبلیغات نسخه اول ادعای آماده بودنشان حذف شود.
