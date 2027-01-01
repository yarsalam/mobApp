# ماتریس موجودی محصولی و شکاف‌های AI یارسلام

نسخه: 2026-12-17 (افزوده تکمیلی؛ سوابق قبلی حفظ شده)
وضعیت: Inventory اجرایی — Draft / بدون مجوز انتشار
مخزن مرجع اسناد: yarsalam/mobApp — شاخه `docs/release-qa-execution-2026-12-09`
مخازن محصول بررسی‌شده: yarsalam/mobApp، yarsalam/mobile، yarsalam/admin-panel
مبنای سورس: Backend `578c06bef0f6956f390b9238419958d1dc723562`؛ Mobile `2574034d3f9d1af65609f962db4afc64a9c01507`؛ Admin `58910452bcbf618eb4da60454672e285f348d5b8`
مرجع شواهد تست: ASNAD(2).txt و RELEASE_QA_ACCEPTANCE_LEDGER_2026-12-01.md تا 2026-12-08

> این سند موجودی محصولی و نگاشت قابلیت‌هاست، نه گزارش تست جدید. «کد/مسیر مشاهده‌شده» به معنی تکمیل، صحت عملکرد یا آمادگی انتشار نیست. «مصرف‌کننده اثبات‌شده» فقط وقتی ثبت می‌شود که مسیر فراخوانی در سورس/شواهد موجود باشد. هیچ وضعیت QA صرفاً به‌دلیل درج در Inventory ارتقا نمی‌یابد.

## 1. روش خواندن وضعیت‌ها

| بُعد | معنی |
|---|---|
| پیاده‌سازی | کد یا مسیر جزئی مشاهده‌شده؛ کد پایه با هدف ناقص؛ یا قابلیت کامل در بررسی سورس اثبات نشده |
| مصرف‌کننده | Backend، Mobile یا Admin که مسیر مصرف آن در سورس/شواهد دیده شده؛ «اثبات نشده» یعنی هنوز callsite و خروجی محصولی کامل نیست |
| QA | وضعیت موجود در Coverage Matrix؛ برای شناسه‌های جدید OPEN تا اجرای تست پذیرش مستقل |
| اولویت | P0 مانع انتشار؛ P1 قابلیت توسعه‌ای/Feature Flag؛ P2 پس از انتشار |
| معیار تکمیل | خروجی قابل مشاهده + مصرف‌کننده + قرارداد + امنیت/رضایت + رفتار خطا + شواهد متناسب با ادعای PASS |

## 2. موجودی قابلیت‌های AI-001..AI-036

