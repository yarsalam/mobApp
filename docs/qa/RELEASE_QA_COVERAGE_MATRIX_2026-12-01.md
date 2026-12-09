# ماتریس پوشش و وضعیت QA انتشار یارسلام

نسخه بازبینی: 2026-12-09
مرجع شواهد تست: ASNAD(2).txt و RELEASE_QA_ACCEPTANCE_LEDGER_2026-12-01.md
مبنای کد بررسی‌شده در GitHub:
- Backend yarsalam/mobApp — main: 578c06bef0f6956f390b9238419958d1dc723562
- Mobile yarsalam/mobile — main: 2574034d3f9d1af65609f962db4afc64a9c01507
- Admin yarsalam/admin-panel — main: 58910452bcbf618eb4da60454672e285f348d5b8

توجه: این ماتریس وضعیت ثبت‌شده را نشان می‌دهد، نه اجرای تست جدید در تاریخ بازبینی. کد main با شواهد QA محلی تا 2026-12-08 یکی فرض نشده است.

---

## 1. وضعیت نهایی بسته‌ها

| بسته | دامنه | آخرین وضعیت مستند | تصمیم |
|---|---|---|---|
| QA-01 | Identity & Interaction — ID-001..021 | بسته محدود ارزیابی شده؛ تعدادی PASS و PARTIAL | بسته ارزیابی‌شده؛ نه Release Approval |
| QA-02 | Communications & Safety — COM-001..020 | CLOSED WITH ACCEPTED DEFERMENTS؛ COM-016 پس از remediation هنوز PARTIAL | محدودیت‌های HTTP/DB/actor در ledger حفظ شوند |
| QA-03 | Payments & Product — PAY-001..020 | BLOCKED؛ PAY-015 FAIL و PAY-019/020 BLOCKED | مانع انتشار قابلیت مالی تا رفع و تعیین تکلیف |
| QA-04 | AI — AI-001..036 + AUD-001..005 | AI-001..025: 2 PASS، 12 PARTIAL، 4 SOURCE GAP، 7 OPEN؛ AI-026..036: 9 OPEN و 2 PARTIAL؛ AUD-001..005: همگی OPEN | ارزیابی محدود تاریخی بسته؛ AI Release PASS نیست |
| QA-05 | Admin & Release — ADM-001..017 | ADM-001..010 عمدتاً PARTIAL؛ ADM-011..014 PASS؛ ADM-015..017 PARTIAL | Release Approval صادر نشده |

## 2. QA-01 — Identity & Interaction