| شناسه | قابلیت/جریان | Pack | مصرف‌کننده محصولی | وضعیت پیاده‌سازی/اتصال مشاهده‌شده | QA | اولویت | شکاف اصلی / معیار پایان |
|---|---|---|---|---|---|---|---|
| AI-001 | Recommendation | Matching | Backend → Mobile Suggestions | مسیر پایه موجود؛ صحت retrieval، قیود پیش از ranking، داده ناقص، وزن‌دهی پویا و کیفیت رتبه‌بندی زوجی نیازمند تکمیل است | OPEN | P0 | تکمیل قرارداد Nest/Python و fallback؛ اعمال قیود سخت پیش از retrieval/ranking؛ ترجیحات مثبت/منفی دوطرفه؛ حذف مؤلفه فاقد داده و بازتنظیم وزن؛ صلاحیت Personality زوجی پیش از اثرگذاری در retrieval و scoring؛ Geo بدون sentinel؛ جداسازی سیگنال تجاری؛ اعتبار cache/Qdrant؛ تنوع و آزمون مصرف‌کننده واقعی؛ Package 1: مسیر Suggestions تا Retrieval→RevenueScorer→MMR→enrichment بررسی شد؛ 4 suite/16 test PASS در Unit/Mock و service orchestration، اما HTTP/DB/live Redis-Qdrant و missing-feature policy هنوز باز است؛ وضعیت OPEN حفظ شود |
| AI-002 | Embedding | Matching | Backend → Python → `VectorSearchService.findSemanticUsers` | PASS — پذیرش محدود: زنجیرهٔ زنده NestJS `/ai/embed` → ML `/api/embed` → Embedded AI `/embed`؛ JWT و کلیدهای سرویس؛ بردار 384تایی finite؛ metadata مدل `minilm-local-v1`؛ timeout، خطا و Trace ID؛ تست‌های HTTP DTO و محافظت endpoint Refresh؛ فیلتر دقیق نسخه/ابعاد در بازیابی معنایی؛ سیاست بردارهای قدیمی و Refresh تدریجی بررسی و تست شد | PASS — bounded scope | P0 | کیفیت end-to-end رتبه‌بندی Matching، backfill تضمین‌شدهٔ همهٔ کاربران و آمادگی انتشار Production در این پذیرش ادعا نمی‌شود؛ AI-001 مستقل باقی می‌ماند |
| AI-003 | Similarity | Matching | مصرف‌کننده نهایی اثبات نشده | مسیر/قرارداد کامل در source review اثبات نشده | SOURCE GAP | P1 | مسیر واقعی، مالکیت داده و خروجی قابل مصرف |
| AI-004 | Personality/OCEAN | Matching | Backend + Mobile | رضایت مستقل منابع متن و پرسشنامه و اثر مستقل آن‌ها بر پیشنهادها پیاده‌سازی شده؛ تست زنده Mobile تأیید کرده پس از لغو یک منبع، پیشنهادها فقط از منبعِ دارای رضایت فعال استفاده می‌کنند. بسته ۵ در دامنه محصولی PASS با محدودیت فنی ثبت‌شده است | OPEN — بسته ۵: PASS محدود؛ وضعیت کلی AI-004 همچنان OPEN برای دامنه‌های فنی مستقل | P0 | ریسک‌های خارج از پذیرش بسته ۵: اثبات پاک‌سازی فیزیکی Redis/Qdrant؛ آزمون Race/TOCTOU میان Refresh و Revocation؛ اعتبارسنجی مستقل Tier-C برای BFI-29 (بدون ادعای علمی؛ پذیرش محصولی طبق معیار مصوب مالک محصول)؛ سایر پذیرش‌های کلی AI-004 |
| AI-005 | Assistant Analysis | Matching | مصرف‌کننده یکپارچه اثبات نشده | کد/endpoint پایه؛ اتصال واقعی AssistantClientService اثبات نشده | SOURCE GAP | P1 | callsite، خروجی، provenance و مسیر بازگشت |
| AI-006 | Assistant Advice/Chat | Matching | Backend + Mobile | مسیر Advice و chat مشاهده شده؛ کیفیت/تاریخچه/runtime محدود | PARTIAL | P0 | منبع داده، پاسخ قابل اعتماد، خطا و مسیر مصرف واقعی |
| AI-007 | Feedback/Learning | Revenue / Learning | Backend queue/training | live Mobile→Backend→Python training ثبت شد؛ ۱۰ رکورد provenance-complete در Candidate وارد و ۶ رکورد فاقد provenance حذف شدند؛ ارزیابی با داده فعلی صریحاً ناکافی و Promotion مسدود است | PARTIAL | P1 | رسیدن به حداقل ۵۰ رکورد provenance-complete و عبور ارزیابی holdout؛ تا آن زمان هیچ Promotion |
| AI-008 | Image Analysis | Safety | Backend Worker + Python | مسیر آپلود تا نمایش مجاز، کنترل NSFW/EXIF در Worker، ownership و failure-state پذیرفته شده | PASS | P0 | بسته شد؛ شواهد در الحاقیه پذیرش بسته ۷ |
| AI-009 | Face Verification | Safety | Admin reverify | رضایت، محدودیت‌ها، انتساب امن و بازبینی ادمین بر اساس معیارهای بسته پذیرفته شده | PASS | P1 | بسته شد؛ شواهد در الحاقیه پذیرش بسته ۷ |
| AI-010 | Moderation | Safety | Backend message send + Mobile | قرارداد moderation، fail-closed، severity و مسیرهای مصرف طبق معیارهای بسته پذیرفته شده | PASS | P0 | بسته شد؛ شواهد در الحاقیه پذیرش بسته ۷ |
| AI-011 | SEO Forecast | SEO | Admin + Backend/Python | مسیرهای Nest/Python ناسازگار گزارش شده | PARTIAL | P2 | قرارداد فعال، provenance، عدم fallback ساختگی |
| AI-012 | SEO Recommender | SEO | Admin | endpoint/اجزای پایه موجود؛ training/callsite/persistence ناقص | PARTIAL | P2 | داده ورودی، مدل آموزش‌دیده، پیشنهاد قابل اقدام و خطای صادقانه |
| AI-013 | AEO Tracker | SEO | Admin | اجزای پایه موجود؛ history/provider/runtime ناقص | PARTIAL | P2 | منبع، تاریخچه، provenance و نتیجه قابل مشاهده |
| AI-014 | Campaign Uplift | Revenue / SEO | مصرف‌کننده محصولی اثبات نشده | سرویس پایه مشاهده شده؛ آزمایش معتبر و callsite اثبات نشده | SOURCE GAP | P2 | control/treatment، حجم نمونه، اثر علّی و مصرف‌کننده |
| AI-015 | Backlink Quality | SEO | Admin callsite اثبات نشده | توابع پایه مشاهده شده؛ مسیر محصولی/داده معتبر اثبات نشده | SOURCE GAP | P2 | ورودی معتبر، provenance و نمایش نتیجه |
| AI-016 | Support Sentiment | Support | Backend Ticket pipeline | TicketController/processor و ذخیره فیلدهای تحلیل مشاهده شده | PARTIAL | P1 | خطای پایدار، confidence provenance، human review و Admin flow |
| AI-017 | Monetization | Revenue | Backend Feed PromotionEngine + Admin | جداسازی امتیاز compatibility از سیگنال‌های تجاری حفظ شده و تست‌های ضدنشت وجود دارد؛ مسیر Admin product/experiments اکنون FeatureService واقعی را مصرف می‌کند و خطای dependency را آشکار می‌کند | PARTIAL | P1 | provenance و کیفیت مدل آموزش‌دیده، ثبت بازخورد مبتنی بر رخداد واقعی، ارزیابی runtime و حذف ورودی‌های آزمایشی hardcoded در صفحه Growth Monetization |
| AI-018 | Revenue Attribution/LTV | Revenue | Backend + Admin Revenue | منبع جذب نامشخص به‌صورت unknown حفظ می‌شود؛ paid-only و تفکیک ارز برقرار است؛ cohort از رخدادهای خرید تجاری تکمیل‌شده محاسبه و برای سن cohort سانسور می‌شود | PARTIAL | P0 | refund/chargeback به‌علت نبود قرارداد مالی؛ تکمیل feature coverage، training/persistence مدل LTV و تطبیق runtime با پرداخت واقعی |
| AI-019 | AI Ops | Operations | Admin AI Ops | داشبورد و کنترل Packها موجود؛ null/error و کیفیت مدل ناقص | PARTIAL | P0 | unavailable از healthy جدا؛ دسترسی خصوصی و صحت وضعیت |
| AI-020 | Qdrant Retrieval | Matching | Backend Matching | شواهد تاریخی PASS محدود | PASS محدود | P0 | همان دامنه PASS حفظ؛ بدون تغییر مرتبط تکرار نشود |
| AI-021 | Revenue Feature Provenance | Revenue | Backend Revenue ML | شواهد تاریخی PASS محدود؛ جداسازی کامل همه ویژگی‌های تجاری از سازگاری اجتماعی اثبات نشده است | PASS محدود | P0 | همان دامنه PASS تاریخی حفظ شود؛ دامنه PASS بدون شواهد جدید گسترش نیابد؛ منشأ و کیفیت ویژگی‌ها؛ تفکیک missing از zero؛ آزمون عدم تغییر compatibility و ترتیب پیشنهاد با تغییر مستقل داده خرید/درآمد |
| AI-022 | Why Recommended / Explainable Recommendation | Matching | Backend API → Mobile Suggestions card | امتیازها/اجزای امتیاز در Backend؛ دلیل انسانی و توضیح وضعیت Personality در کارت Mobile اثبات نشده است | OPEN | P0 | حداکثر ۳ دلیل واقعی و مستند به شواهد مجاز همان خروجی ranking؛ بدون دلیل‌سازی در نبود شواهد؛ توضیح روشن لحاظ‌نشدن Personality به علت عدم رضایت، نبود ارزیابی یا ناکافی/نامعتبر بودن داده؛ بدون نمایش داده حساس، تجاری یا امتیاز داخلی مدل؛ تطبیق قرارداد Backend و مصرف‌کننده Mobile |
| AI-023 | Self Profile Analyzer | Matching / Self-Presentation | Mobile + Backend AI Assistant | مسیرهای تحلیل/Advice موجود؛ Analyzer محصولی کامل اثبات نشده | OPEN | P0 | تحلیل فارسی با ۲–۳ شاهد، داده ناکافی، رضایت؛ Profile Rewriter زیرقابلیت همین ID است |
| AI-024 | Other Profile Understanding | Matching / Profile | Mobile + Backend | فیلدهای عمومی پروفایل نمایش داده می‌شوند؛ خلاصه AI مستقل اثبات نشده | OPEN | P1 | فقط داده مجاز/نمایشی، منبع هر گزاره، بدون پیام خصوصی/استنباط حساس |
| AI-025 | Conversation Copilot پیشرفته | Matching / Conversation | Mobile Chat + Backend Assistant | Icebreaker/Suggest Reply با رضایت و draft-only؛ summary/next topic کامل نیست | PARTIAL | P1 | summary، open question، next topic؛ عدم ارسال خودکار |
| AI-026 | Compatibility Explainer | Matching | Mobile profile comparison / suggestion detail | قابلیت محصولی مستقل از Why Recommended در سورس/مصرف‌کننده اثبات نشده | OPEN | P1 | شباهت/تفاوت و موضوعات قابل گفتگو با شواهد؛ این شناسه جایگزین AI-022 نیست |
| AI-027 | Profile Completeness Intelligence | Self-Presentation | Mobile profile + Backend | قابلیت مستقل و معیار تکمیل هوشمند در source review اثبات نشده | OPEN | P1 | شکاف اطلاعاتی قابل اقدام، بدون فشار به افشای داده حساس |
| AI-028 | Message Rewrite / Polite Rewrite | Safety / Conversation | Mobile composer + Moderation correction flow | محل مصرف در چت وجود دارد؛ اتصال/مصرف دوم در Moderation و پذیرش مستقل آن هنوز اثبات نشده | PARTIAL | P2 | یک قابلیت بازنویسی با دو consumer test: نگارش عادی و اصلاح پیام medium؛ حفظ معنا، بدون دور زدن high/critical |
| AI-029 | AI Ticket Reply | Support | Backend Ticket | Worker در حالت امن پیام واقعی AI را در تیکت ثبت می‌کند؛ موارد حساس یا نیازمند بررسی به اپراتور ارجاع می‌شوند | OPEN | P1 | ثبت پاسخ قابل مشاهده، جلوگیری از پاسخ تکراری و ارجاع موارد نیازمند بررسی انسانی |
| AI-030 | Ticket Confidence & Provenance | Support | Backend Ticket + Admin | confidence field در pipeline ذخیره می‌شود؛ calibration/provenance/نمایش قابل تفسیر اثبات نشده | OPEN | P1 | معنای confidence، نسخه مدل، کمبود داده و عدم نمایش confidence کاذب |
| AI-031 | Ticket Analytics | Support / Audience | Admin Support Analytics | داشبورد end-to-end متصل به داده تیکت و تعریف شاخص‌ها اثبات نشده | OPEN | P1 | شمارش قابل تطبیق، بازه زمانی، دسته/اولویت و حذف داده شخصی غیرضروری |
| AI-032 | Model Lifecycle / Drift / Rollback | AI Ops | Admin AI Ops + Backend model runtime | Feedback registry/versioning، drift و Admin rollback در محیط زنده تأیید؛ backup/volume حفظ شد؛ candidate gate به‌علت ارزیابی ناکافی Promotion را مسدود کرد؛ Uplift و ml_service lifecycle کامل اثبات نشده | PARTIAL | P2 | ارزیابی معتبر Feedback با داده کافی و تکمیل/اثبات lifecycle برای Uplift و ml_service |
| AI-033 | Mobile Feedback Widget | Feedback/Learning | Mobile + Backend Feedback | widget در Mobile به outputId/modelVersion متصل؛ ارسال زنده، ذخیره Backend و نمایش Inbox در Admin تأیید؛ تصمیم محصول: consent gate لازم نیست | PASS محدود | P1 | دامنه PASS محدود به ثبت/ردیابی بازخورد خروجی AI؛ کیفیت مدل یا ارزیابی آن را اثبات نمی‌کند |
| AI-034 | Pricing / Conversion Experiments | Revenue | Admin Revenue/Executive + Backend | Revenue analytics موجود؛ آزمایش قیمت/تبدیل مستقل اثبات نشده | OPEN | P2 | گروه کنترل، قیمت/واحد شفاف، عدم دستکاری مالی واقعی و تحلیل conversion واقعی |
| AI-035 | Recommendation Diversity | Matching | Backend ranking → Mobile Suggestions | MMR ordering در شواهد ID-019 وجود دارد؛ کیفیت تنوع واقعی و کنترل تکرار در چرخه‌های متوالی اثبات نشده است | PARTIAL | P1 | حفظ قیود سخت و relevance؛ سنجش تنوع واقعی نه صرفاً فاصله برداری؛ سنجش تکرار یک کاربر در چرخه‌های متوالی؛ اعمال سیاست تعامل برای موارد ردشده/نامناسب؛ ارزیابی lambda و توازن exploration/exploitation؛ آزمون چندچرخه‌ای روی خروجی مصرف‌کننده؛ 3 suite/12 test در VectorSearch/RevenueScorer/MMR به‌علاوه 1 suite/4 test orchestration، جمعاً 4 suite/16 test PASS؛ همه Unit/Mock یا service orchestration؛ تنوع چندچرخه‌ای و live acceptance باز؛ PARTIAL حفظ شود |
| AI-036 | Secure AI Service Configuration | AI Ops | Admin AI Pack Control Center + Backend | کنترل runtime/Pack در سورس مشاهده شده؛ تست پذیرش مستقل برای پیکربندی امن و audit ثبت نشده | OPEN | P1 | نقش/مجوز، allowlist، secret isolation، validation، audit و rollback تنظیمات |

## 3. Audience Intelligence — AUD-001..AUD-005

تمام خروجی‌ها باید تجمیعی و ناشناس باشند، حداقل اندازه گروه داشته باشند، از بازشناسایی افراد جلوگیری کنند و فقط از داده‌ای استفاده کنند که برای همان هدف مجاز است. محتوای پیام خصوصی برای تحلیل پنهانی جامعه مجاز نیست.

| شناسه | جریان | مصرف‌کننده هدف | پیاده‌سازی/اتصال مشاهده‌شده | QA | اولویت | معیار پذیرش |
|---|---|---|---|---|---|---|
| AUD-001 | Profile Completion Intelligence | Admin Audience dashboard | قابلیت محصولی end-to-end اثبات نشده؛ فقط قواعد پایه تکمیل پروفایل در QA-01 وجود دارد | OPEN | P1 | نرخ تکمیل به تفکیک مرحله/گروه مجاز، denominator روشن و بدون نمایش فردی |
| AUD-002 | Funnel & Drop-off Intelligence | Admin Executive/Audience | funnel Revenue endpoint با قیف رفتاری کاربر یکی نیست؛ اتصال audience اثبات نشده | OPEN | P1 | مراحل تعریف‌شده، cohort حداقلی، نرخ ریزش قابل بازتولید و بازه زمانی |
| AUD-003 | Interaction Outcome Intelligence | Admin Audience dashboard | تحلیل پیام خصوصی/نتیجه گفتگو به‌صورت مجاز و تجمیعی اثبات نشده | OPEN | P1 | فقط رویدادهای مجاز/metadata؛ بدون خواندن محتوای خصوصی؛ حداقل اندازه گروه |
| AUD-004 | Feature Adoption & Engagement | Admin Executive dashboard | endpointها/آمارهای عملیاتی پراکنده؛ نمای یکپارچه AI اثبات نشده | OPEN | P1 | استفاده از قابلیت، retention و تعامل با تعریف دقیق event و deduplication |
| AUD-005 | Purchase Audience Intelligence | Admin Revenue/Audience | by-product/by-gender و Revenue analytics موجود؛ تحلیل cohort تجمیعی مستقل اثبات نشده | OPEN | P1 | فقط خرید موفق واقعی؛ female/male/unknown فقط با داده معتبر؛ ارز جدا؛ prediction جدا از actual |

## 4. نگاشت زیرقابلیت‌ها؛ جلوگیری از دوباره‌شماری

| مورد ماتریس محصولی | شناسه مرجع | قاعده نگاشت |
|---|---|---|
| Profile Rewriter | AI-023 | زیرقابلیت AI-023؛ متن ورودی/خروجی و حفظ واقعیت assertion مستقل دارد، اما شناسه جدا نمی‌گیرد مگر محصول مستقل شود |
| Profile Completeness | AI-027 | جریان مستقل با معیار تکمیل و مصرف‌کننده جدا؛ با Analyzer یکی شمرده نمی‌شود |
| Message Rewrite و Polite Rewrite | AI-028 | یک قابلیت مشترک با دو محل مصرف و دو مجموعه تست مصرف‌کننده؛ دو سرویس/شناسه موازی نسازید |
| Training Pipeline | AI-007 | زیرساخت/زیرقابلیت Feedback/Learning؛ با AI-007 دوباره شمرده نشود؛ no consent gate per 2026-12-28 product decision؛ provenance و دسترسی محدود حفظ شود |
| AI-022 Why Recommended | AI-022 | توضیح علت نمایش یک پیشنهاد مشخص؛ به داده و سیگنال همان ranking مستند باشد |
| Compatibility Explainer | AI-026 | مقایسه شباهت/تفاوت دو پروفایل؛ محصول و معیار پذیرش جدا از Why Recommended |
| Ticket Reply / Confidence / Analytics | AI-029 / AI-030 / AI-031 | پاسخ خودکار در حالت امن؛ ارجاع موارد نیازمند بررسی به اپراتور؛ confidence/provenance و آمار تیکت به‌عنوان خروجی‌های جداگانه |
| Pricing / Conversion Experiments | AI-034 | از Monetization scoring و Campaign Uplift متمایز؛ کنترل/درمان و actual conversion لازم |