| ID | قابلیت | آخرین وضعیت | شواهد ثبت‌شده | مانده تا PASS/مرز |
|---|---|---|---|---|
| ID-001 | Registration | PARTIAL | regression service 5/5؛ run ثبت‌نام/تکمیل پروفایل 3 suite، 27/27 | HTTP/DB concurrency و provider واقعی WhatsApp |
| ID-002 | Login | PARTIAL | HTTP evidence تاریخی: صحیح 201، رمز غلط 401، کاربر ناشناخته 404، کاربر مسدود 403 | session/device و پوشش کامل runtime |
| ID-003 | Logout | PASS | AUTH-023 HTTP E2E ثبت‌شده | بدون تغییر مرتبط تکرار نشود |
| ID-004 | Device verification | PASS | AUTH-011-A/B | بدون تغییر مرتبط تکرار نشود |
| ID-005 | OTP | PASS | AUTH-007/008 | بدون تغییر مرتبط تکرار نشود |
| ID-006 | WhatsApp OTP | PARTIAL | انتخاب کانال و قرارداد در regression 27/27 | تحویل واقعی provider و E2E |
| ID-007 | Telegram | PASS | AUTH-009 | بدون تغییر مرتبط تکرار نشود |
| ID-008 | Profile completion | PASS | AUTH-012 و HTTP acceptance 14/14 | فقط در صورت تغییر مرتبط |
| ID-009 | Profile DTO | PASS | PROFILE-CONTRACT-002 | فقط در صورت تغییر قرارداد |
| ID-010 | HTTP validation | PASS | PROFILE-CONTRACT-003 | فقط در صورت تغییر قرارداد |
| ID-011 | Profile field/date boundaries | PARTIAL | PROFILE-F-027: 30/30؛ HTTP: 14/14؛ Jalali validation: 3 suite، 57/57 و TS PASS | تقویم در DTO/HTTP پوشش دارد؛ Mobile/runtime و داده واقعی باقی است |
| ID-012 | Profile CRUD | PARTIAL | Unit/Mock: 5/5؛ MySQL محدود: 1/1 با EntitySchema مستقل | User Entity کامل، relations، migrations و DB هدف اثبات نشده |
| ID-013 | Profile/image privacy | PARTIAL | recent-similar privacy: 4/4 Unit/Mock؛ شواهد تاریخی D2 و image access | همه مسیرهای HTTP، static bypass، cache/revocation و runtime |
| ID-014 | Profile authorization | PASS محدود | Controller Unit/Mock و source evidence؛ مالکیت update و self-suspend/resign؛ viewer ID و block filtering | PASS فقط برای همان scope؛ JWT واقعی/DB/deployed authorization اثبات نشده |
| ID-015 | Images | PARTIAL | PROFILE-PRIVACY-013..023: 23/23؛ D2 boundary: 22/22؛ protected image HTTP: 6/6؛ manual visibility runtime | DB-backed authorization، cache bypass/revoke و کل flow در deploy |
| ID-016 | Relation status | PASS محدود | تست مشترک QA-02: 8/8 Unit/Mock | Redis/DB/HTTP واقعی اثبات نشده؛ بدون تغییر تکرار نشود |
| ID-017 | Profile Visitors | PASS محدود | 5/5 Unit/Mock پس از fail-closed relation lookup | DB و HTTP/JWT واقعی اثبات نشده |
| ID-018 | Feed | PASS در scope ثبت‌شده | HTTP controller: 8/8 مشترک Feed/Suggestions؛ service orchestration: 3/3؛ runtime smoke تصویر Feed | PASS برای orchestration/controller و مشاهده همان runtime؛ DB/Redis/Qdrant/deployed کامل ادعا نشود |
| ID-019 | Suggestions | PASS در scope ثبت‌شده | همان HTTP controller: 8/8 و service orchestration: 3/3؛ ترتیب MMR و فیلترها | سرویس‌های خارجی و runtime کامل اثبات نشده؛ دلیل قابل فهم پیشنهاد در AI-022 جداگانه OPEN است |
| ID-020 | Interactions | PASS محدود | 9/9 Unit/Mock؛ self-interaction rejection و cache invalidation | DB/Redis/HTTP واقعی اثبات نشده |
| ID-021 | Message entry | PASS محدود | MessageItem: 5/5؛ source review؛ Android Emulator Chat entry/render smoke | ارسال/دریافت پیام جدید، Socket، Backend و DB خارج از scope این PASS است |

## 3. QA-02 — Communications & Safety

| شناسه | وضعیت نهایی | شواهد/محدودیت |
|---|---|---|
| COM-001..008 | PARTIAL | Unit evidence و برخی قراردادها موجود؛ HTTP/DB/socket کامل نیست |
| COM-009..012 | PARTIAL | Notification/socket evidence محدود؛ deployed recipient isolation و persistence کامل نیست |
| COM-013..014 | PARTIAL | Block و alternate path/ownership در همه مسیرها به‌طور کامل DB/HTTP اثبات نشده |
| COM-015 | PARTIAL | Report unit evidence موجود؛ persistence/runtime کامل نیست |
| COM-016 | PARTIAL | remediation ثبت‌شده: Backend HTTP 6/6، Admin service 4/4 و Guard regression 9/9؛ actor identity با signed actor بررسی شده؛ DB، Redis واقعی و Admin→Backend deployed باقی است |
| COM-017..019 | PARTIAL | شواهد محدود؛ runtime کامل نیست |
| COM-020 | PARTIAL | Admin-to-Backend و DB واقعی اثبات نشده |

**وضعیت بسته:** CLOSED WITH ACCEPTED DEFERMENTS طبق reconciliation مورخ 2026-12-08. این وضعیت به معنی PASS همه COMها یا Release Approval نیست. شواهد مشترک Relation Status با QA-01 ID-016 برابر 8/8 Unit/Mock است و بدون تغییر مرتبط تکرار نشود.

## 4. QA-03 — Payments & Product