## 5. Pack inventory — ۱۷ جزء موجود و مرز آن‌ها

| Pack | جزء | هدف/مصرف‌کننده ثبت‌شده | وضعیت تصمیم |
|---|---|---|---|
| Matching | ml_service | ranking/candidate matching؛ Backend AI service | قرارداد و امنیت P0 |
| Matching | Redis vector storage | cache/vector storage؛ وابسته به مسیر واقعی | readiness فقط اگر فعال مصرف می‌شود |
| Matching | embedded_ai | embedding/similarity؛ Backend/Python | قرارداد فعال P0 |
| Matching | personality | OCEAN/sentiment/emotion؛ Backend/Mobile | consent/security P0 |
| Matching | ai_assistant | advice/chat/profile analysis؛ Backend/Mobile | Advice موجود؛ AI-023/025 شکاف |
| Safety | ai_moderation | متن پیام؛ Backend/Mobile | fail-closed P0 |
| Safety | ai_image | تحلیل تصویر؛ Worker/Python/Mobile | safety path و persistence P0 |
| Safety | ai_verification | face comparison؛ Admin | P1 و ادعای محدود |
| Safety | safety_embedded_ai | moderation embeddings؛ مسیر وابسته به moderation | فقط مسیر فعال P0 |
| Revenue | ai_monetization | promotion/offer scoring؛ Feed/Admin | P1؛ جداسازی از compatibility |
| Revenue | ai_revenue | LTV/revenue prediction؛ Admin | prediction جدا از actual |
| Revenue | ai_uplift | campaign causal uplift | P2؛ آزمایش معتبر |
| Revenue | ai_feedback | feedback/training | AI-007؛ consent/provenance |
| SEO | ai_seo | traffic forecast/audit؛ Admin | P2؛ contract |
| SEO | ai_seo_recommender | content recommendation؛ Admin | P2؛ training/callsite |
| SEO | aeo_tracker | AI answer mentions؛ Admin | P2؛ provider/history |
| SEO | ai_backlink_quality | backlink quality؛ Admin | P2؛ data/callsite |

## 6. قواعد تغییر Inventory

1. Inventory Coverage و Delivery/QA Readiness دو معیار جدا هستند؛ درصد Inventory هرگز درصد آمادگی انتشار نیست.
2. شناسه‌های AI-001..AI-036 و AUD-001..AUD-005 پایدارند؛ شناسه حذف/استفاده مجدد نمی‌شود. تغییر دامنه با تاریخچه و نگاشت ثبت می‌شود.
3. وضعیت‌های QA فقط از Coverage Matrix و شواهد Ledger می‌آیند؛ این سند شواهد تست جدید تولید نمی‌کند.
4. PASS تاریخی AI-020/021 و QA-01/02/03/05 دست‌نخورده می‌ماند؛ تست PASS فقط با تغییر مرتبط تکرار می‌شود.
5. هر قابلیت جدید باید هدف، consumer، خروجی، data lineage، consent/security، failure behavior، حداقل تست و معیار PASS داشته باشد.
6. قابلیت‌های OPEN/PARTIAL نباید به‌عنوان محصول آماده یا ادعای بازاریابی معرفی شوند؛ P1/P2 تا PASS پشت Feature Flag یا خارج از UI عمومی بمانند.
7. همه Revenue endpointهای موجود حفظ می‌شوند؛ تغییر آن‌ها نیازمند dependency review و تأیید مالک محصول است. Actual purchase/payment از deposit/debit و ML prediction جداست.
8. هیچ داده تولیدی/شخصی/مالی واقعی برای تست استفاده نمی‌شود؛ Audience Intelligence فقط تجمیعی، ناشناس و با حداقل اندازه گروه.

## 7. مرجع اسناد اجرایی

- پذیرش محصول، سیاست شواهد و Release Gate: `RELEASE_QA_SPECIFICATION.md`
- وضعیت شناسه‌ها و حداقل تست: `RELEASE_QA_COVERAGE_MATRIX_2026-12-01.md`
- تاریخچه append-only شواهد: `RELEASE_QA_ACCEPTANCE_LEDGER_2026-12-01.md`

---

<!-- AI-004 PACKAGE 1 — CONSENT EPOCH — 2026-12-15 -->
## AI-004 package progress — 2026-12-15

- **Package:** 1 — Text-analysis consent epoch and OCEAN assessment lifecycle.
- **Backend source:** `yarsalam/mobApp`, branch `ai-004/personality-matching`.
- **Verified commit:** `9d70d6c4ead05fb63829bf5b815fb7372862c2fd`.
- **Changed scope:** `src/personality/personality.service.ts` and `src/personality/personality.service.spec.ts`.
- **Implemented:** assessments are bound to `consentGrantedAt`; persistence checks the expected epoch under the user-row lock; replacing the latest assessment preserves the previous assessment in history; stale-epoch assessments are not exposed as current or eligible for text-source Matching; re-grant creates a distinct monotonically increasing epoch.
- **Evidence:** targeted PersonalityService Jest suite 17/17 PASS; backend TypeScript build check PASS; `git diff --check` PASS.
- **Boundary:** targeted Unit/Mock and build evidence only. Cache/Qdrant invalidation, sentiment/emotion read-path privacy, account-access behavior, deployed HTTP and production runtime are outside this package.
- **Disposition:** AI-004 remains OPEN. This progress note does not establish full AI-004 acceptance or release readiness.

<!-- AI-004-PACKAGE-2-ACCOUNT-ACCESS-2026-12-15 -->
## AI-004 — Package 2: Account Access — 2026-12-15

**Package status: implementation and Unit/Mock evidence recorded; HTTP/DB verification remains open. AI-004 overall status remains OPEN.**

Scope recorded:
- Ordinary user access requires `status === 'active'` and `isCompleted === true`.
- `admin_blocked`, `suspended`, `resigned`, null, unknown, and invalid account states are ineligible for ordinary login, Feed, discovery, and Matching.
- Incomplete registration continuation is restricted to the temporary registration flow; existing incomplete accounts must have `status === null` and `isCompleted === false`.
- Successful profile completion is the transition that activates the account.
- Admin access remains separate and subject to admin route, role, and permission controls.

Evidence commits:
- `7e537f2` — account access eligibility.
- `75766a8` — completed profile filtering and registration conflict handling.
- `ea1c1df` — strict registration state guards and registration Unit/Mock tests.

Verification:
- Registration account-access spec: 18/18 PASS.
- TypeScript build check: PASS.
- `git diff --check`: PASS.

**Not yet verified:** real HTTP behavior, real database persistence/atomicity, temporary-token route isolation in an HTTP environment, and production DB entity/migration behavior.


<!-- AI-004-PACKAGE-2-HTTP-MYSQL-2026-12-15 -->
### AI-004 Package 2 — Account Access: HTTP and MySQL evidence

- Backend repository: `yarsalam/mobApp`
- Branch: `ai-004/personality-matching`
- Acceptance-test commit: `87fb339` (`test(account): add HTTP and MySQL acceptance coverage`)
- HTTP acceptance: `src/auth/account-access.http.qa-01.acceptance.spec.ts` — 1 suite, 12/12 PASS.
- MySQL integration: `src/users/crud/user-crud.account-access.mysql.qa-01.integration.spec.ts` — 1 suite, 4/4 PASS against isolated MySQL 8.0.46.
- HTTP coverage includes ordinary versus temporary JWT route isolation, active/completed eligibility, rejection of incomplete/null/invalid/non-active account states, and state changes observed on subsequent requests.
- MySQL coverage includes atomic activation of a null-status incomplete account, rejection of invalid states, protection of server-owned fields, and concurrent completion where exactly one attempt succeeds.
- TypeScript build check and `git diff --check`: PASS.

**Evidence boundary:** MySQL integration invokes the production service against a real isolated MySQL instance, but uses a limited `EntitySchema` projection rather than the complete production User entity, relations, and migrations. This is bounded integration evidence, not full production-schema verification. No production DB or real user data was used.

**Disposition:** Package 2 has bounded Unit/Mock, HTTP, and MySQL integration evidence recorded. AI-004 remains OPEN; this does not establish production readiness or release approval.

<!-- AI-004-PERSONALITY-UNIT-24-2026-12-15 -->
### AI-004 Package — Personality service bounded verification — 2026-12-15

- Backend work branch: `ai-004/text-evidence-engine`.
- Test-fix commit: `7272f20` (`test(personality): use source-indexed evidence quote fixture`).
- Local verification reported by the developer after pulling that commit:
  - `personality.service.spec.ts`: PASS.
  - `bfi29-fa.config.spec.ts`: PASS.
  - `feature-store.service.spec.ts`: PASS.
  - Aggregate: **3 suites, 24/24 tests PASS**.
  - `npm run build` (`nest build`): PASS.
- The final failing fixture was corrected to provide evidence in the required `{ sourceIndex, quote }` shape. The production evidence validation was not weakened.

**Evidence boundary:** This is the reported bounded unit-test and build result. It does not establish HTTP/E2E behavior, live DB/Redis/Qdrant operation, scientific Tier-C validation, or production readiness. BFI-29 remains provisional and `matchingEligible: false` until independent Tier-C validation is completed. AI-004 remains OPEN; no release approval is implied.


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

## AI-004 — Matching consent revocation and vector safety — 2026-12-17

- **Scope:** Matching-consent revocation propagation, FeatureStore synchronization, and protection against stale personality-vector reintroduction.
- **Implementation:** Consent revocation emits an event after persistence. FeatureStore serializes revocation and relevant vector refresh writes with a per-user Redis lock.
- **Qdrant behavior:** The existing `user_vectors` point is preserved; only its five personality dimensions are zeroed. Preference updates re-check Matching eligibility and fail closed to a zero personality vector when eligibility cannot be established.
- **Verification:** Focused Jest test — 1 suite, 5/5 tests PASS; `nest build` PASS; `git diff --check` PASS.
- **Evidence boundary:** Unit/Mock tests only. Real Redis/Qdrant behavior, distributed concurrency, deployed HTTP behavior, and production runtime remain unverified.
- **Disposition:** This is incremental implementation evidence. AI-004 remains OPEN; no release approval is implied.

<!-- PACKAGE-0-1-MATCHING-UPDATE-2026-12-17 -->
## Package 0/1 — Current Matching and Release-1 review — 2026-12-17

### Evidence added (bounded)
- `src/suggestion/retrieval/vector-search.service.spec.ts`: PASS.
- `src/suggestion/scoring/revenue-scorer.service.spec.ts`: PASS.
- `src/suggestion/optimization/diversity-optimizer.service.spec.ts`: PASS.
- `src/feed/suggestions.services.qa-01.integration.spec.ts`: PASS.
- Aggregate: **4 suites / 16 tests PASS** (first run: 3 suites / 12 tests; orchestration run: 1 suite / 4 tests).
- The QA-01 orchestration spec uses mocks; its filename does not make it live HTTP/DB/Qdrant integration.
- Active flow reviewed: authenticated `GET /suggestions` → SuggestionService → candidate retrieval → RevenueScorer → MMR → enrichment/filtering → Mobile SuggestionsList.
- Personality is excluded from active semantic retrieval and is applied later through FeatureStore-backed scoring/MMR eligibility. Missing/ineligible personality must not penalize Matching.
- Revenue-separation evidence varies `avgLTV`, not `purchaseProbability`. Missing/invalid probability defaults and neutral 0.5 vector fallbacks remain explicit Package 1 review items; do not call them validated missing-data behavior.
- BFI-29 card is mounted in Mobile Settings and calls questionnaire GET/PATCH/POST routes. The inspected Backend Personality controller/module did not expose matching questionnaire routes or a writer. The whole-repository search was incomplete; record this as a bounded source gap.
- BFI-29 remains provisional, not Tier-C validated, and `matchingEligible: false`. Hide/feature-gate the active card for Release-1 until Backend API, persistence and HTTP acceptance are complete.

**Status disposition:** AI-001 remains OPEN; AI-004 remains OPEN; AI-035 remains PARTIAL. No historical PASS is upgraded and no Release-1 approval is implied.


<!-- PACKAGE-1-MATCHING-SOURCE-AUDIT-2026-12-18 -->
## Package 1 — Matching source-audit checkpoint — 2026-12-18

**Audited repository snapshot:** `yarsalam/mobApp`, branch `fix/auth-device-verification-order-20261130`, base `26405286d865e93491b839e3ed4910c2120983ac`. The developer confirmed that the six scoped Suggestion source/spec files had no local tracked or staged changes at this checkpoint; this does not certify the entire Backend worktree as clean.

### Confirmed active path and ordering defect
- Active flow: candidate retrieval → `RevenueScorerService.scoreBatch()` → `DiversityOptimizerService.optimizeWithMMR()` → `SuggestionService.enrichResults()`.
- Retrieval validates active account status and target gender for semantic, boosted and SQL-fallback candidates.
- The inspected `SuggestionService` applies block status, `canAppearInFeed()` moderation checks and the optional city filter inside `enrichResults()`, **after scoring and MMR**. These candidates can therefore affect ranking/diversity before being removed from the response.
- Existing QA-01 verifies filtered output/order with mocks; it does not prove hard constraints are applied before Scorer/MMR.

### Missing-data and scoring findings
- RevenueScorer substitutes 0.2/0.3/0.1 for missing or invalid match/response/purchase probabilities.
- The feature entity defines probability columns with database default 0. The metrics writer also uses zero when a denominator is absent; without explicit observation/denominator provenance, an unobserved rate can be indistinguishable from an observed zero.
- Missing behavior/geo vectors can contribute neutral 0.5 similarity values; missing trust can fall back to 50. Preference fit falls back to the profile vector when preference data is absent.
- The scorer's active-weight normalization currently removes only the personality weight when pairwise personality eligibility is false; other unavailable feature dimensions are not consistently removed from the denominator.
- MMR builds fixed-width base representations with zero-filled optional segments and uses neutral 0.5 similarity when a base representation is unavailable. The exact missing-segment influence needs explicit policy and regression coverage.