| ID | قابلیت | وضعیت | شواهد | مانده |
|---|---|---|---|---|
| PAY-001..010 | پایه پرداخت | PASS تاریخی | PASSهای ثبت‌شده | فقط در صورت تغییر مرتبط |
| PAY-011 | Manual promotion quote | PARTIAL | 3/3 | DB/settlement واقعی |
| PAY-012 | Payment initiation | PARTIAL | 6/6؛ provider mock | provider/DB/HTTP واقعی |
| PAY-013 | Crypto watcher | PARTIAL | 5/5 synthetic processor | signed callback، finality، replay durable و provider واقعی |
| PAY-014 | ManualVerifierService | PARTIAL | 4/4 Unit | repository/wallet mock |
| PAY-015 | CreditsService | FAIL | 9 تست: 3 PASS / 6 FAIL؛ پذیرش صفر/منفی/اعشاری/NaN، race موجودی منفی و عدم atomicity event | validation، atomic debit، transaction event و MySQL concurrency |
| PAY-016 | Boost/VIP | PASS محدود | 19/19 service/mock | فقط همان scope؛ تغییر مرتبط نیازمند regression |
| PAY-017 | Revenue analytics | PARTIAL | HTTP/controller 6/6 با service mock | DB، identity، data lineage و reconciliation |
| PAY-018 | Payment audit/identity | PARTIAL | 13/13 mocked HTTP و شواهد guard | actor identity، audit durable و DB/deployed |
| PAY-019..020 | Isolated DB reconciliation | BLOCKED | isolated synthetic MySQL proof در زمان ثبت موجود نبود | فقط DB مستقل synthetic؛ بدون دسترسی به DB امن، BLOCKED بماند |

**قانون:** هیچ پرداخت واقعی، داده مالی مشتری یا mutation روی Production مجاز نیست. PAY-015 مانع فعال‌سازی مسیر Credits است؛ PASSهای mock آن را خنثی نمی‌کنند.

## 5. QA-04 — AI Platform

### 5.1 ماتریس AI-001..AI-036