### Personality and evidence boundary
- Personality is not used in active semantic retrieval. Scorer/MMR use FeatureStore-provided vectors, and pairwise personality influence is enabled only when both vectors contain finite, non-zero five-axis values.
- Existing Scorer/MMR tests mock FeatureStore; they do not prove live DB/Redis eligibility enforcement.
- Previously reported **4 suites / 16 tests PASS** remain the only Package 1 execution evidence in this checkpoint. No new tests or code changes are claimed here.

**Next Package 1 work:** move block/moderation/city hard filters ahead of scoring and MMR; define evidence-aware scoring for absent probability/vector/trust inputs; add regression tests proving excluded candidates never reach Scorer/MMR and missing inputs do not become fabricated score evidence.

**Disposition unchanged:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No Release-1 or Full Acceptance approval.

<!-- PACKAGE-1-HARD-CONSTRAINT-PREFILTER-2026-12-18 -->
## Package 1 — Hard-constraint pre-ranking implementation — 2026-12-18

**Base repository HEAD:** `2f235e212a9babb17497c50103ca52f8ef0d5315`
**Implementation state:** local, not yet committed.

### Implemented
- `SuggestionService` now filters candidate IDs before `RevenueScorer.scoreBatch()` and MMR.
- Invalid, duplicate and self IDs are excluded; candidate retrieval order is preserved.
- Candidate account status, target gender, optional city, block relation and `canAppearInFeed()` are checked before ranking.
- Eligibility lookup errors fail closed: candidates are not sent to ranking when verification throws.
- `enrichResults()` retains final eligibility checks, including active account status, as a second check before response construction.
- QA-01 was updated to assert that blocked, wrong-gender and non-feed-eligible candidates do not reach Scorer/MMR.

### Verification executed on 2026-12-18
- Focused Package 1 run: **4 suites / 16 tests PASS**.
- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: **PASS**.
- Prettier check for both changed files: **PASS**.
- `git diff --check`: **PASS**.

**Evidence boundary:** unit/mock and mocked service orchestration only. No live HTTP, MySQL, Redis, Qdrant, Mobile runtime or production ranking acceptance is claimed. The optional-city prefilter is implemented but still needs a dedicated regression assertion proving a wrong-city candidate never reaches Scorer/MMR.

**Disposition unchanged:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. Package 1 remains in progress; no Release-1 or Full Acceptance approval.

<!-- PACKAGE-1-HARD-CONSTRAINTS-EXECUTION-2026-12-18 -->
## Package 1 — Hard constraints before ranking: execution evidence — 2026-12-18

### Implementation recorded
- `SuggestionService` now filters candidate eligibility before calling `RevenueScorerService.scoreBatch()` and before MMR.
- Pre-ranking eligibility checks include candidate identity/deduplication, active account status, target gender when specified, optional city, block relation and `canAppearInFeed()` moderation eligibility.
- An incomplete effective-relation batch fails closed before scoring.
- User lookup or relation lookup exceptions fail closed before scoring.
- Final enrichment also rejects candidates whose relation record is missing or blocked.
- Retrieval order is preserved for eligible candidates.

### Executed verification
- `suggestions.services.qa-01.integration.spec.ts`: PASS.
- `vector-search.service.spec.ts`: PASS.
- `revenue-scorer.service.spec.ts`: PASS.
- `diversity-optimizer.service.spec.ts`: PASS.
- Aggregate: **4 suites / 20 tests PASS**.
- QA-01 includes four additional hard-constraint/fail-closed tests.
- Prettier completed for the two changed source/spec files.
- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: **PASS, exit 0**.
- `git diff --check`: **PASS, exit 0**.

### Evidence boundary
The QA-01 suite is mocked service-orchestration coverage, not live HTTP, database, Redis or Qdrant integration. No Mobile runtime, deployed API, production ranking-quality or Release-1 acceptance is claimed.

### Remaining Package 1 work
- Define observed-versus-unavailable probability semantics and remove fabricated fallback evidence.
- Normalize score weights over actually available feature dimensions.
- Prove independently that purchase probability and LTV cannot alter compatibility/decision ranking.
- Add missing-feature invariants for MMR optional segments.
- Complete real HTTP-to-Mobile and isolated Redis/Qdrant acceptance.

**Disposition unchanged:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No Release-1 or Full Acceptance approval.

## Package 1 — Preference provenance and evidence-aware scoring (2026-12-18)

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
**Status: IN PROGRESS — not accepted as complete.**

Local implementation updates:
- FeatureStore no longer substitutes the profile vector for a missing preference vector.
- When positive and negative preference counts are both zero, preference components are treated as absent and represented by zero vectors.
- A legacy combined preference vector with historical counts is preserved for retrieval without reinterpreting it as a positive preference.
- Learning is blocked for an ambiguous legacy-only vector until a separately reviewed manual migration is available. No database rows are deleted or migrated by this patch.
- RevenueScorer calculates compatibility only from available relationship evidence and normalizes over the available compatibility weights. Missing evidence does not receive fabricated component scores.
- Commercial probabilities and revenue signals are currently marked unavailable because stored defaults cannot yet be distinguished from observed measurements. Revenue is not used to influence compatibility ranking.

Verification: 6 Jest suites / 38 tests passed; TypeScript build check passed; `git diff --check` passed.

Scope limitation: these are local unit/mock and orchestration tests. Live HTTP, database, Redis, Qdrant and Mobile acceptance have not been established by this run. Package 1 remains open.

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
### Package 1 — HTTP limit boundary and Mobile loading/error-state evidence (2026-12-18)