| ID | قابلیت | هدف محصولی/مصرف‌کننده | وضعیت آخرین QA | اولویت | شکاف و حداقل معیار PASS |
|---|---|---|---|---|---|
| AI-001 | Recommendation | پیشنهاد افراد مرتبط در Mobile | OPEN | P0 | Nest/Python contract، Guard/DTO، ترجیحات دوطرفه، خطای provider و consumer test؛ پیشنهاد واقعی نه fallback ثابت |
| AI-002 | Embedding | بردار قابل استفاده برای Matching/Search | OPEN | P0 | /embed در برابر /api/embed، ابعاد 384، نسخه مدل، timeout و قرارداد Nest→Python |
| AI-003 | Similarity | مقایسه دو پروفایل/متن | SOURCE GAP | P1 | مسیر similarity-by-id در Python بررسی‌شده پیدا نشد؛ predict user_a/user_b می‌خواهد ولی Nest camelCase می‌فرستد؛ مسیر واقعی و مالکیت لازم |
| AI-004 | Personality/OCEAN | شناخت محدود خود بر پایه متن خوداظهاری | OPEN | P0 | sentiment/emotion بدون Guard؛ consent/revoke/delete، PII، evidence و عدم استفاده OCEAN متنی در Matching |
| AI-005 | Assistant Analysis | تحلیل یکپارچه وضعیت کاربر | SOURCE GAP | P1 | AssistantClientService در module ثبت/مصرف واقعی اثبات نشده؛ Python endpoint به‌تنهایی محصول نیست |
| AI-006 | Assistant Advice/Chat | راهنمایی و گفتگوی مستقل | PARTIAL | P0 | مسیر JWT Advice وجود دارد؛ خروجی و منبع داده/کیفیت/تاریخچه و runtime مصرف‌کننده باید تأیید شود |
| AI-007 | Feedback/Learning | بازخورد برای بهبود مدل | PARTIAL | P1 | payload صف Nest با Python contract و train_conversion ناسازگار؛ consent/provenance/outcome لازم |
| AI-008 | Image Analysis | تحلیل ایمنی/کیفیت تصویر کاربر | OPEN | P0 | Worker به /image/analyze می‌رود؛ نتیجه persistence اثبات نشده؛ NSFW/EXIF در /image/upload است؛ ownership و durable failure state لازم |
| AI-009 | Face Verification | مقایسه محدود تصویر چهره در مسیر Admin | PARTIAL | P1 | consent، upload limits در interceptor، Python auth و runtime؛ چهره‌سنجی به‌تنهایی liveness/identity proof نیست |
| AI-010 | Moderation | ایمنی پیام قبل از ارسال | PARTIAL | P0 | contract severity/action، sender/receiver mapping، medium acknowledgement، high/critical و fail-closed در consumer path |
| AI-011 | SEO Forecast | پیش‌بینی ترافیک برای Admin | PARTIAL | P2 | Nest GET /api/forecast با Python POST /predict/traffic mismatch؛ fallback ثابت 10٪ ممنوع |
| AI-012 | SEO Recommender | پیشنهاد محتوا برای Admin | PARTIAL | P2 | callsite آموزش، provenance، مدل آموزش‌ندیده، null/failure و persistence |
| AI-013 | AEO Tracker | بررسی حضور برند در پاسخ AI | PARTIAL | P2 | URL/env، DTO/limits، history و provider provenance |
| AI-014 | Campaign Uplift | برآورد اثر کمپین | SOURCE GAP | P2 | سرویس موجود ولی callsite محصول و آزمایش control/treatment معتبر اثبات نشده |
| AI-015 | Backlink Quality | کیفیت دامنه‌های ارجاع‌دهنده | SOURCE GAP | P2 | توابع محاسبه وجود دارند؛ Admin مسیر محاسبه واقعی/داده معتبر ندارد |
| AI-016 | Support Sentiment | طبقه‌بندی/اولویت/احساس تیکت | PARTIAL | P1 | TicketController و processor به /api/analyze وصل‌اند؛ خطاها، auto-response و Admin review/audit کامل نیست |
| AI-017 | Monetization | پیشنهاد تجاری محدود و قابل کنترل | PARTIAL | P1 | Feed PromotionEngine واقعی؛ مدل آموزش‌ندیده/heuristic و empty features باید صریح و محدود باشند |
| AI-018 | Revenue Attribution/LTV | گزارش و تحلیل درآمد کسب‌وکار | PARTIAL | P0 | paid payment و currency separation موجود؛ refund/chargeback، training، missing features و snapshot جنسیت/منبع ناقص |
| AI-019 | AI Ops | پایش سرویس‌های AI در Admin | PARTIAL | P0 | overview موجود؛ Python endpoint auth، Admin error/null behavior، model quality/drift/LLM cost و lifecycle ناقص |
| AI-020 | Qdrant Retrieval | بازیابی برداری در Matching | PASS محدود | P0 | شواهد قبلی حفظ؛ بدون تغییر مرتبط تکرار نشود |
| AI-021 | Revenue Feature Provenance | منشأ/وضعیت ویژگی‌های مدل درآمد | PASS محدود | P0 | شواهد قبلی حفظ؛ missing باید missing بماند، نه صفر ساختگی |
| AI-022 | Explainable Matching | فهمیدن دلیل پیشنهاد توسط کاربر | OPEN | P0 | SuggestionsList فعلی دلیل را نشان نمی‌دهد؛ API و UI حداکثر ۳ دلیل مستند به داده مجاز؛ بدون سیگنال تجاری/حساس |
| AI-023 | Self Profile Analyzer | شناخت خود و بهبود معرفی | OPEN | P0 | تحلیل متن فارسی، ۲–۳ نکته با شاهد، rewrite اختیاری بدون جعل، consent و insufficient-data |
| AI-024 | Other Profile Understanding | شناخت مجاز دیگران | OPEN | P1 | خلاصه فقط از فیلدهای عمومی/قابل نمایش؛ منبع گزاره؛ بدون پیام خصوصی یا استنباط حساس |
| AI-025 | Conversation Copilot پیشرفته | ادامه هدفمند گفتگو | PARTIAL | P1 | Icebreaker/Suggest Reply موجود؛ summary، open question و next topic کامل نیست؛ ارسال خودکار ممنوع |
| AI-026 | Compatibility Explainer | مقایسه شباهت‌ها/تفاوت‌ها و موضوعات قابل گفتگو میان دو پروفایل | OPEN | P1 | مستقل از AI-022؛ فقط داده مجاز/قابل نمایش، شواهد هر گزاره و عدم استنباط حساس |
| AI-027 | Profile Completeness Intelligence | تشخیص بخش‌های ناقص پروفایل و پیشنهاد تکمیل اختیاری | OPEN | P1 | مصرف‌کننده Mobile، معیار completeness، عدم فشار به افشای داده حساس و حالت داده ناکافی |
| AI-028 | Message Rewrite / Polite Rewrite | بازنویسی اختیاری پیام با حفظ معنا؛ composer و moderation correction | OPEN | P1 | دو consumer test مستقل؛ عدم ساخت واقعیت؛ بازنویسی راه دور زدن high/critical نیست |
| AI-029 | AI Ticket Reply | پیش‌نویس پاسخ برای اپراتور پشتیبانی | OPEN | P1 | تأیید انسانی، audit، عدم ارسال خودکار و رفتار خطا |
| AI-030 | Ticket Confidence & Provenance | confidence قابل تفسیر و منشأ تحلیل تیکت | OPEN | P1 | calibration/provenance/version/insufficient data؛ confidence کاذب نمایش داده نشود |
| AI-031 | Ticket Analytics | تحلیل تجمیعی تیکت برای Admin | OPEN | P1 | تعریف شاخص، بازه زمانی، تطبیق با Ticket records و حداقل‌سازی داده شخصی |
| AI-032 | Model Lifecycle / Drift / Rollback | مدیریت نسخه، پایش drift و بازگشت مدل | OPEN | P2 | registry، ارزیابی قبل انتشار، rollout، drift alert و rollback ممیزی‌پذیر |
| AI-033 | Mobile Feedback Widget | ثبت بازخورد کاربر نسبت به خروجی AI | OPEN | P1 | consent، ارتباط feedback با model/output version و جلوگیری از جمع‌آوری داده غیرضروری |
| AI-034 | Pricing / Conversion Experiments | آزمایش کنترل‌شده قیمت/تبدیل | OPEN | P2 | control/treatment، واحد پول، actual conversion و عدم mutation مالی واقعی |
| AI-035 | Recommendation Diversity | کاهش تکرار و افزایش تنوع پیشنهاد بدون افت قیود سخت | PARTIAL | P1 | MMR ordering در ID-019 شاهد محدود دارد؛ معیار تنوع، تکرار و consumer acceptance مستقل لازم است |
| AI-036 | Secure AI Service Configuration | پیکربندی امن و قابل ممیزی سرویس‌های AI در Admin | OPEN | P1 | AI Pack Control Center در سورس وجود دارد، اما تست پذیرش مستقل برای role/permission، secret isolation، validation، audit و rollback ثبت نشده |

**تعداد AI-001..021:** 2 PASS، 11 PARTIAL، 4 SOURCE GAP، 4 OPEN.
**وضعیت AI-001..025:** 2 PASS، 12 PARTIAL، 4 SOURCE GAP، 7 OPEN.
**وضعیت افزوده AI-026..036:** 0 PASS جدید؛ 9 OPEN و 2 PARTIAL (AI-035/036 بر پایه شواهد محدود MMR و AI Pack Control Center؛ بدون تست جدید).
**Audience Intelligence:** AUD-001..005 همگی OPEN؛ این شناسه‌ها در شمارش AI-001..036 وارد نمی‌شوند.
AI-020 و AI-021 دوباره اجرا نمی‌شوند مگر تغییر مرتبط رخ دهد.
AI-022 (Why Recommended) با AI-026 (Compatibility Explainer) یکی نیست. Profile Rewriter زیرقابلیت AI-023، Training Pipeline زیرقابلیت AI-007 و Message Rewrite با دو consumer test زیر AI-028 ثبت شده‌اند.
برای تعریف کامل 36 قابلیت AI و پنج جریان Audience Intelligence به AI_INVENTORY_MATRIX.md رجوع شود؛ Inventory هیچ شواهد PASS جدیدی ایجاد نمی‌کند.

### 5.2 ارزیابی هدف ۱۷ جزء/میکروسرویس