- Backend `SuggestionController` now passes `undefined` to the service for non-finite query limits; the service's existing default and 1..100 clamp remain authoritative.
- The focused QA-01 HTTP acceptance suite passed: **1 suite / 11 tests**. It covers guarded identity, feed and suggestions response contracts, non-finite suggestions limit fallback, and propagation of service failures.
- The HTTP suite uses a synthetic test guard and mocked services; it is not live authentication or database integration.
- Backend `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS.
- Backend `git diff --check`: PASS.
- Mobile `LoadingWrapper.test.tsx`: **1 suite / 4 tests PASS**, covering initial skeleton, request error, successful empty state, and preservation of existing data during refresh failure.
- Mobile `npx tsc --noEmit`: PASS.
- Mobile `git diff --check`: PASS.
- The `LoadingWrapper` component tests do not independently verify the `SuggestionsList` and `FeedSlider` retry wiring, nor do they establish device/runtime acceptance.
- No live MySQL, Redis, Qdrant, deployed API, or HTTP-to-Mobile end-to-end acceptance is claimed.
- Package 1 remains **IN PROGRESS**. No Release-1 approval or transition to Package 2 is implied.

### HTTP invalid-limit input coverage clarification
- Explicit cases: `limit=abc`, `limit=`, and `limit=%20%20` (whitespace-only). All pass `undefined` to the service, preserving the service-owned default and clamp.

<!-- PACKAGE-1-MOBILE-RETRY-WIRING-2026-12-18 -->
### Package 1 — Mobile Feed and Suggestions retry-wiring verification (2026-12-18)

- `FeedSlider` now includes `isRefreshing` in the `LoadingWrapper` loading condition, so a retry/fetch with no available data displays loading rather than leaving the previous error visible.
- `SuggestionsList` now includes React Query `isFetching` in the same loading condition.
- Feed retry invokes `refreshFeed`; Suggestions retry invokes `refetch`.
- Existing data remains visible during a failed background refresh because `LoadingWrapper` only substitutes the loading/error/empty states when there is no data.
- Focused Mobile verification:
  - `LoadingWrapper.test.tsx`
  - `FeedRetry.acceptance.test.tsx`
  - **2 Jest suites / 8 tests PASS**.
- The four retry acceptance tests verify both retry callbacks and loading presentation while each request is fetching.
- Mobile `npx tsc --noEmit`: PASS.
- Mobile `git diff --check`: PASS.
- Scope limitation: local React component/test-renderer evidence only. No physical device, production runtime, deployed API, live backend, or HTTP-to-Mobile end-to-end acceptance is established.
- No backend source, database schema, or database data was changed for this Mobile checkpoint.
- **Package 1 remains IN PROGRESS.** This evidence does not establish full Package 1 or Release-1 acceptance.

<!-- PACKAGE-1-MOBILE-BACKEND-RUNTIME-2026-12-18 -->
### Package 1 — Mobile-test Backend runtime checkpoint (2026-12-18)

- Report entity metadata correction: `Report.confirmedBy` now explicitly declares `varchar(128)` and nullable. The GitHub baseline at `c545cae` still contains the previous inferred column declaration; this correction is local and pending commit.
- `report-block.qa-02.acceptance.spec.ts`: 1 suite, 33 tests PASS.
- Backend TypeScript build check and `git diff --check`: PASS.
- Mobile-test NestJS process started successfully on host port 5002. `/ops/health` returned HTTP 200.
- MySQL and Redis reported healthy. Health aggregate remained `critical` because Qdrant was down (`fetch failed`).
- `admin_user_blocks` table was missing in `yarsalam_mobile_test`; the expiry job logged SQL errors. No migration or schema mutation was performed.
- Unauthenticated `/feed` and `/suggestions?limit=10` both returned HTTP 401. This verifies the auth boundary only, not authenticated API behavior or mobile acceptance.
- Package 1 remains IN PROGRESS. Qdrant availability, test DB schema reconciliation, authenticated HTTP, and real mobile/emulator acceptance remain open.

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
### Package 1 — Main database and Mobile runtime evidence (2026-12-18)

Operational evidence update (not a change to AI capability status):
- The active Android emulator API target is `http://10.0.2.2:5001`.
- The active Backend is the main `backend` container, connected to MySQL database `yarsalam`.
- `admin_user_blocks` and `admin_user_block_actions` were manually created in `yarsalam` using the reviewed versioned DDL file `database/manual-migrations/20261218_create_admin_user_blocks.sql`.
- Both tables and their `ON DELETE RESTRICT` foreign keys were verified; initial row counts were zero.
- `DB_SYNC=false` remained unchanged.
- Backend `/ops/health` returned HTTP 200 with `overall: healthy`.
- The user manually confirmed successful profile access and a subsequent logout/login cycle.

This is bounded local runtime evidence. It does not change AI-001, AI-004, or AI-035 status, and does not establish full Package 1 or release acceptance.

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

- Backend branch `fix/auth-device-verification-order-20261130` was pushed successfully to `origin`.
- Published HEAD: `b6fc07e40d381040ce1398a9c7814a1b344d0ea9`.
- Published range: `97521f9..b6fc07e`; 163 commits.
- The committed range contains 59 changed files, 6609 insertions and 786 deletions.
- `git diff --check` passed before publication; push completed as a normal fast-forward update.
- This confirms Git publication only. It does not establish full Package 1 acceptance or production/device validation.
- Package 1 remains **IN PROGRESS** pending the outstanding acceptance evidence.

<!-- LOCAL-BOUNDED-VERIFICATION-2026-12-24 -->
## Local bounded verification update — 2026-12-24

### Package 1 — Suggestions and Feature Store regression evidence

The following focused Backend suites passed:

- `src/suggestion/retrieval/vector-search.service.spec.ts`
- `src/suggestion/scoring/revenue-scorer.service.spec.ts`
- `src/feed/suggestions.services.qa-01.integration.spec.ts`
- `src/feature-store/feature-store.service.spec.ts`

**Result: 4 suites passed; 42 tests passed.**

This is bounded unit/mock and service-orchestration evidence. It does not establish live HTTP, authenticated API, MySQL, Redis, Qdrant, or Mobile end-to-end acceptance.

### AI-004 — Tier-C Matching regression evidence

The following focused Backend suites passed:

- `src/personality/personality-independent-matching-consents.qa-05.spec.ts`
- `src/personality/personality-matching-source-routing.qa-04.spec.ts`
- `src/personality/ai004-group5-shared-matching-and-auxiliary.qa-04.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.matching.qa-05.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.http.qa-06.spec.ts`

**Result: 5 suites passed; 31 tests passed.**

The two Tier-C suggestion fixtures were corrected to use the canonical `personalityMatchingQuestionnaireConsent` metadata property expected by `PersonalityService`. This was a test-fixture contract correction; it is not evidence of a new production behavior or live HTTP acceptance.

### Static validation

- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS, exit 0.
- `git diff --check`: PASS.

These are local working-tree verification results. They do not establish that the current changes have been committed or published.

### Status boundary

- AI-001: OPEN.
- AI-004: OPEN.
- AI-035: PARTIAL.
- Package 1: IN PROGRESS.

The two test batches are separate evidence records and must not be added together as a unique test count. No Release-1, production-readiness, or Full Acceptance approval is implied.

<!-- PHONE-SERVICE-REGISTRATION-ACCEPTANCE-2026-12-24 -->
## Phone Service implementation evidence — 2026-12-24

Commit `edbc2db9c205eb0e029f6674af12b6ff701dbcf9` separates phone verification, registration acceptance, and profile activation:
- `markAsVerified`: sets verification state and timestamp.
- `markAsRegistrationAccepted`: sets verification and active state plus verification timestamp.
- `markAsActived`: activates the phone without changing verification state.

The targeted UserPhonesService test suite passed (1/1); TypeScript build typecheck completed successfully. The reported test is an ownership test for `verifyCode`; it does not directly test registration acceptance. No HTTP/DB registration-acceptance pass is claimed.


<!-- AI-INVENTORY-EVIDENCE-UPDATE-2026-12-24 -->
## Evidence addendum — 2026-12-24

New bounded verification evidence:
- Mobile regression: 26 Jest suites / 102 tests PASS; commit `91c34a64c6dbec02e6e01d5a2374565138afd2a9`.
- Backend AI Assistant: 4 Jest suites / 37 tests PASS (`npx jest --runInBand src/ai-assistant`).
- Backend TypeScript build check: PASS.
- Backend and Mobile `git diff --check`: PASS.

Status reconciliation:
- AI-006 remains PARTIAL. The new Backend tests do not prove deployed JWT ownership enforcement, cross-user denial, provider-down runtime behavior, or Mobile end-to-end conversation persistence.
- AI-001 remains OPEN.
- AI-004 remains OPEN.
- AI-035 remains PARTIAL.
- No other AI identifier is promoted by this evidence addendum.
- Mobile regression tests are recorded as bounded consumer/code regression evidence, not proof that all Mobile consumers or package acceptance criteria are complete.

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
## Package 6 inventory evidence addendum — 2026-12-26