| Pack / جزء | هدف مورد انتظار | مصرف‌کننده/وضعیت | تصمیم انتشار اول |
|---|---|---|---|
| Matching — ml_service | ranking و candidate matching | Nest AI service؛ قرارداد mismatch دارد | P0 فقط مسیر فعال Recommendation |
| Matching — Redis vector storage | cache/retrieval سریع | زیرساختی؛ باید با Qdrant تفکیک شود | P0 readiness اگر در مسیر فعال است |
| Matching — embedded_ai | embedding و similarity متن | مسیر contract باید ثابت شود | P0 برای مسیر فعال embedding |
| Matching — personality | شناخت محدود خود | OCEAN mobile با consent؛ sentiment/emotion endpoint gap | P0 برای امنیت و محدودیت OCEAN |
| Matching — ai_assistant | advice/chat/icebreaker | Advice و chat متصل؛ Profile Analyzer یکپارچه نیست | Advice P0؛ قابلیت‌های جدید در AI-023/025 |
| Safety — ai_moderation | تصمیم ایمنی متن | Message send/edit واقعی آن را مصرف می‌کند | P0 |
| Safety — ai_image | NSFW/EXIF/quality/face | مسیر Worker و endpointها نیازمند یکپارچه‌سازی | P0 برای هر قابلیت تصویر فعال |
| Safety — ai_verification | face comparison | مسیر admin reverify | P1؛ ادعای احراز هویت/زندگی نکن |
| Safety — safety_embedded_ai | embedding برای moderation | وابسته به moderation | P0 فقط اگر در مسیر فعال moderation است |
| Revenue — ai_monetization | promotion/offer score | Feed PromotionEngine واقعی؛ model readiness محدود | P1 با fallback شفاف |
| Revenue — ai_revenue | LTV prediction | داده و training ناقص | گزارش واقعی درآمد مستقل از ML؛ prediction P1 |
| Revenue — ai_uplift | campaign causal uplift | SOURCE GAP | P2 |
| Revenue — ai_feedback | feedback/training | queue contract mismatch | P1؛ consent و provenance |
| SEO — ai_seo | traffic forecast/audit | Nest/Python mismatch | P2 |
| SEO — ai_seo_recommender | content recommendations | endpointها موجود؛ training callsite/provenance ناقص | P2 |
| SEO — aeo_tracker | AI answer mentions | مسیر Admin ناقص از نظر runtime/history | P2 |
| SEO — ai_backlink_quality | trust/topic score | product/admin callsite اثبات نشده | P2 |

### 5.3 یافته‌های سورس main که مستقیماً روی کار اثر می‌گذارند

| مخزن/فایل | یافته مشاهده‌شده | کار لازم |
|---|---|---|
| Backend src/ai/ai.controller.ts | @Controller('ai') در فایل بررسی‌شده Guard محلی ندارد؛ recommend/embed/compare/predict/train فعال‌اند | JWT/role/DTO و ownership برای مسیرهای مصرف‌شده؛ train فقط Admin عملیاتی |
| Backend src/ai/ai.service.ts | Nest به /recommend و /embed و /compare و /predict می‌رود؛ Python ml_service router زیر /api است؛ fallback recommendation امتیاز ثابت 0.5 می‌دهد | contract واقعی و خطای آشکار؛ fallback ثابت به‌عنوان ranking نمایش داده نشود |
| Backend python-ai/services/ml_service/app.py | matching router با prefix /api ثبت شده؛ health جداست | مسیرهای فعال Nest با router واقعی تطبیق داده شوند |
| Backend src/personality/personality.controller.ts | consent/OCEAN با JWT؛ sentiment/emotion بدون Guard در فایل بررسی‌شده | محافظت endpoint و DTO؛ تست عدم دسترسی ناشناس |
| Mobile TextPersonalityAnalysisCard.tsx | disclosure، consent، revoke و محدودیت غیرکالیبره OCEAN نمایش داده می‌شود | حفظ متن disclosure؛ test revoke/delete و matching exclusion |
| Backend src/ai-image/ai-image.processor.ts | Worker به /image/analyze می‌رود؛ quality_score log می‌شود؛ persistence نتیجه دیده نشد | ذخیره وضعیت/result و خطا؛ contract خروجی |
| Python ai_image/app.py | NSFW/EXIF در /image/upload است؛ /image/analyze quality/faces می‌دهد؛ status endpoint stub است | مسیر Worker باید واقعاً از کنترل‌های لازم عبور کند |
| Mobile src/components/user/SuggestionsList.tsx | کارت پیشنهاد دلیل سازگاری را نشان نمی‌دهد | AI-022 API/DTO/UI |
| Mobile ChatScreen.tsx + consent helper | رضایت بیرونی برای پیشنهاد پاسخ؛ متن پیشنهادی draft-only | تست cancel/confirm و عدم ارسال خودکار |
| Backend src/ai-support/processors/ai-support.processor.ts | /api/analyze را مصرف و نتیجه را در Ticket ذخیره می‌کند؛ خطا log می‌شود | durable failure state و مسیر Admin/انسان |
| Admin apps/server/src/ai-ops/services/ai-ops.service.ts | خطای upstream به null تبدیل می‌شود | unknown/unavailable از healthy/empty جدا شود |
| Backend src/admin-api/controllers/revenue/admin-api-revenue.controller.ts | Revenue API با AdminApiGuard؛ ارزهای IRT/USDT/BTC/USD و paid payment filters | حفظ endpointها؛ data reconciliation و currency/unit tests |

### 5.4 Revenue endpoint inventory — حذف ممنوع

Backend/Admin باید حداقل مسیرهای زیر را حفظ و قبل/بعد هر تغییر diff کند:

monthly، historical، forecast، anomalies، strategic-decisions، ltv-by-source، mrr، by-product، by-gender، arppu، cohort، funnel، churn، concentration، forecast-accuracy و overview/backward compatibility.

قواعد گزارش:
- پرداخت موفق، خرید محصول تحویل‌شده، deposit و debit کیف پول جدا؛
- ارزها و واحد پایه جدا؛
- gender شامل female/male/unknown؛ تاریخچه جنسیت فقط با snapshot معتبر؛
- تعداد خرید، مبلغ و پرداخت‌کننده یکتا از payment/order واقعی؛
- refund/chargeback در net revenue لحاظ شود یا صریحاً خارج از گزارش اعلام شود؛
- MRR/ARR بدون subscription record معتبر null/unavailable؛
- پیش‌بینی ML هرگز جایگزین actual revenue نشود.

### 5.5 Audience Intelligence — AUD-001..AUD-005

| ID | جریان | وضعیت | مصرف‌کننده/شکاف و حداقل معیار |
|---|---|---|---|
| AUD-001 | Profile Completion Intelligence | OPEN | Admin؛ نرخ تکمیل مرحله‌ای با denominator روشن و بدون نمایش فردی |
| AUD-002 | Funnel & Drop-off Intelligence | OPEN | Admin؛ قیف رفتاری جدا از Revenue funnel، cohort حداقلی و بازه زمانی |
| AUD-003 | Interaction Outcome Intelligence | OPEN | Admin؛ فقط metadata/رویداد مجاز، بدون تحلیل پنهانی محتوای پیام خصوصی |
| AUD-004 | Feature Adoption & Engagement | OPEN | Admin؛ event definition، deduplication و retention قابل بازتولید |
| AUD-005 | Purchase Audience Intelligence | OPEN | Admin؛ خرید موفق واقعی، جنسیت unknown در نبود داده معتبر، ارز جدا و prediction مستقل |

**قانون مشترک AUD:** داده تجمیعی/ناشناس، حداقل اندازه گروه، جلوگیری از بازشناسایی و عدم تحلیل پنهانی پیام خصوصی الزامی است. جزئیات Inventory در AI_INVENTORY_MATRIX.md ثبت شده است.

## 6. QA-05 — Admin & Release