- Published Backend feature: `9e3013705c66c7d3772d6ea1aaf0f7f598d73415`; merged to `main` at `0e1f1259d4cf225b8239a0fb7d8da58e1745ce53` (PR #48). Moderation fix commit `8528b8d07d6c2f589ee6e4ff117e90674fff2ad9` was integrated through PR #47 (merge `7673c5537ea2c79a5816200205d21f11330bc27d`). Mobile commit `98cca992f2d7ec26dc97714b36ccc552a8c136eb` was merged through PR #30 (merge `d1e3fc6e7916feb0a2a322cf712d1e1f2e105fcc`).
- Bounded checks: Python moderation 11/11; Backend moderation Jest 22/22; Feed scoring Jest 4/4; Backend TypeScript build check PASS; reviewed diff check PASS.
- These results are not deployed HTTP/E2E or APK workflow acceptance. No successful CI/APK run is established here.
- AI-005 remains SOURCE GAP; AI-006 remains PARTIAL; AI-023 remains OPEN. AI-028 is PARTIAL because the chat rewrite consumer exists, while the Moderation correction consumer and its separate acceptance remain unverified.
- Package 6 remains IN PROGRESS; no identifier or package is promoted to complete solely by branch merge or the bounded regression counts.

## Package 7 implementation and CI closeout — 2026-12-28

<!-- PACKAGE-7-AI008-CI-CLOSEOUT-2026-12-28 -->

- Backend AI-008 security batch merged to `main`: PR #50, merge commit `02da2fa501d05dfd09bd37f44bb3b3601071b5c0`.
- Verified: Backend AI-008 Jest 8/8; Python image safety 8/8; Python verification 5/5; Python compile; TypeScript check; production Compose validation; `git diff --check`.
- Latest PR-head CI: Compose configuration validation, Python Image and Verification Contracts, Backend Safety and Package 7 Contracts, Backend runtime image — all SUCCESS.
- AI-008 user-consent decision preserved: no separate image-analysis consent added; internal Python service key remains mandatory.
- **Package 7 implementation/CI delivery: COMPLETE for this batch. Full package acceptance is not claimed:** AI-008 remains OPEN pending full upload→queue→Python→persistence→authorized-display and actual worker NSFW/EXIF integration evidence; AI-009 remains PARTIAL; AI-010 remains PARTIAL.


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

AI-007, AI-032 and AI-033 remain PARTIAL. Backend queue/Python contracts, feedback provenance, idempotency, feedback-model training, candidate registry, drift reporting, promotion and rollback have code-level CI evidence. Mobile widget and Admin AI Ops integration have type/build evidence. The manual schema migration and deployed end-to-end runtime evidence are still outstanding. Product decision: consent is not required for feedback collection or training.


## Package 8 — bounded operational closure (2026-12-28)

Package 8 delivery work is closed for the verified operational scope. Live evidence: 16 DB feedback rows submitted to training; 10 records with both outputId and modelVersion were included in candidate `feedback-20261228174443-487911c1`; 6 legacy rows (IDs 4–9) were explicitly excluded for missing provenance. Candidate evaluation reported `insufficient_evaluation_samples` and `insufficient_labeled_samples`, `promotionEligible=false`; active model remained `feedback-20261228115300-67752ef0`. Deployed rollback event from `feedback-20261228145418-f5c0dc53` to the active version is present in registry. The 50-provenance-sample evaluation threshold is not met; no model-quality PASS or promotion is claimed. AI-007 and AI-032 remain PARTIAL; AI-033 is PASS limited to the feedback widget and traceable ingestion flow.

## Package 8 — final disposition (2026-12-28)

**Status: PARTIAL.** The live dataset has 10 provenance-complete feedback records, below the required 50-record evaluation threshold. Therefore the candidate evaluation remains insufficient and model promotion is blocked. Keep Package 8 recorded as PARTIAL for this sample-count reason; do not claim model-quality PASS or promote the candidate. Proceed to Package 9 with this limitation documented.


## Implementation evidence addendum — 2026-12-29 (Packages 9–15)

- AI-011: Forecast input validation, explicit provider failure, and source/model provenance were added. Automatic data is daily registration count as a proxy, not Search Console organic visits; operator-supplied data is labelled unverified.
- AI-012: Admin now distinguishes SEOScoreEngine actions from collaborative recommender output. The recommender remains unavailable until a provenance-backed interaction dataset, training trigger/status, and persistent model storage are verified.
- AI-013: AEO history is read from persisted snapshots and displayed in SEO Studio. Broad dashboard collection no longer launches generic external-provider prompts.
- AI-015: Backlink topic/provider failures now return unavailable (null), not a valid zero. Health is no longer treated as backlink quality; verified backlink graph/source data remains absent.
- AI-029/030/031: In safe cases, the worker creates a visible AI ticket message and records AI_REPLIED; cases requiring human review are escalated to an operator. Confidence and sentiment methods are surfaced, and aggregate ticket counts and resolution metrics are exposed.
- Revenue attribution: missing acquisition source is `unknown`; CAC/payback remain null where cost units or source mapping are not proven. Payment status has no refund/chargeback representation.
- Audience: aggregate user-event, interaction, feature-adoption, and paid-purchase metrics are exposed with a minimum cohort size of 20. Profile completion is binary only; event counts are not a sequential conversion funnel.
- AI-022: Mobile receives a maximum of three evidence-presence reasons; internal trust, phase, probability, and revenue component values are not exposed.
- AI-023: Own-profile analysis requires explicit per-request consent and filters model claims to populated profile fields.
- AI-024/025/026/028: Existing backend features and mobile consumers were retained; profile explanation and comparison are limited to visible fields, conversation summary requires explicit consent, and rewriting remains draft-only.
- AI-027: Optional profile guidance uses only about-me, interests, values, and partner-expectation fields; private/sensitive fields are excluded and no completeness penalty is calculated.
- AI-036 and full AI Ops configuration/lifecycle remain incomplete and require further design/verification.


## SEO source-integrity update — 2026-12-29

Further source cleanup was completed to preserve the project's earlier decision to remove unused/synthetic SEO output:
- External Search Console, GA4, PageSpeed, SERP, and DataForSEO methods now return null/unavailable when configuration/provider data is missing; their former mock fallbacks were removed and cache keys versioned to avoid old mock cache entries.
- Technical SEO uses measured Lighthouse SEO-category score only; missing audit/CrUX/Search Console fields remain null. User SEO signals remain unavailable until a verified source is connected.
- Campaign analytics no longer synthesize default keyword difficulty/content length/conversion days or AI predictions. Since SEOActivity does not carry a currency contract, campaign monetary aggregates/ROI are not calculated or treated as an SEO score.
- Competitor analysis and historical changes are unavailable until a verified provider/source provenance exists; static competitor fixtures and unproven snapshots are not consumed.
- Legacy revenue dashboard no longer supplies a fixed 10% growth forecast, fixed peak seasons, or hardcoded scaling load/learning claims.
- Revenue source remains unknown when absent; LTV/paid amounts remain separated by currency. Forecasts with insufficient history return null growth and expose their heuristic, non-calibrated range method.

## Package 9 execution reference — 2026-12-29

The active execution checklist and acceptance gates for AI-011, AI-012, AI-013, and AI-015 are maintained in `docs/qa/PACKAGE_9_EXECUTION_PLAN_2026-12-29.md`. Inventory dispositions remain unchanged: AI-011/012/013 PARTIAL and AI-015 SOURCE GAP until their respective evidence is complete.