| ID | دامنه | آخرین وضعیت | شواهد/مانده |
|---|---|---|---|
| ADM-001 | Admin authentication | PARTIAL | 13/13 auth regression و 20/20 security/JWT suites؛ inactive-account و hardcoded secret remediation ثبت شده؛ HTTP/Passport/browser/session/revocation/deploy باقی |
| ADM-002 | Roles/permissions | PARTIAL | Referrals mutation permission: 15/15؛ کل role/access matrix و HTTP runtime باقی |
| ADM-003 | Admin users | PARTIAL | Service+Controller: 8/8؛ response allowlist؛ UI/search/HTTP باقی |
| ADM-004 | Safety reports | PARTIAL | Panel 11/11؛ backend actor domain، unblock semantics، rejection audit و DB باقی |
| ADM-005 | Risk dashboard | PARTIAL | collector 8/8؛ zero-default remediation؛ live DB/upstream/dashboard باقی |
| ADM-006 | Revenue dashboard | PARTIAL | Revenue guard 10/10؛ real data/HTTP/DB/deployed باقی |
| ADM-007 | SEO Studio | PARTIAL | guard/controller 20/20؛ provider/runtime/data provenance باقی |
| ADM-008 | Debug/Health | PARTIAL | Admin 15/15 و Backend 5/5؛ typecheck؛ deployed config/runtime باقی |
| ADM-009 | Backend connectivity | PARTIAL | config/client 5/5 و SEO summary/client 7/7؛ live network/DB/API key باقی |
| ADM-010 | Redis/Qdrant connectivity | PARTIAL | 7/7 mocked؛ cleanup failure now down؛ live Redis/Qdrant باقی |
| ADM-011 | APK provenance | PASS محدود | Workflow run 44708317969؛ source checkout و SOURCE_COMMIT برابر 06d96845ff993ae6f35a6d95adec12ff50550043؛ APK checksums ثبت‌شده |
| ADM-012 | APK signature | PASS | apksigner/certificate evidence ثبت‌شده |
| ADM-013 | Physical install | PASS | نصب فیزیکی ARM64 ثبت‌شده |
| ADM-014 | Launch | PASS | اجرای اولیه ثبت‌شده؛ نسخه/رفتار کامل runtime جداست |
| ADM-015 | Physical phone backend connectivity | PARTIAL | اتصال گوشی فیزیکی به Backend کامل اثبات نشده |
| ADM-016 | Emulator/core flows | PARTIAL | login/profile/images/interactions مشاهده شده؛ messaging false-positive moderation مانع بوده |
| ADM-017 | Release traceability/worktrees | PARTIAL | worktreeهای محلی تغییرات commit‌نشده داشتند؛ mapping دقیق local source→artifact→deployment لازم |

## 7. حداقل ترتیب اجرا و گیت هر مرحله

| ترتیب | اقدام | حداقل شواهد | PASS و عبور |
|---|---|---|---|
| 1 | امنیت AI APIs | unauthenticated/role/owner/DTO tests | مسیرهای فعال غیرمجاز 401/403؛ train محدود؛ owner از JWT |
| 2 | Matching + explanation | Nest/Python contract، 384-dim، ranking invariant، Mobile consumer | پیشنهاد قابل فهم و حداکثر ۳ دلیل واقعی در کارت |
| 3 | Self insight | consent/revoke، Persian fixture، evidence/rewrite، insufficient data | نتیجه مستند و بدون جعل؛ OCEAN خارج Matching |
| 4 | Moderation + chat | low/medium/high/critical/unavailable و cancel/confirm/send | fail-closed، بدون bypass، draft-only |
| 5 | Image | upload limits، NSFW/EXIF، ownership، worker result persistence، visibility | نتیجه قابل بازیابی؛ تصویر نامجاز/در انتظار منتشر نشود |
| 6 | Revenue/Admin AI Ops | endpoint inventory diff، synthetic payments/currencies/gender، access/error | تمام endpointها حفظ؛ actual جدا از prediction؛ unavailable آشکار |
| 7 | Release gate | PAY-015، PAY-019/020، APK SHA/signature، physical phone، rollback | همه P0 و گیت‌های مالی/انتشار PASS؛ P1/P2 غیرفعال/غیرتبلیغی |

## 8. قواعد توقف و عدم تکرار

- AI-020 و AI-021 PASS تاریخی‌اند؛ بدون تغییر مرتبط تکرار نشوند.
- تست مشترک Relation Status (8/8) تکرار نشود مگر تغییر dependency.
- PASSهای QA-01/02/03/05 فقط با تغییر مرتبط یا شواهد ناکافی تکرار شوند.
- PASS Unit/Mock به HTTP/DB/Runtime ارتقا داده نشود.
- QA-04 assessment تاریخی AI-001..021 بسته شده؛ فقط شکاف‌های P0 و هدف‌های جدید محصولی باز شوند.
- قابلیت P1/P2 که آماده نیست در UI/تبلیغات فعال نباشد.
- هدف انتشار سریع، بستن P0 و توقف است؛ نه تکمیل همه قابلیت‌های داخلی و نه پوشش ۱۰۰٪.
