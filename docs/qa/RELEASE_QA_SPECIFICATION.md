## **مرحلهٔ اول: سند مبنای Release QA**

سند اصلی باید قبل از کدنویسی Runner تکمیل شود و شامل این موارد باشد:

- محدودهٔ دقیق پنج اجرای جامع
- سناریوهای قابل قبول هر بخش
- پیش‌شرط و دادهٔ مورد نیاز هر سناریو
- مراحل اجرای تست و نتیجهٔ مورد انتظار
- معیار PASS / FAIL / BLOCKED
- سطح اهمیت P0 / P1 / P2
- شواهد لازم برای تأیید
- ارتباط سناریوها با EPها و سرویس‌های Python
- وضعیت تست‌های قبلی و جلوگیری از اجرای مجدد PASSها

این نسخهٔ اولیهٔ سند است؛ مسیرهای API و Assertionهای نهایی باید در مرحلهٔ تکمیل مستندات با سورس فعلی تطبیق داده شوند، نه اینکه حدس زده شوند.

# Yarsalam — Release QA Specification

**Version:** 1.0 Draft\
**Status:** QA Design — Not Yet Executed\
**Scope:** Mobile App + Backend API + Admin Panel + Connected AI Services

## 1. هدف

ایجاد یک فرآیند یکپارچه برای ارزیابی آمادگی انتشار Yarsalam.



QA باید عملکرد واقعی مسیرهای محصول را بررسی کند؛ سبز بودن CI، سلامت کانتینرها یا پاسخ موفق Health به‌تنهایی معیار پذیرش محصول نیست.



خروجی نهایی باید برای هر یک از پنج بسته، وضعیت PASS، FAIL یا BLOCKED و شواهد قابل بازبینی تولید کند.

## 2. ساختار پنج اجرای جامع

### QA-01 — User Identity & Interaction

محدوده:

- Registration
- Login / Logout / Token Revocation
- Device Verification
- Profile Completion
- Profile View
- Profile CRUD (QA-01 Batch 6: 5/5 Unit/Mock PASS; isolated MySQL integration 1/1 PASS using a limited EntitySchema; full production Entity schema/relations remain unverified)
- User Images
- Relation Status (shared QA-02 evidence: 8/8 unit tests PASS; no rerun)
- Profile Visitors (QA-01 Batch 3: 5/5 unit tests PASS; bounded Unit/Mock scope)
- Feed (QA-01 Batch 4: image visibility and relation enforcement evidence; PARTIAL)
- Suggestions (QA-01 Batch 4: public image and relation enforcement evidence; PARTIAL)
- Like / Superlike / View (QA-01 Batch 5: 9/9 unit tests PASS; self-interaction rejected; Unit/Mock scope)
- Message entry point (QA-01 ID-021: MessageItem navigation 5/5 component tests PASS; source review; Android Emulator Chat entry/render smoke PASS on 2026-12-07; message delivery/socket/backend integration excluded)
- Message

معیارهای پذیرش:

- مسیر ثبت‌نام و ورود مطابق قرارداد محصول کار کند.
- احراز هویت و مجوز دسترسی در تمام مسیرهای محافظت‌شده اعمال شود.
- اطلاعات پروفایل مطابق DTO و محدودیت‌های محصول اعتبارسنجی شود؛ PASS در سطح DTO به‌تنهایی اثبات‌کنندهٔ اجرای صحیح ValidationPipe در HTTP نیست.
- کاربر به اطلاعات خصوصی کاربران دیگر دسترسی غیرمجاز نداشته باشد.
- تعاملات و پیام‌ها به کاربر و رابطهٔ صحیح منتسب شوند.
- خطاهای API با قرارداد مورد انتظار سازگار باشند.

### QA-02 — Communications & Safety

محدوده:

- Message
- Notification
- Report
- Block
- Moderation
- Privacy
- Access Control
- Admin Safety

معیارهای پذیرش:

- ارسال، دریافت و خواندن پیام با کنترل مالکیت انجام شود.
- Block و Report در مسیرهای مرتبط اثر واقعی داشته باشند.
- اعلان‌ها به گیرندهٔ مجاز برسند.
- اطلاعات خصوصی از طریق API، شناسهٔ کاربر یا مسیرهای جایگزین افشا نشوند.
- عملیات Moderation و Admin Safety دارای کنترل دسترسی مناسب باشند.

### QA-03 — Payments & Product

محدوده:

- Product Bundles
- Payments
- Wallet
- Credits
- Boost
- Promotion
- Admin Revenue

معیارهای پذیرش:

- هیچ اعتبار یا پرداختی بدون مجوز معتبر ایجاد نشود.
- عملیات مالی در برابر درخواست تکراری ایمن باشد.
- موجودی کیف پول و رویدادهای مالی با یکدیگر سازگار باشند.
- Grant و عملیات مدیریتی مالی فقط با دسترسی مجاز انجام شوند.
- تست‌ها فقط از دادهٔ مصنوعی و محیط مالی آزمایشی استفاده کنند.

**قانون:** هیچ پرداخت واقعی یا تغییر مالی در دادهٔ کاربران واقعی مجاز نیست.

### QA-04 — AI & Intelligent Services

محدوده:

- Assistant
- Feedback
- Personality
- Embedding
- Recommendation
- Image AI
- Verification
- Moderation AI
- SEO / AEO
- Uplift
- Backlink Quality
- سایر سرویس‌های Python متصل به مسیر واقعی محصول
- قابلیت‌های AI-001..AI-036 و Audience Intelligence با شناسه‌های AUD-001..AUD-005؛ جزئیات در AI_INVENTORY_MATRIX.md

معیارهای پذیرش:

- قابلیت‌های AI از مسیر واقعی محصول قابل دسترسی باشند.
- ورودی و خروجی سرویس‌ها با قرارداد مصرف‌کننده سازگار باشد.
- خطای سرویس وابسته به شکست کنترل‌نشدهٔ Backend منجر نشود.
- دادهٔ کاربران و شناسه‌ها در درخواست‌های سرویس‌ها درست منتقل شوند.
- سرویس‌های استفاده‌نشده یا صرفاً دارای Health، به‌عنوان قابلیت محصول PASS نشوند.

**قانون:** ۱۷ سرویس Python به‌صورت خودکار ۱۷ تست مستقل محسوب نمی‌شوند. ارتباط واقعی هر سرویس با قابلیت محصول باید اثبات شود.



#### شناسه‌های محصولی AI و قواعد نگاشت

فهرست کامل قابلیت‌ها، مصرف‌کنندگان، وضعیت مشاهده‌شده پیاده‌سازی و شکاف‌های محصولی در سند `AI_INVENTORY_MATRIX.md` نگهداری می‌شود. این Inventory مکمل سه سند QA است و جایگزین Coverage Matrix یا Evidence Ledger نیست.

- AI-022 فقط **Why Recommended** است: پاسخ به «چرا این پیشنهاد مشخص نمایش داده شد؟»؛ **Compatibility Explainer** یک خروجی مستقل برای مقایسه شباهت‌ها/تفاوت‌هاست و شناسه AI-026 دارد.
- AI-023 شامل تحلیل خوداظهاری و زیرقابلیت اختیاری Profile Rewriter است؛ Profile Completeness جریان مستقل AI-027 است.
- AI-028 یک قابلیت Message Rewrite با دو محل مصرف (نگارش عادی و اصلاح محترمانه در Moderation) است؛ دو مسیر مصرف تست مستقل دارند، نه دو سرویس موازی.
- Training Pipeline زیرقابلیت AI-007 است و دوباره‌شماری نمی‌شود.
- AI-029، AI-030 و AI-031 به‌ترتیب Ticket Reply، Confidence/Provenance و Ticket Analytics هستند. پاسخ AI در حالت امن مستقیماً به‌صورت پیام قابل مشاهده در تیکت ثبت می‌شود؛ موارد نیازمند بررسی انسانی به اپراتور ارجاع می‌شوند و تأیید اپراتور پیش‌شرط پاسخ امن نیست.
- Audience Intelligence با شناسه‌های AUD-001..AUD-005 ثبت می‌شود؛ همه خروجی‌ها باید تجمیعی/ناشناس، دارای حداقل اندازه گروه و فاقد تحلیل پنهانی محتوای پیام خصوصی باشند.
- شناسه‌های افزوده AI-022..AI-036 شامل ۱۳ مورد OPEN و دو مورد PARTIAL (AI-025 و AI-035) هستند؛ AUD-001..AUD-005 همگی OPEN هستند. وضعیت‌ها باید با Coverage Matrix همسان بمانند. ثبت Inventory به‌تنهایی تست یا PASS جدید ایجاد نمی‌کند.

**حریم خصوصی Audience Intelligence:** تمام خروجی‌های AUD-001..AUD-005 باید تجمیعی و ناشناس، دارای حداقل اندازه گروه و مقاوم در برابر بازشناسایی باشند. تحلیل پنهانی محتوای پیام خصوصی مجاز نیست.

**مرجع موجودی:** `AI_INVENTORY_MATRIX.md` مکمل این سه سند است؛ جایگزین Coverage Matrix یا Ledger نیست.

### QA-05 — Admin & Release

محدوده:

- Admin Phase 1
- Admin Safety
- Admin Revenue
- Admin SEO
- Debug / Health
- Backend Connectivity
- Database / Redis / Qdrant Connectivity
- Android APK
- Install / Launch
- Authentication and Core Mobile Flows
- Release Artifact Verification

معیارهای پذیرش:

- دسترسی Admin به نقش و مجوز صحیح محدود باشد.
- اطلاعات حساس از مسیرهای Debug افشا نشوند.
- Backend و وابستگی‌های ضروری در محیط هدف در دسترس باشند.
- APK امضاشده، نصب‌شدنی و قابل اجرا باشد.
- مسیرهای اصلی اپلیکیشن به Backend متصل شوند.
- Artifact نهایی با نسخه و Commit مورد تأیید تطبیق داشته باشد.

## 3. اولویت‌بندی

**P0 — Release Blocker**

- Registration / Login
- Authentication / Authorization
- Profile Completion و مشاهدهٔ اصلی پروفایل
- مسیر اصلی Interaction و Message
- Privacy / Security
- صحت مالی، در صورت فعال بودن پرداخت در v1
- نصب و اجرای APK و اتصال Backend

**P1 — Important**

- Feed / Suggestions
- Notifications
- User Images
- Report / Block
- قابلیت‌های AI که در نسخهٔ منتشرشده در دسترس کاربر هستند
- عملیات ضروری Admin

**P2 — Non-blocking**

- سرویس‌های استفاده‌نشده
- Analytics غیرضروری
- قابلیت‌های مدیریتی خارج از مسیر ضروری v1
- Optimization و امکانات آینده

P2 نباید به‌تنهایی انتشار را متوقف کند؛ مگر اینکه ریسک امنیتی، مالی یا اختلال در مسیر حیاتی ایجاد کند.

## 4. قرارداد هر Test Case

هر سناریوی QA باید این اطلاعات را داشته باشد:

1. Test ID
2. بستهٔ جامع مربوطه
3. قابلیت و EP مرتبط
4. اولویت
5. پیش‌شرط
6. محیط و دادهٔ آزمایشی
7. مراحل اجرا
8. درخواست و ورودی مورد انتظار
9. HTTP Status مورد انتظار
10. Assertionهای پاسخ و اثر مورد انتظار
11. وضعیت امنیت و مجوز دسترسی
12. Evidence Reference
13. آخرین نتیجه
14. وضعیت نهایی

سناریوی فاقد Assertion مشخص، تست قابل پذیرش محسوب نمی‌شود.

## 5. وضعیت نتایج

- **PASS:** همهٔ Assertionهای الزامی با شواهد معتبر تأیید شده‌اند.
- **FAIL:** رفتار مشاهده‌شده با انتظار مستند مغایرت دارد.
- **BLOCKED:** تست به دلیل محیط، وابستگی یا پیش‌شرط اجراشدنی نیست.
- **NOT VERIFIED:** هنوز شواهد کافی برای نتیجه وجود ندارد.
- **PARTIAL:** بخشی از رفتار تأیید شده، اما کل سناریو اثبات نشده است.

## 6. سیاست شواهد و جلوگیری از تکرار

- شواهد معتبر قبلی حفظ می‌شوند.
- تست PASS فقط در صورت تغییر مرتبط سورس، محیط یا ناکافی بودن شواهد قبلی تکرار می‌شود.
- PASS قدیمی بدون بررسی ارتباط با نسخهٔ فعلی به‌عنوان PASS قطعی ثبت نمی‌شود.
- هر اجرا دارای Run ID، زمان، Commit و محیط مشخص خواهد بود.
- نتیجهٔ هر بسته همراه با Evidence Reference ثبت می‌شود.
- اطلاعات حساس، JWT، OTP، Password و Secret در گزارش ذخیره نمی‌شوند.

## 7. ایمنی محیط اجرا

- تست‌های تغییردهنده فقط در دیتابیس مستقل آزمایشی اجرا می‌شوند.
- پیش از هر اجرای تغییردهنده، اتصال واقعی Backend به دیتابیس تست تأیید می‌شود.
- عملیات حذف، Grant، تغییر موجودی و ایجاد کاربر نیازمند دادهٔ آزمایشی مشخص هستند.
- اجرای تست روی Production یا دادهٔ واقعی ممنوع است.
- در صورت ابهام در محیط، تست BLOCKED می‌شود.
- توقف اجرای QA نباید وضعیت مالی یا دادهٔ محصول را نیمه‌کاره رها کند.

## 8. معیار تکمیل Release QA

Release QA زمانی تکمیل است که:

- هر پنج بسته اجرا یا با دلیل مشخص BLOCKED شده باشند.
- تمام P0ها PASS باشند.
- هیچ FAIL حل‌نشدهٔ P0 وجود نداشته باشد.
- ریسک‌های P1 و P2 مستند شده باشند.
- APK و Backend مربوط به نسخهٔ مورد انتشار مشخص باشند.
- گزارش نهایی شواهد قابل بازبینی داشته باشد.

## 9. پیش‌نیاز ساخت Runner

Runner بعد از تکمیل Coverage Matrix و تأیید Test Caseها ساخته می‌شود.



Runner باید:

- یک نقطهٔ اجرای واحد داشته باشد.
- پنج بسته را مستقل اجرا کند.
- شواهد قبلی را بشناسد.
- تست‌های تکراری را اجرا نکند.
- محیط را قبل از تست کنترل کند.
- گزارش Markdown تولید کند.
- امکان اجرای فقط یک بسته را فراهم کند.
- در برابر خطا و توقف، نتیجهٔ ناقص را حفظ کند.

**این سند مشخصات QA است، نه گزارش موفقیت تست‌ها. هیچ قابلیت محصولی با تدوین این سند PASS نمی‌شود.**

## **مرحلهٔ دوم: تکمیل ماتریس واقعی تست‌ها**

حالا باید برای هر پنج بسته، سناریوها را از روی سورس و مدارک موجود استخراج و در همین سند ثبت کنیم. این مرحله هنوز Runner نمی‌خواهد.



ترتیب کار:

1. تطبیق AUTH و PROFILE با Ledger و Evidence موجود.
2. استخراج مسیرهای واقعی Message، Feed، Interaction و Notification.
3. بررسی امنیت و مسیرهای واقعی Payments و Wallet.
4. تطبیق قابلیت‌های AI با فراخوانی‌های واقعی Backend.
5. تکمیل Admin و Android Release Test Cases.

## **مرحلهٔ سوم: ساخت Runner**

فقط وقتی Coverage Matrix کامل شد، Runner را می‌سازیم. در نتیجه Runner قرار نیست خودش تصمیم بگیرد چه چیزی باید تست شود؛ سند QA تعیین می‌کند چه چیزی باید اجرا شود.



**یک مانع محیطی هم باز است:** Backend فعلی به `yarsalam` متصل است. قبل از اجرای تست‌های تغییردهنده باید اتصال آن به `yarsalam_mobile_test` اصلاح و مستقلاً تأیید شود.



قدم بعدی من این است که بستهٔ اول را با استفاده از AUTH Ledger و PROFILE Manifest موجود به ماتریس سناریوهای دقیق و قابل اجرا تبدیل کنیم؛ بدون تکرار تست‌های PASS.



---

## QA-02 Finite Closure Gate — 2026-12-02

QA-02 scope is frozen to COM-001 through COM-020. No open-ended test expansion is permitted.

**Remaining bounded work**
1. One final test batch focused on COM-014 block bypass and the source-verifiable parts of COM-020.
2. Review all existing COM-001..COM-020 evidence and reconcile the Matrix and Ledger.
3. Any requirement that cannot safely be verified without an isolated test database or deployed HTTP environment must be marked BLOCKED or explicitly deferred; unit tests must not be represented as HTTP/DB acceptance.

**QA-02 exit criteria**
- Every COM-001..COM-020 row has an explicit final status and evidence reference.
- No unresolved P0 FAIL or P0 BLOCKED item remains for release approval.
- Block enforcement is verified on the message-send path and relevant access path.
- Admin report access and actor identity trust are verified or explicitly blocked/deferred with release impact stated.
- P1/P2 gaps are passed or explicitly accepted/deferred.
- No further QA-02 tests are added after this final batch unless a source/contract/environment change or a newly identified acceptance gap justifies a narrowly scoped regression test.

**Allowed final statuses:** CLOSED, CLOSED WITH ACCEPTED DEFERMENTS, OPEN, BLOCKED.

**Important:** A green unit suite alone cannot close HTTP/DB, mobile, or deployed integration requirements.


---

### QA-02 Batch 3 Evidence — 2026-12-02

Batch 3 completed with 8/8 unit tests passing.

**Finite remaining QA-02 work**
1. One final bounded Admin/Security batch for the unresolved source-verifiable gaps in COM-016 and COM-020, including fail-closed behavior when the internal API key is not configured and verification of admin actor identity.
2. One final review of COM-001..COM-020, evidence references, historical contradictions, priorities, and final statuses.

After that review, QA-02 is frozen. No further test batches are authorized unless a code, contract, configuration, or environment change creates a specific regression requirement.

**Closure rule:** A unit PASS cannot substitute for required HTTP/DB evidence. If safe isolated DB or deployed HTTP verification is unavailable, record the affected criterion as BLOCKED or as an explicitly accepted deferment with release impact. Do not mark QA-02 CLOSED while a required P0 criterion remains unresolved.


---

### QA-02 Batch 4 — Final Boundary and Closure

**QA-02 scope is frozen at COM-001 through COM-020. Batch 4 is the final test batch.**

Confirmed Batch 4 findings:
1. AdminApiGuard fails open when INTERNAL_API_KEY is missing and request header is also absent. This is a security FAIL.
2. SafetyReportsController.blockUser trusts adminId supplied in request body. Actor identity is not independently authenticated by this controller.
3. Confirm route receives path parameter as a string; the original numeric test expectation was incorrect.

**Final work permitted**
- Correct the Confirm test assertion to reflect the observed HTTP parameter type and rerun the same Batch 4 file once.
- Record the rerun result.
- Reconcile all COM-001..COM-020 rows, historical contradictory entries, and evidence references.
- Set one final QA-02 status. No additional test batches.

**Closure decision rules**
- CLOSED: all required acceptance criteria have passing evidence and no unresolved security or P0 gap.
- CLOSED WITH ACCEPTED DEFERMENTS: only explicitly accepted non-blocking gaps remain, with owner/risk/release impact documented.
- OPEN: required criteria remain untested but are not currently blocked by environment.
- BLOCKED: a required security/P0 criterion fails, or safe required verification cannot be performed.

A fail-open Admin guard is an unresolved security failure. QA-02 cannot be marked CLOSED while it remains unresolved. No release approval may be inferred from passing unit tests or mocked HTTP tests.


---

### QA-02 — Final Disposition

**Date:** 2026-12-02  
**Final status:** BLOCKED  
**Scope:** COM-001 through COM-020  
**Execution boundary:** All planned QA-02 batches are complete. Batch 4 final rerun: 4 PASS / 1 FAIL / 5.

**Blocking defect:** AdminApiGuard accepts an unauthenticated request when INTERNAL_API_KEY is unset, because an absent header compares equal to an undefined environment value.  
**Additional security risk:** SafetyReportsController block action trusts adminId from the request body.  
**Evidence limitation:** QA-02 includes mocked unit tests and a Nest HTTP test app with mocked repositories. It does not prove real database persistence or deployed Admin-to-backend integration.

**Finite endpoint:** QA-02 testing is complete. Do not add more QA-02 tests or expand its scope. The module remains BLOCKED until the security issue is remediated and explicitly approved, narrowly scoped verification is authorized, and outstanding acceptance gaps are either evidenced or formally deferred. This status does not authorize release.


#### QA-02 disposition update — 2026-12-08

**Final status: CLOSED WITH ACCEPTED DEFERMENTS.** This update supersedes the earlier BLOCKED disposition only for the two COM-016 security findings described below. The original execution history is retained.

**Security remediation evidence**
- AdminApiGuard missing-key fail-closed regression: 9/9 PASS in isolated unit/HTTP acceptance tests. The earlier missing-key HTTP 200 defect is superseded for the exact tested behavior.
- `SafetyReportsController.blockUser` now requires AdminActorGuard and a valid signed actor identity; actor identity is derived from the verified request signature, not the request body.
- `src/admin-api/safety-reports.qa-02.integration.spec.ts`: 6/6 PASS. Incorrect API key rejected; configured-key listing succeeds; confirm route succeeds; unsigned block request receives HTTP 401 with no repository writes; signed request uses actor ID 17 despite body `adminId=999`; missing INTERNAL_API_KEY receives HTTP 401.
- Admin panel `apps/server/src/safety/services/reports.service.spec.ts`: 4/4 PASS, previously executed. This verifies the signed actor service contract and block request path.

**Accepted deferments and evidence boundaries**
- COM-001..COM-008, COM-013..COM-015 and COM-020 retain their recorded HTTP, database, persistence, and deployed-integration limitations.
- COM-016 remains PARTIAL: the Nest HTTP test uses mocked repositories and does not prove real database persistence or deployed Admin-to-backend integration.
- AdminActorGuard verification used a synthetic HMAC secret and mocked Redis nonce storage. Production secret deployment, live Redis behavior, and deployed end-to-end authorization remain unverified.
- No real database, production data, or deployed service was used in this remediation verification.

**Closure decision:** The two previously identified COM-016 security defects are regression-verified as corrected within the stated isolated test boundary. Remaining integration gaps are accepted deferments, not PASS claims. QA-02 is CLOSED WITH ACCEPTED DEFERMENTS; this is not release approval. No further QA-02 tests are authorized unless a relevant source, contract, configuration, or environment change creates a specific regression requirement.

## QA-03 Finite Exit Boundary

QA-03 is limited to PAY-001 through PAY-020 in the Coverage Matrix.
PAY-001 through PAY-010 retain their previously recorded evidence and are not
rerun without a relevant code, configuration, contract, or evidence change.
PAY-011 through PAY-018 are the remaining acceptance criteria to resolve.
PAY-019 and PAY-020 remain blocked until an isolated synthetic database
environment is independently verified. Do not run MySQL integration tests
against an environment whose isolation has not been proven.
After all 20 criteria have a recorded disposition, QA-03 ends. No additional
tests are added outside this scope unless a relevant change or newly identified
risk justifies a narrowly scoped regression test.

### QA-03 Evidence Reconciliation — PAY-011

The first HTTP test attempt was BLOCKED at TypeScript compilation (0 tests).
The corrected attempt passed 3/3 controller-level tests. Since the JWT guard
and promotion service were mocked, PAY-011 remains PARTIAL until its required
persistence/integration behavior is evidenced. This does not expand the
PAY-001..PAY-020 scope or authorize MySQL tests against an unverified database.

### QA-03 Evidence Reconciliation — PAY-014

The ManualVerifierService synthetic unit batch passed 4/4 tests. It verifies the
service-level claim, wallet-credit invocation with stable idempotency keys,
settlement, error rollback to pending, duplicate-confirmation rejection, and
stale-claim recovery. Repository and wallet dependencies are mocked. Therefore
PAY-014 remains PARTIAL: MySQL durability, transaction/crash behavior, and
end-to-end reconciliation remain unverified. This evidence does not authorize
real payments or financial mutations.


### QA-03 Evidence Reconciliation — PAY-013

The crypto watcher synthetic test batch passed 5/5 scenarios: previously-used transaction ID, wrong destination, pre-creation timestamp, underpayment, and provider API failure. This supports the processor's rejection/retry behavior only.

The implementation inspected uses BullMQ polling against TronGrid. No dedicated signed callback endpoint was identified in the inspected PaymentsController routes. Live blockchain/provider behavior, transaction finality, and database-backed replay protection remain unverified. Therefore PAY-013 is PARTIAL, not PASS.

QA-03 remains finite and restricted to PAY-001 through PAY-020. PAY-001–PAY-010 retain their previously recorded PASS evidence and must not be rerun without a relevant code/environment change or evidence gap. PAY-011–PAY-018 are the only remaining criteria to determine. PAY-019 and PAY-020 remain BLOCKED until an isolated synthetic database is independently proven. After PAY-018, reconcile the matrix and ledger and issue the final QA-03 disposition; do not expand the test scope.

### QA-03 / PAY-015 — Credit consumption integrity

**Test file:** `src/payments/credits/credits.qa-03.spec.ts`

**Command:**
`npx jest src/payments/credits/credits.qa-03.spec.ts --runInBand --no-coverage`

**Result:** FAIL — 1 suite, 9 tests: 3 PASS, 6 FAIL.

**PASS:** Valid consumption records one CREDITS_SPENT event; insufficient balance is rejected without mutation; Infinity is rejected.

**FAIL:** Zero, negative, fractional and NaN amounts are accepted. Concurrent consumption allowed both requests to succeed and produced balance -4. Event persistence failure left balance decremented from 20 to 15.

**Assessment:** `CreditsService.consume` lacks complete amount validation, safe concurrency control, and atomicity between balance mutation and spending-event persistence.

**Evidence boundary:** Synthetic service-level tests with mocked repositories and event service. MySQL transaction and row-locking behavior are not proven. PAY-019 remains BLOCKED pending independent proof of an isolated test database.

**Production status:** No production code changed. Remediation requires separate approval.

**QA-03 disposition:** PAY-015 = FAIL. Do not mark PASS until remediation and focused regression evidence are complete.

### QA-03 / PAY-016 — Boost and VIP entitlement

**Test file:** `src/payments/boosts/boost-vip.qa-03.spec.ts`

**Command:**
`npx jest src/payments/boosts/boost-vip.qa-03.spec.ts --runInBand --no-coverage`

**Result:** PASS — 1 suite, 19 tests passed.

**Coverage:** Boost bundle grant and durable receipt; duplicate receipt replay; idempotency-key collision; invalid grant counts (zero, negative, fractional, NaN, Infinity); empty key; VIP active/expired evaluation; extension from existing expiry; creation of new VIP; duplicate VIP receipt replay; invalid duration; VIP expiry event; wallet top-up exclusion from bundle entitlement; unsupported currency rejection; valid payment-to-bundle mapping; AdminApiGuard metadata on free Boost grant endpoint.

**Evidence boundary:** Synthetic service-level tests using mocked repositories, DataSource transaction manager, event service and queue. Guard verification checks route metadata only; it does not exercise real HTTP authentication. MySQL transaction/locking, Redis queue execution and end-to-end payment fulfillment are not proven.

**Production status:** No production code or database changed.

**Disposition:** PAY-016 = PASS for the tested service-level acceptance scope, with infrastructure and live authorization evidence limitations retained.

### QA-03 / PAY-017 — Admin revenue HTTP contract

**Status: PARTIAL**

Test file: `src/admin-api/revenue.qa-03.integration.spec.ts`

Attempt 1:
- Command: `npx jest src/admin-api/revenue.qa-03.integration.spec.ts --runInBand --no-coverage`
- Result: BLOCKED — TypeScript compilation failed because Jest globals were not imported.
- Tests executed: 0. This is a test setup/compile issue, not a behavioral test failure.

Attempt 2:
- Added explicit imports from `@jest/globals`.
- Command: `npx jest src/admin-api/revenue.qa-03.integration.spec.ts --runInBand --no-coverage`
- Result: PASS — 1 suite, 6 tests.

Scenarios:
1. Missing Admin API key returns HTTP 401.
2. Incorrect Admin API key returns HTTP 401.
3. Product revenue endpoint returns the mocked report and forwards `currency=IRT`, `days=90`.
4. Unsupported currency is rejected with HTTP 400 before the analytics service is called.
5. Invalid day range (`days=0`) is rejected with HTTP 400 before the analytics service is called.
6. ARPPU endpoint uses the expected default currency and period.

Evidence boundary:
- This is an HTTP/controller contract test.
- `RevenueAnalyticsService`, attribution, intelligence and trend services are mocked.
- It does not prove real revenue calculations, database-backed aggregation, financial reconciliation, or production data correctness.
- PAY-017 therefore remains PARTIAL; do not treat the 6/6 controller tests as proof of end-to-end revenue reporting.
- No production code or database was changed.

### QA-03 / PAY-018 — Admin grant authorization over HTTP

**Status: PARTIAL**

Test file:
`src/payments/payments-admin-authorization.qa-03.integration.spec.ts`

Command:
`npx jest src/payments/payments-admin-authorization.qa-03.integration.spec.ts --runInBand --no-coverage`

Result: PASS — 1 suite, 13 tests.

Verified scenarios:
1. Missing API key rejected on all four administrative routes.
2. Incorrect API key rejected on all four administrative routes.
3. Authorized bundle grant request reaches PaymentsService with the requested user and bundle.
4. Authorized manual payment confirmation reaches ManualVerifierService.
5. Authorized manual payment rejection reaches ManualVerifierService.
6. Authorized free Boost grant reaches BoostService.
7. Invalid target user ID rejected with HTTP 400 before grant invocation.

Routes covered:
- POST /payments/grant-bundle/:userId/:bundleCode
- POST /payments/admin/confirm/:paymentId
- POST /payments/admin/reject/:paymentId
- POST /boost/grant-free/:userId

Evidence boundaries and unresolved risks:
- HTTP/controller and AdminApiGuard behavior tested with INTERNAL_API_KEY configured.
- PaymentsService, ManualVerifierService and BoostService are mocked. No real financial entitlement or payment mutation occurred.
- This test does not establish database persistence, financial audit durability, or real service behavior.
- The grant endpoint does not pass an authenticated admin identity to PaymentsService.
- Manual confirmation stores confirmedBy='admin', not a distinct administrator identity. Rejection stores the reason but no distinct administrator identity.
- Historical QA-02 AdminApiGuard missing-key fail-open finding was subsequently regression-verified as corrected (9/9 isolated unit/HTTP assertions). The separate COM-016 signed AdminActorGuard HTTP regression also passed 6/6. These results supersede the historical finding only for the exact tested assertions; they do not establish payment-specific administrator identity or audit durability.
- No production code or database was changed.

PAY-018 remains PARTIAL: configured-key authorization is verified by 13/13 mocked HTTP tests, and the separate QA-02 AdminApiGuard missing-key remediation is regression-verified (9/9), with the COM-016 signed AdminActorGuard HTTP regression at 6/6. Payment-specific administrator identity and durable audit evidence remain incomplete; no real financial mutation or DB persistence was verified.

### QA-03 — Finite scope boundary and exit disposition

The QA-03 scope is strictly limited to PAY-001 through PAY-020.

- PAY-001 through PAY-010: previously PASS; do not rerun without a relevant code, configuration, contract, or evidence change.
- PAY-011 through PAY-018: the eight remaining criteria to determine. Each must have an evidence-backed status; NOT RUN is not acceptance.
- PAY-019 and PAY-020: BLOCKED until an isolated synthetic MySQL database is independently verified.
- No additional QA-03 test IDs or scope expansion are permitted.
- After PAY-018 and the remaining unverified criterion PAY-012 are reconciled, publish the final QA-03 disposition. PAY-019 and PAY-020 remain explicitly BLOCKED unless database isolation is proven.
- Any remediation or regression testing after this finite endpoint requires an identified source/configuration/contract change and a separately approved, narrowly scoped follow-up.

Current overall disposition: BLOCKED. This is not release approval.

### QA-03 / PAY-012 — Card and crypto payment initiation

**Test result: PASS — 6/6**

File:
`src/payments/payment-initiation.qa-03.spec.ts`

Command:
`npx jest src/payments/payment-initiation.qa-03.spec.ts --runInBand --no-coverage`

Verified:
1. Card initiation creates a pending manual_card payment and records PAYMENT_CREATED.
2. Invalid card amount is rejected before persistence.
3. Missing/invalid card destination fails closed.
4. Crypto initiation creates a pending crypto_usdt TRC20 payment and records PAYMENT_CREATED.
5. Invalid crypto amount is rejected before persistence.
6. Missing/invalid crypto destination fails closed.

Evidence limitations:
- Provider-level tests only.
- Payment repository and UserEventService are mocked.
- No real database persistence, HTTP/JWT authorization, provider settlement, or live payment was tested.
- No production code or database was changed.

**PAY-012 status: PARTIAL.** Provider initiation logic is verified at unit level; persistence and authenticated HTTP flow remain unverified.

### QA-03 — Final finite-scope disposition

**QA-03 test scope is complete. No further test batches are scheduled under this scope.**

- PAY-001 through PAY-010: previously PASS; not rerun.
- PAY-011 through PAY-018: all eight criteria have been exercised and assigned evidence-based statuses.
- PAY-019 and PAY-020: BLOCKED pending independent proof of an isolated synthetic MySQL database.
- No new PAY IDs, additional test batches, or scope expansion are authorized by this QA-03 plan.
- Any future remediation verification requires a relevant code/configuration/contract change and a separately approved, narrowly scoped follow-up.

**Overall QA-03 disposition: BLOCKED — not release approval.**

Known outstanding evidence/risks include PAY-015 failures, partial integration evidence in PAY-011/012/013/014/017/018, incomplete payment-specific administrator identity/audit evidence under PAY-018, and blocked database integration criteria PAY-019/020. The historical AdminApiGuard missing-key finding is superseded only for the exact QA-02 regression assertions (9/9); COM-016 signed AdminActorGuard HTTP regression passed 6/6.


## QA-05 Execution Record — ADM-001 Batch 1

**Date:** 2026-12-02  
**Scope:** Admin credential validation only.  
**Implementation repository:** `yarsalam/admin-panel`  
**Test file:** `apps/server/src/admin/auth/admin-login.qa-05.spec.ts`  
**Execution command:** `npx jest src/admin/auth/admin-login.qa-05.spec.ts --runInBand --no-coverage`  
**Observed result:** PASS — 1 suite, 5/5 tests.

The batch verifies acceptance of valid credentials and rejection of an incorrect password, unknown email, and account without a password hash. It also confirms that `validateUser()` currently accepts valid credentials for an inactive account. This is recorded as a security finding, not as approval of that behavior.

**Evidence level:** mocked service-level unit tests. This is not HTTP, browser, deployed-environment, or end-to-end session evidence.

**ADM-001 disposition after Batch 1:** PARTIAL. JWT expiry, session lifecycle/revocation, and runtime protected-route behavior remain unverified. The test file in the admin-panel repository is the execution evidence; this specification records the actual run and does not change the acceptance criteria.


## QA-05 Execution Record — ADM-001 Batch 2

**Date:** 2026-12-02  
**Scope:** JWT strategy and token validation unit checks.  
**Implementation repository:** `yarsalam/admin-panel`  
**Test file:** `apps/server/src/admin/auth/admin-jwt.qa-05.spec.ts`  
**Initial execution:** BLOCKED before tests ran because Jest did not resolve the `src/config/security-config` alias.  
**Successful execution:** Jest with command-line `moduleNameMapper` mapping `src/*` to `<rootDir>/*`.  
**Observed result:** PASS — 1 suite, 4/4 tests.

The tests cover a valid active-admin JWT payload, rejection of a missing/inactive admin by the strategy, expired JWT rejection through `JwtService.verify`, and rejection of a token signed with a different secret.

**Evidence level:** Unit-level strategy and JWT service checks with a mocked repository. The expiry test does not execute the full Passport request/guard pipeline. It does not establish HTTP, browser, revocation, or deployed session acceptance.

**Combined ADM-001 evidence:** 9/9 unit tests passed across Batch 1 and Batch 2.

**Outstanding findings:** inactive accounts can pass `validateUser()` and receive a token; frontend restoration does not explicitly check `exp`; full HTTP/Passport/browser/deployed behavior remains unverified.

**ADM-001 disposition after Batch 2:** PARTIAL — not closed and not release approval.


## QA-05 Execution Record — ADM-002 Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/admin/common/guards/admin-roles.qa-05.spec.ts`
**Result:** PASS — 5/5 tests.

The isolated tests verify allowed and denied roles, matching and missing permissions, and behavior when role metadata is absent. They do not prove guard attachment or endpoint-level authorization.

**Source finding:** `PermissionsGuard` was not found attached to the inspected controllers, while Referrals endpoints declare `@RequirePermissions`. This leaves actual permission enforcement unverified.

**ADM-002 disposition:** PARTIAL. Controller-level enforcement and the full role/access matrix remain open.


## QA-05 Execution Record — ADM-003 Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/admin/users/admin-users.qa-05.spec.ts`
**Result:** PASS — 4/4 tests.

The service unit tests cover duplicate-email rejection, creation of inactive/unverified users with a setup token, default permissions, and selected fields returned by the user list. They do not establish controller/HTTP authorization or acceptance of search, update, and deactivation flows.

**ADM-003 disposition:** PARTIAL. Remaining controller and runtime evidence is not accepted.


## QA-05 Execution Record — ADM-004 Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/safety/controllers/reports-controller.qa-05.spec.ts`
**Result:** PASS — 5/5 tests.

The controller test verifies JWT guard metadata and delegation of listing, confirm, reject, block and unblock actions. The existing `reports.service.spec.ts` was inspected and covers the service API contract, but was not rerun in this batch.

**Findings:** ReportsController has no explicit role guard in the inspected source. The ReportsList frontend supplies the literal `adminId: "system"` for block actions. Actual deployed HTTP authorization and upstream moderation effects remain unverified.

**ADM-004 disposition:** PARTIAL.


## QA-05 Execution Record — ADM-005 Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/executive/intelligence/collectors/raw-data-collector.qa-05.spec.ts`
**Result:** PASS — 2/2 tests.

The collector propagates request failures but merges successful partial snapshots over zero defaults. Missing risk metrics can therefore appear as zero rather than unknown. This is a source-level fail-closed limitation; deployed behavior remains unverified.

**ADM-005 disposition:** PARTIAL.


## QA-05 Execution Record — ADM-006 Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/executive/controllers/revenue-controller.qa-05.spec.ts`
**Result:** 4/4 PASS after strengthening the guard assertion to inspect actual guard classes.

The tests verify JWT guard metadata, absence of role/permission guards, monthly query proxying and upstream error propagation. Source review confirms the frontend page checks executive-panel and analytics permissions, while the API controller itself only enforces JWT. RevenueAnalyzer contains a fixed zero churn placeholder and estimates LTV as ARPU multiplied by six.

No deployed HTTP authorization, upstream financial reconciliation, currency-unit correctness or runtime dashboard acceptance has been demonstrated.

**ADM-006 disposition:** PARTIAL.

## QA-05 Execution Record — ADM-007 Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/growth/controllers/seo-studio-controller.qa-05.spec.ts`
**Result:** 9/9 PASS with explicit Jest module mapping for the `src/` alias.

The test verifies JWT metadata, controller delegation, query/body forwarding, backend proxy calls and upstream error propagation. Source review found no backend RolesGuard or PermissionsGuard on SeoStudioController, while the frontend SEO page checks executive-panel and analytics permissions.

Tests use mocked services/API clients. Real provider connectivity and data provenance, deployed API authorization, personalized recommendation ownership checks and end-to-end dashboard behavior have not been established.

**ADM-007 disposition:** PARTIAL.

### QA-05 / ADM-008 — Debug/Health — Batch 1

- Result: PARTIAL
- Test file: `apps/server/src/infrastructure/controllers/system-health.qa-05.spec.ts`
- Jest: 6/6 PASS.
- Verified: overview and services-status upstream paths; successful payload forwarding; upstream rejection handling (`null`); controller-to-service delegation.
- Source findings: `SystemHealthController` has no explicit route-level guard; `SystemHealthService` converts upstream failures to `null`; the frontend `IssuesList` renders an empty issue list as “system healthy”, including when overview data is unavailable. These findings do not establish whether a global guard protects the routes.
- Not verified: deployed service health, actual upstream data freshness, global guard/permission enforcement, and browser/runtime behavior when data is missing.
- Disposition: PARTIAL. Unit-level proxy behavior passed; accurate operational health reporting and access control remain unverified.

### QA-05 / ADM-008 — Debug/Health — Batch 2

- Result: PARTIAL.
- Admin Panel test: `apps/server/src/infrastructure/controllers/system-health.qa-05.spec.ts` — 15/15 PASS.
- Backend test: `src/admin-api/controllers/system-health.qa-05.spec.ts` — 5/5 PASS.
- TypeScript: Admin Panel web `npx tsc --noEmit --incremental false` PASS; Admin Panel server `npx tsc --noEmit --incremental false` PASS; Backend build typecheck `npx tsc -p tsconfig.build.json --noEmit --incremental false --tsBuildInfoFile /tmp/yarsalam-backend-tsbuildinfo` PASS.
- Security: Backend `SystemHealthController` is protected by `AdminApiGuard`; Admin Panel controller requires `JwtAuthGuard` and `SystemHealthAccessGuard`. The dedicated guard requires both `view_executive_panel` and `view_analytics` and denies missing or malformed permissions. Guard provider registration is covered.
- Upstream behavior: Admin Panel overview and services-status proxy failures now propagate as `BadGatewayException`, rather than returning `null`.
- Backend availability contract: `issuesAvailable` independently reports whether the issues payload is a valid array. An issues endpoint failure does not get represented as a confirmed healthy empty list; metrics availability remains separately represented by `dataAvailable`.
- Frontend: `SystemHealthOverview` includes `issuesAvailable`; the health page distinguishes query errors, unavailable metrics, unavailable issue data and confirmed empty issue results. `ServiceHealthGrid` displays an explicit error/unknown state on query failure. Admin Panel web TypeScript check passed.
- `git diff --check` passed after source changes.
- Evidence boundary: Jest tests use mocked API clients/services, mocked guard dependencies and synthetic data. TypeScript checks establish compile-time consistency, not runtime availability.
- Not verified: real HTTP/Passport execution, deployed JWT and API-key configuration, real `INTERNAL_API_KEY` acceptance, live `ai_ops` connectivity/data freshness, browser interaction/runtime, or deployed monitoring behavior.
- Disposition: PARTIAL. The identified source-level authorization and misleading unavailable-data behavior have been addressed and focused tests passed; deployed integration remains unverified.

### QA-05 / ADM-009 — Backend connectivity — Batch 1

- Result: PARTIAL
- Test file: `apps/server/src/config/backend-connectivity.qa-05.spec.ts`
- Jest: 5/5 PASS.
- Verified: production database configuration rejects missing required variables; configured MySQL connection values are parsed; UserApiClient sends configured base URL, query parameters and x-api-key; backend transport errors propagate to callers.
- Finding: non-production database configuration defaults to localhost/root/admin123/admin_yarsalam when variables are absent. This is a configuration security risk if a non-production environment is exposed.
- Not verified: live MySQL connectivity, deployed Backend reachability, actual API-key acceptance, production environment configuration, and end-to-end Admin Panel to Backend requests.
- Disposition: PARTIAL. Configuration and mocked HTTP client contract passed; live connectivity remains unverified.

### QA-05 / ADM-009 — Backend connectivity — Batch 2

- Result: PARTIAL.
- Changed source: `apps/server/src/executive/services/executive-seo-summary.service.ts`.
- New test: `apps/server/src/executive/services/executive-seo-summary.qa-05.spec.ts`.
- Focused Jest: 2 suites, 7/7 tests PASS (`executive-seo-summary.qa-05.spec.ts` and `user-api-client.service.spec.ts`).
- Admin Panel server TypeScript check: `npx tsc --noEmit --incremental false` completed without errors.
- Verified: Executive SEO summary now uses the shared `UserApiClientService`, which requires the configured Backend URL, API key and actor HMAC secret; the service no longer supplies its own localhost URL or empty API key; successful summary response fields and three-item recommendation limit are preserved; Backend request failures propagate instead of being converted into fabricated zero-valued summary data.
- Existing Batch 1 configuration/client contract evidence remains 5/5 PASS and was not rerun.
- `git diff --check` passed for the Admin Panel source changes before this documentation update.
- Not verified: live MySQL connectivity, deployed Backend reachability, actual API-key acceptance, production/non-production environment configuration, and end-to-end Admin Panel-to-Backend requests.
- Existing non-production database defaults (`localhost`, `root`, `admin123`, `admin_yarsalam`) remain a configuration risk if an exposed environment uses them; no database configuration or credentials were changed.
- Evidence boundary: tests use a mocked UserApiClientService; compile-time checking does not establish live network or database connectivity.
- Disposition: PARTIAL. The Executive SEO connectivity fallback and swallowed-error behavior were corrected and focused tests passed; live integration and database configuration risks remain unresolved.

### QA-05 / ADM-010 — Redis/Qdrant connectivity — Batch 1

**Result: PARTIAL — 7/7 mocked unit tests PASS.**

Test file: `src/ops/ops-health-connectivity.qa-05.spec.ts`

Evidence:
- Redis `PONG`, unexpected response, and rejected connection behavior verified.
- Qdrant upsert/search/delete request sequence verified using mocked `fetch`.
- Qdrant upsert and search HTTP failures correctly report `down`.
- Qdrant cleanup HTTP failure is ignored: the health check still reports `healthy`.
- If Qdrant search fails after upsert, the temporary point is not deleted.
- Qdrant health check uses fixed point ID `999999999`; collision with real data is a potential risk.

Scope limitations:
- All seven tests use mocks; no live Redis or Qdrant connectivity was tested.
- Backend source confirms Redis and Qdrant integration and OpsController health reporting.
- Admin Panel has no direct Redis/Qdrant client implementation.
- Production runtime, collection dimensions/configuration, and actual service availability remain unverified.

Disposition: PARTIAL. No production code or live service data was changed.


### QA-05 Execution Record — ADM-011 through ADM-016 — Mobile release evidence

**Date:** 2026-12-02

- **ADM-011 — PARTIAL:** Artifact checksum manifest validates both APKs, but embedded source commit `06d96845ff993ae6f35a6d95adec12ff50550043` differs from workflow HEAD `8469f4a01289dddf8a0a548726806d8537d6eec2`.
- **ADM-012 — PASS:** Both APKs pass `apksigner verify`; v2 signature and expected certificate SHA-256 fingerprint were confirmed.
- **ADM-013 — PASS:** Signed ARM64 APK installed successfully on the physical Android phone using a clean install.
- **ADM-014 — PASS:** User confirmed successful initial launch without observed startup error. Displayed version `1.0.00` was noted; embedded version metadata was not independently inspected.
- **ADM-015 — PARTIAL:** Emulator login works; physical-phone Backend connectivity remains unverified because the Backend is not deployed/reachable in that test setup.
- **ADM-016 — PARTIAL:** Manual Emulator observations confirm login, profile editing, photo management, primary-photo propagation, like/dislike/report, promotions and recommendations. Message sending is blocked because moderation classifies messages as harmful.

These are bounded observations, not Release Approval. ADM-011 provenance discrepancy and ADM-016 messaging failure remain unresolved. No production code, live financial actions or production data were changed.


### QA-05 Execution Record — ADM-017 — Release traceability — Batch 1

**Date:** 2026-12-02

Captured local Git snapshots:
- Backend: `42adc25e7cc01b910884babbf4e2e98d6d189099` — `fix/auth-device-verification-order-20261130`.
- Mobile: `2574034d3f9d1af65609f962db4afc64a9c01507` — `main`.
- Admin Panel: `ae15ea3d20c8a3e1585ee2c168fd0b4dbe7c042d` — `chore/admin-vps-production-readiness-v2`.

All three working trees contain uncommitted changes and/or untracked files. The signed-release workflow HEAD (`8469f4a01289dddf8a0a548726806d8537d6eec2`) differs from the artifact's embedded `SOURCE_COMMIT.txt` (`06d96845ff993ae6f35a6d95adec12ff50550043`). Therefore, captured HEAD values do not prove exact build or deployment provenance.

**ADM-017 disposition:** PARTIAL — repository snapshots captured; complete source/build/deployment traceability not established.

**QA-05 boundary:** ADM-011 through ADM-017 assessed. No Release Approval is implied; findings from ADM-001 through ADM-010 remain unchanged.

### QA-01 — User Image Moderation Acceptance Boundary

User image acceptance requires all of the following:

- A newly uploaded image starts with `approved=false`, `moderationStatus='pending'`, and `isMain=false`.
- An image may be retrieved or displayed as a profile image only when both `approved=true` and `moderationStatus='approved'`.
- Main-image selection and replacement must reject images that do not satisfy both approval conditions.
- Admin approval sets both `approved=true` and `moderationStatus='approved'`.
- Admin rejection sets `approved=false` and `moderationStatus='rejected'`.
- Covered projections must not expose internal storage paths.

Verification boundary:
- PROFILE-PRIVACY-013..023 passed 23/23 Jest unit tests on 2026-12-02.
- Unit-test success does not prove HTTP authorization, static-file access control, ownership enforcement, or deployed runtime behavior. These remain separate QA-01 checks.
- QA-01 package closure requires all in-scope identity and interaction flows to be assessed; this subsection alone does not close QA-01.
- 2026-12-04 follow-up: image visibility API boundaries were verified with 22 passing Jest tests across PROFILE-PRIVACY-002..008, 009..012, 014..016, and 030..032. The evidence covers controller response projections, moderation filtering, viewer-ID propagation, and removal of the legacy AI-image HTTP controller.
- Scope limitation: mocked HTTP tests do not prove live database authorization or deployed behavior. PROFILE-PRIVACY-009 verifies that the authenticated viewer ID reaches the service; policy enforcement is covered separately by UserImageAccessService tests. Static-file deployment behavior remains a separate verification boundary.
- This evidence supersedes the earlier failing test outcomes for the overlapping assertions, but does not erase their historical records or close QA-01.



## QA-02 — Additional verified evidence (2026-12-03)

- Moderation preview and service regression:
  `npx jest src/moderation/moderation-preview.spec.ts src/moderation/moderation.service.spec.ts --runInBand`
  Result: 2 suites, 12 tests PASS.
- Message acceptance and operationId transport:
  `npx jest src/message/message.qa-02.gaps.acceptance.spec.ts --runInBand`
  Result: 1 suite, 11 tests PASS. Both send and edit paths explicitly assert operationId forwarding to `moderateMessage` with `executionMode='commit'`.
- Mobile message API serialization:
  `npx jest src/api/queries/messages.test.ts --runInBand`
  Result: 1 suite, 3 tests PASS, covering send/edit operationId serialization.
- TypeScript checks: backend build-config check and mobile typecheck completed successfully.
- Edit-path evidence: the dedicated test `forwards the same operationId to moderation when editing a message` verifies operationId forwarding, participant IDs, confirmation flag, commit mode, and persisted edited content.

## D3 — Feed and Suggestion Image Visibility

Evidence marker: IMAGE_VISIBILITY_D3_FEED_SUGGESTION_2026-12-04

- Feed mapping: 4/4 unit tests PASS.
- Suggestion enrichment: 4/4 unit tests PASS.
- TypeScript: `npx tsc --noEmit --incremental false --tsBuildInfoFile /tmp/yarsalam-tsbuildinfo` PASS.
- Only images with `visibility=public`, `approved=true`, and `moderationStatus=approved` may supply Feed images or Suggestion avatars.
- Main-image selection is restricted to eligible public images; fallback is the first eligible public image.
- No eligible image produces an empty Feed image list or a null Suggestion avatar.
- Suggestion candidate ordering remains unchanged.
- Scope limitation: service-level unit tests only; this evidence does not establish full DB-backed or HTTP integration behavior.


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


## QA-05 — Admin Image Moderation — Bounded Implementation Evidence

Evidence marker: `ADMIN_IMAGE_MODERATION_BOUNDED_2026-12-06`

The admin image-moderation workflow now uses dedicated backend endpoints protected by the Admin API key guard and signed admin-actor authentication.

Verified source-level contract:
- Flagged-image listing and per-user image listing use dedicated image-moderation routes.
- Preview delivery uses an authenticated backend stream endpoint, an allowlist of preview sizes, safe filename/path validation, and no-store response headers.
- Approval and rejection use dedicated POST routes.
- Rejection requires a reason.
- Approval/rejection state changes and moderation audit creation are performed within a database transaction.
- Admin actor identity is derived from the authenticated admin session and signed server-to-backend request; it is not accepted from browser input.
- Admin UI preview uses the server API and Blob response rather than direct static image URLs.
- The legacy generic image approve/reject, requeue, and delete paths were removed from the active admin workflow.
- Message moderation remains available through explicit message-only routes.
- The moderation statistics endpoint remains because the admin dashboard actively consumes it.

Execution evidence:
- Backend image-moderation controller suite: 15/15 PASS.
- Admin Panel Server related suites: 30/30 PASS across five suites.
- Remaining privacy/message moderation regression batch after obsolete image-test removal: 6 suites, 23/23 PASS.
- Admin Web TypeScript check: PASS.
- Admin Web ESLint on changed files: zero warnings.
- `git diff --check`: PASS.
- Legacy test-reference search for `approveContent`, `rejectContent`, `getFlaggedImages`, and `flagged-images`: no matches in `src/privacy` test files.

Limitations:
- These results establish bounded unit-test and source-level evidence, not a complete deployed HTTP workflow.
- Real JWT validation, signed actor request through the complete HTTP pipeline, Redis nonce behavior in the deployed environment, real filesystem preview delivery, and browser-to-backend end-to-end behavior remain separate verification boundaries.
- Backend image-moderation service suite: 7/7 PASS; together with the controller suite, Backend image-moderation tests total 22/22 PASS.
- This evidence does not imply QA-05 closure or Release Approval.


### Feed image visibility correction — 2026-12-07

- Feed assembly now applies `UserImageAccessService.filterVisibleImages` with the feed owner ID and viewer ID before selecting the card image.
- The suggestion-candidate path reloads full user entities with `userImages` and merges those images into suggestion records before feed mapping; this addresses the enrichment path that previously omitted the image relation.
- Focused Feed assembler visibility suite: 5/5 PASS (previously executed; not rerun by this cleanup).
- Backend TypeScript check and `git diff --check`: PASS after the Feed implementation.
- Runtime smoke confirmation: after the Backend container restart, the user's home Feed slider displayed the candidate's image.
- Temporary diagnostic logging was removed after the runtime observation.

Limitations:
- Runtime confirmation covers the observed Feed card/image scenario only.
- The focused assembler tests mock the image-access filter; they do not independently prove database-backed reciprocal-chat authorization, block handling, selected-user authorization, or static-URL bypass resistance.
- This evidence does not establish complete Package 2 closure or Release Approval.

### Mobile image visibility — manual runtime verification — 2026-12-07

Manual verification reported by the user:
- `private` to `public`: save succeeded and the selected visibility remained after leaving and reopening the page.
- `public` to `private`: save succeeded and the selected visibility remained after leaving and reopening the page.
- `chat_contacts`: access was manually checked with two accounts, including an authorized and an unauthorized viewer.
- `selected_users`: access was manually checked with two accounts, including selected and non-selected viewers.

Result: MANUAL RUNTIME PASS for the tested visibility settings and viewer scenarios.

Boundary:
- This is user-reported manual runtime evidence, not an automated integration or end-to-end test result.
- Direct access through a raw/static image URL, cache bypass, and immediate revocation under an already cached session are not claimed as independently verified by this entry.
- This entry does not imply complete Package 2 closure or Release Approval.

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

### QA-01 — Admin API Key Guard Regression Evidence

- 2026-12-07: `api-key.guard.spec.ts` and `profile-privacy-036-039.admin-api-key.acceptance.spec.ts` passed together: 2 suites, 9/9 tests.
- Unit coverage: exact configured key accepted; absent configuration, absent/incorrect header, and array-valued header rejected.
- Isolated HTTP coverage: missing key configuration returns HTTP 401; incorrect key returns HTTP 401; configured key returns HTTP 200.
- The previous fail-open condition (`undefined === undefined`) is no longer accepted. The guard now fails closed for missing configuration or missing/invalid header.
- Evidence boundary: unit tests and isolated Nest HTTP test application only. This does not prove real admin identity, profile owner/visitor authorization, DB persistence, or deployed environment configuration.
- Disposition: regression verified; related profile privacy/authorization IDs remain at their existing status until their own acceptance criteria are met.

### QA-01 — ID-011 Complete Profile HTTP Validation Evidence

- Test file: `src/auth/complete-profile.http.qa-01.acceptance.spec.ts`
- Command: `npx jest src/auth/complete-profile.http.qa-01.acceptance.spec.ts --runInBand --no-coverage`
- Result: **1 suite, 14/14 tests PASS**.
- Verified at the HTTP boundary using the application's `ValidationPipe` settings:
  valid profile acceptance; nickname minimum/maximum; `aboutme` and `partner_about` maximum lengths; required and nested birth-date structure; string type checks for date parts; maximum sizes for all four arrays; rejection of unknown fields.
- The `TemporaryOnlyGuard` was overridden with a synthetic temporary user and `AuthService.completeProfile` was mocked. No database or real JWT verification was involved.
- Evidence boundary: HTTP DTO validation is verified. Calendar-date semantics (valid day/month/year combinations) remain unverified.
- Disposition: **ID-011 remains PARTIAL** until the calendar-date contract is defined and verified.


### QA-01 — ID-013 / ID-014 / ID-015 — Recent Similar Users Image Privacy — 2026-12-07

- Test file: `src/users/similarity/user-similarity.image-privacy.qa-01.spec.ts`
- Command: `npx jest src/users/similarity/user-similarity.image-privacy.qa-01.spec.ts --runInBand --no-coverage`
- Result: **1 suite, 4/4 tests PASS**.
- Verified:
  - An unauthorized main image is not selected when an authorized image is available.
  - Avatar is `null` when the viewer has no authorized image.
  - The `SimilarUserResult` contains only the expected result fields; user and image internal fields are not returned.
  - Blocked candidates are excluded before image visibility filtering.
  - The authenticated viewer ID is forwarded to `UserImageAccessService.filterVisibleImages`.
- Evidence boundary: Unit/Mock only. Repository, FeatureStore, relation status, and image access dependencies are mocked. This does not establish real JWT authorization, database behavior, deployed HTTP behavior, or direct static-file authorization.
- Disposition: ID-013, ID-014, and ID-015 remain **PARTIAL**. This batch adds bounded recent-similar evidence and does not replace existing privacy/image evidence or establish complete profile privacy and image-flow acceptance.


### QA-01 — ID-018 / ID-019 — Feed and Suggestions HTTP Controller Boundary — 2026-12-07

- Test file: `src/feed/suggestions.controllers.qa-01.http.acceptance.spec.ts`
- Command: `npx jest src/feed/suggestions.controllers.qa-01.http.acceptance.spec.ts --runInBand --no-coverage`
- Result: **1 suite, 8/8 tests PASS**.
- Shared authentication boundary:
  - Unauthenticated `GET /feed` rejected with HTTP 403.
  - Unauthenticated `GET /suggestions` rejected with HTTP 403.
- ID-018 Feed:
  - Guard-provided user ID is used; a conflicting query `userId` does not override it.
  - Limit is capped at 50; omitted limit defaults to 20; zero/negative limit is clamped to 1.
  - Response follows the mobile `{ success, data, timestamp }` envelope.
  - Service failure is not converted into a successful response; HTTP 500 is returned.
- ID-019 Suggestions:
  - Guard-provided user ID is used; a conflicting query `userId` does not override it.
  - Query limit and city are passed to the service.
  - Response remains a direct array and contains the mobile fields `id`, `nickname`, `age`, `city`, `gender`, and `avatar`.
  - `userImages` is not exposed in the tested response.
  - Service failure is not converted into a successful response; HTTP 500 is returned.
- Evidence boundary:
  - Real Nest HTTP controllers and Supertest were used.
  - `JwtAuthGuard` was replaced with a synthetic header-based guard; real JWT signature, expiry, and revocation are not verified.
  - FeedAssemblerService, SuggestionService, FeedPromotionService, and UserEventService are mocked. Actual repository, DB, relation filtering, and complete service integration are not verified by this batch.
  - The intentional service-failure cases log Nest exception-handler errors while correctly satisfying the expected HTTP 500 assertions.
  - Invalid `limit` handling in Suggestions (`NaN`) was not tested or fixed by this batch.
- Disposition:
  - **ID-018: bounded QA work item closed; status remains PARTIAL.**
  - **ID-019: bounded QA work item closed; status remains PARTIAL.**
  - No further controller-only rerun is required absent a relevant source/configuration change. The remaining integration/runtime limitations are explicitly recorded and are not silently treated as PASS.
  - This disposition does not establish full release approval.


### QA-01 — ID-018 / ID-019 — Feed and Suggestions Service Orchestration — 2026-12-07

- Result: PASS — 3/3 tests.
- Test file: `src/feed/suggestions.services.qa-01.integration.spec.ts`.
- Feed: executed `FeedAssemblerService.buildFeed` with synthetic viewer/candidates; verified candidate-source aggregation, duplicate exclusion, city filtering, moderation eligibility, blocked-user filtering, ordering, promotion insertion and metrics invocation.
- Suggestions: executed `SuggestionService.getSuggestionsForUser`; verified candidate retrieval/scoring orchestration, MMR ordering, city/gender/block/moderation filters, approved-public avatar selection and result limit.
- Invalid user ID: verified fail-closed empty result without candidate retrieval.
- Existing HTTP controller boundary evidence remains applicable: 8/8 PASS.
- Feed runtime smoke evidence remains applicable.
- Scope: service orchestration and HTTP controller boundary using synthetic data and mocked external dependencies.
- Exclusions: no live DB, Redis, Qdrant, provider integration or new deployed-runtime claim. Feed's `PhaseService.get` and `CreditsService.get` were mocked to avoid their possible database writes.
- Disposition: PASS for ID-018 and ID-019 at the tested application/service and controller layers; external infrastructure integration is outside this evidence.


### QA-01 — ID-001 / AUTH-005-RACE-UNIT — Registration Regression — 2026-12-07

- Test: `src/auth/services/auth-registration.service.spec.ts`
- Command: `npx jest src/auth/services/auth-registration.service.spec.ts --runInBand --no-coverage`
- Result: **PASS — 1 suite, 5/5 tests**.
- AUTH-005-RACE-UNIT: duplicate phone insert error maps to HTTP 409.
- Additional regression coverage: AUTH-010, AUTH-011-A, AUTH-011-B, AUTH-012.
- Evidence boundary: Unit/Mock only. No concurrent HTTP requests or live database race was exercised.
- Disposition: ID-001 remains **PARTIAL** pending real HTTP/DB concurrency verification. This run supplements, and does not replace, prior evidence.


### QA-01 — ID-002 Login — 2026-11-30

- Result: **PASS**
- AUTH-017: Correct password — HTTP 201; JWT issued.
- AUTH-018: Wrong password — HTTP 401.
- AUTH-019: Unknown phone — HTTP 404; `NOT_EXISTING_USER`.
- AUTH-004 retest: Blocked account with correct password — HTTP 403; account restored afterward.
- Scope: Recorded HTTP assertions from the Auth Acceptance Test Ledger. No tests were rerun for this reconciliation.
- Limitation: This evidence does not establish rate-limiting or account-lockout behavior; those are not additional ID-002 acceptance assertions in the current specification.


### QA-01 — User Phone Verification Ownership — 2026-12-08

- Test: `src/user-phones/user-phones.service.spec.ts`
- Command: `npx jest src/user-phones/user-phones.service.spec.ts --runInBand --no-coverage`
- Result: **PASS — 1 suite, 1/1 test**.
- Security condition: `UserPhonesService.verifyCode(userId, dto)` scopes the phone lookup by both `phone` and `user.id`.
- Regression assertion: a request from user 10 cannot verify a phone that is not owned by user 10; the service rejects the request with `BadRequestException`.
- Evidence boundary: Unit/Mock only. No real JWT validation, HTTP request, database ownership constraint, or concurrent verification was tested.
- Disposition: **Phone verification ownership unit check PASS**. This evidence does not establish complete phone-verification flow or release approval.


### QA-01 — Registration/Profile Completion Regression — 2026-12-08

- Command:
  `npx jest --runInBand src/auth/services/auth-registration.service.spec.ts src/auth/auth.controller.spec.ts src/auth/complete-profile.http.qa-01.acceptance.spec.ts`
- Result: **PASS — 3 suites, 27/27 tests**.
- `auth-registration.service.spec.ts`: registration regression, selected WhatsApp channel contract, device verification and registration-purpose token assertions.
- `auth.controller.spec.ts`: controller regression suite PASS.
- `complete-profile.http.qa-01.acceptance.spec.ts`: HTTP acceptance suite PASS (14/14).
- TypeScript build check: `npx tsc -p tsconfig.build.json --noEmit --incremental false --tsBuildInfoFile /tmp/yarsalam-backend-tsbuildinfo` completed without errors.
- Evidence boundary: the registration service tests use Unit/Mock coverage. The profile-completion HTTP acceptance suite uses its existing synthetic test setup. This run does not establish real WhatsApp provider delivery, live database persistence, concurrent HTTP registration behavior, or full deployed End-to-End registration.
- Disposition: ID-001 remains **PARTIAL** pending live HTTP/DB concurrency verification. ID-006 remains **PARTIAL** pending real provider verification. ID-008 remains **PASS** within its recorded profile-completion acceptance scope.
- This is a separate 2026-12-08 regression run; the earlier 2026-12-07 AUTH-005-RACE-UNIT result (5/5) is preserved unchanged.


### QA-01 — ID-011 Jalali Birth-Date Calendar Validation — 2026-12-08

- Changed file: `src/auth/dto/complete-profile.dto.ts`
- Test file: `src/auth/dto/complete-profile.dto.acceptance.spec.ts`
- Regression command:
  `npx jest --runInBand src/auth/dto/complete-profile.dto.acceptance.spec.ts src/auth/dto/profile-f-027-boundaries.acceptance.spec.ts src/auth/complete-profile.http.qa-01.acceptance.spec.ts`
- Result: **PASS — 3 suites, 57/57 tests**.
- TypeScript build check:
  `npx tsc -p tsconfig.build.json --noEmit --incremental false --tsBuildInfoFile /tmp/yarsalam-backend-tsbuildinfo`
  Result: **PASS — no TypeScript errors**.
- `git diff --check`: PASS.
- Verified: valid numeric month strings remain accepted for compatibility; Persian month names used by the mobile dropdown are accepted; Esfand 30 in a leap year is accepted; Esfand 30 in a non-leap year, invalid month/day combinations, unknown Persian month names, and non-numeric day values are rejected.
- Validation uses the already-installed `dayjs` and `jalaliday` packages. No dependency versions, database schema, persisted birth-month representation, registration flow, or profile-update flow were changed.
- Evidence boundary: DTO and synthetic HTTP/ValidationPipe tests only. No actual mobile submission/runtime, live database records, or production end-to-end flow was exercised. The acceptance spec file is currently untracked and must be included when staging the intended changes.
- Disposition: Calendar-date validation is now covered at the DTO/HTTP test boundary. **ID-011 remains PARTIAL** until the remaining mobile/runtime and real-data integration boundary is verified.


### QA-01 — ID-014 Profile Authorization Closure — 2026-12-08

- **Disposition: PASS — controller Unit/Mock and source-evidence scope.**
- Existing `src/users/users.controller.spec.ts` covers owner-only profile updates, self-suspension and self-resignation using the authenticated JWT subject, rejection of cross-account legacy suspend/resign requests, and rejection of invalid authenticated user IDs.
- `src/users/similarity/user-similarity.image-privacy.qa-01.spec.ts` provides 4/4 PASS evidence for forwarding the authenticated viewer ID and excluding blocked candidates before image visibility evaluation.
- Admin API-key protection has separate 9/9 PASS evidence; it is not treated as a substitute for user profile ownership checks.
- No new tests or production-code changes were made for this closure.
- **Evidence boundary:** controller Unit/Mock and source review. This PASS does not claim live JWT cryptographic validation, deployed HTTP authorization, or database-backed authorization.
- This closure supersedes the earlier PARTIAL disposition for ID-014 within the stated acceptance scope. No broader image-privacy or image-retrieval acceptance is implied.


### QA-05 / ADM-011 — APK provenance reconciliation — 2026-12-08

**Disposition: PASS — exact source checkout provenance verified.**

GitHub Actions run `44708317969` was inspected using its successful job logs.

- Workflow run `headSha`: `8469f4a01289dddf8a0a548726806d8537d6eec2` (workflow-dispatch commit).
- The `actions/checkout@v5` log explicitly records `ref: 06d96845ff993ae6f35a6d95adec12ff50550043`.
- The runner fetched and checked out that exact commit.
- The runner's `git log -1 --format=%H` returned `06d96845ff993ae6f35a6d95adec12ff50550043`.
- The downloaded artifact's `SOURCE_COMMIT.txt` contains the same SHA.
- Both APK SHA-256 values match the artifact checksum manifest.

The previous discrepancy was a comparison between the workflow-dispatch commit and the separately selected source checkout. It was not evidence that the APK was built from an unidentified commit. This update supersedes the earlier ADM-011 PARTIAL finding.

This PASS establishes the exact source commit used by the recorded build and artifact integrity against its checksum manifest. It does not establish deployment provenance or prove that the installed APK is currently deployed as a production release.


### QA-05 / ADM-001 — Authentication remediation and regression — 2026-12-08

**Disposition: PARTIAL — credential and JWT unit evidence expanded; runtime boundaries remain open.**

- Final focused Jest execution: **3 suites passed, 13/13 tests passed**.
- Suites: `admin-login.qa-05.spec.ts`, `admin-jwt.qa-05.spec.ts`, `auth.service.spec.ts`.
- Verified credential cases include valid credentials, wrong password, unknown account, missing password hash, and rejection of an inactive account before password comparison.
- JWT tests verify active-account acceptance, inactive/missing-account rejection, expired-token rejection, and rejection of a token signed with another secret.
- `validateUser()` now rejects inactive accounts. The focused regression confirms this behavior.
- Jest alias resolution was corrected with `moduleNameMapper` in the Admin server `package.json`; production imports were not changed to resolve this test-runner issue.
- Source inspection confirms the Passport `JwtAuthGuard` is attached to multiple protected controllers. This is source-level evidence only, not a full HTTP/Passport request-pipeline test.
- **Not established:** HTTP login and protected-route behavior in a running server, browser token restoration/expiry handling, token revocation, and deployed authentication.
- No live admin account, production database, or production secret was used or changed.

**ADM-001 disposition:** PARTIAL. The inactive-account credential finding is resolved for the tested path; full authentication/session acceptance remains open.


### QA-05 / ADM-001 — JWT configuration hardening follow-up — 2026-12-08

**Disposition: PARTIAL — security configuration finding corrected; runtime/session boundaries remain open.**

- Focused Jest execution: **5 suites passed, 20/20 tests passed**.
- Suites: `security-config.spec.ts`, `admin-users.qa-05.spec.ts`, `admin-login.qa-05.spec.ts`, `admin-jwt.qa-05.spec.ts`, and `auth.service.spec.ts`.
- `AdminUsersModule` no longer falls back to the hardcoded JWT secret `super-secret`; it now uses the shared `getRequiredJwtSecret(config)` validation used by the authentication module.
- The shared JWT security configuration tests passed, including rejection of an invalid short secret.
- This follow-up supplements the earlier 13/13 authentication regression evidence; it does not replace that historical execution record.
- **Not established:** full HTTP/Passport pipeline, browser token restoration and expiry handling, token revocation, or deployed authentication.
- No production database, live admin account, or production secret was used or changed.

**ADM-001 disposition:** PARTIAL. The insecure module-level JWT fallback is removed and the focused regression suite passes; runtime and session acceptance remain deferred.


### QA-05 / ADM-002 — Referrals permission enforcement follow-up — 2026-12-08

**Date:** 2026-12-08  
**Repository:** `yarsalam/admin-panel`  
**Tests:** `apps/server/src/admin/common/guards/admin-roles.qa-05.spec.ts` and `apps/server/src/growth/referrals/referrals-controller.qa-05.spec.ts`  
**Result:** PASS — 2 suites, 15/15 tests.

**Verified:**
- Existing RolesGuard/PermissionsGuard isolated tests: 9/9 PASS.
- `ReferralsController.createCampaign`, `updateCampaign`, and `deleteCampaign` each attach `PermissionsGuard` and require `manage_referral_campaigns`.
- `ReferralsModule` registers `PermissionsGuard` as a provider.
- Controller-level JWT guard remains present.
- Read-only `getCampaigns` does not acquire the campaign-management permission requirement.
- The permission is already included in the default permission lists for `superadmin` and `marketing`; no role policy was changed.

**Source changes:** Added `PermissionsGuard` to the three mutating Referrals endpoints and registered it in `ReferralsModule`. Added focused metadata acceptance tests. No database or production data was changed.

**Boundaries:** These are isolated guard and NestJS metadata tests, not HTTP/Passport end-to-end authorization. They do not prove the complete role/access matrix, deployed authorization, or policy correctness for other admin controllers.

**ADM-002 disposition:** PARTIAL — the Referrals permission-attachment finding is remediated and verified at metadata level; complete role/access matrix and HTTP authorization remain deferred. This is not release approval.


### QA-05 / ADM-003 — Admin users — Batch 2 — 2026-12-08

**Date:** 2026-12-08  
**Repository:** `yarsalam/admin-panel`  
**Tests:** `apps/server/src/admin/users/admin-users.qa-05.spec.ts` and `apps/server/src/admin/users/admin-users-controller.qa-05.spec.ts`  
**Result:** PASS — 2 suites, 8/8 tests.

**Verified:**
- Existing AdminUsersService tests: 4/4 PASS, covering duplicate-email rejection, inactive/unverified invitation creation, default permissions, and restricted list fields.
- New AdminUsersController tests: 4/4 PASS.
- `update` and `deactivate` return only `id`, `email`, `role`, `permissions`, `isActive`, and `createdAt`; `passwordHash` and `setupToken` are excluded.
- Both update and deactivate return `NotFoundException` for an unknown admin and do not save a missing record.

**Source change:** Controller response objects for update/deactivation were explicitly allowlisted. No entity schema, database, invitation flow, or setup-password flow was changed.

**Evidence boundaries:**
- Tests invoke the controller directly with mocked repository dependencies; no HTTP/Passport pipeline or deployed authorization was exercised.
- No search endpoint or admin-users management page was found in the inspected paths. Search, full UI workflow, request DTO validation, and live HTTP behavior remain unverified.
- Existing role-based controller metadata was inspected, but this batch does not prove runtime authorization enforcement.
- No live admin account, production database, or production secret was used.

**ADM-003 disposition:** PARTIAL. The targeted response-data exposure risk and missing-record behavior are covered by focused tests; full admin-user management acceptance remains deferred.


## QA-05 Execution Record — ADM-004 Batch 2 — 2026-12-08

**Repository:** `yarsalam/admin-panel`

**Tests executed:**
- `src/safety/controllers/reports-controller.qa-05.spec.ts`
- `src/safety/services/reports.service.spec.ts`

**Result:** PASS — 2 suites, 11/11 tests.

**Verified at the admin-panel layer:**
- ReportsController delegates confirm, reject and unblock using the expected identifiers.
- Block action forwards the authenticated JWT actor ID; caller-supplied actor identity is not used.
- Missing or invalid actor identity is rejected by the controller.
- ReportsService contract tests cover listing, status filtering, upstream error propagation and moderation API paths.

**Backend findings retained:**
- `AdminUser.id` belongs to `admin_users`; it is not established as a `User.id`. The backend must not store the admin actor ID in `Block.user`, which references the ordinary `User` entity.
- The current backend unblock operation deletes all `Block` rows for a target user, rather than a specifically identified administrative restriction. This can remove ordinary user-to-user blocks.
- `Report` has `confirmedBy` and `confirmedAt`, but no corresponding rejection actor/time fields. The existing image-moderation audit entity is not a suitable generic report audit.
- The current backend block/unblock and report-action persistence paths have not been verified through deployed HTTP or database integration.

**Evidence boundary:** These 11 tests are admin-panel controller/service tests. They do not prove backend database correctness, durable audit attribution, deployed authorization, or safe administrative block semantics. No database changes or migrations were performed in this batch.

**Disposition:** ADM-004 = PARTIAL. The new panel-layer evidence supplements Batch 1; unresolved backend findings remain open.


## QA-05 Execution Record — ADM-005 Batch 2 — 2026-12-08

**Repository scope:** Backend and Admin Panel

**Admin Panel test:**
- `apps/server/src/executive/intelligence/collectors/raw-data-collector.qa-05.spec.ts`
- Result: PASS — 1 suite, 8/8 tests.

**Verified remediation:**
- Collector accepts complete safety metrics and preserves genuine zero values.
- Missing safety fields and invalid values (null, string, negative, fractional, NaN) are rejected with `BadGatewayException`.
- Upstream request failures propagate without being converted into defaults.
- Backend `IntelligenceSnapshotController` no longer wraps the six safety queries (`reportsToday`, `pendingModeration`, `blockedToday`, `fakeProfileCount`, `verifiedAllCount`, `highRiskCount`) in `safe(..., 0)`. Query failures therefore reject the raw snapshot instead of fabricating zero-valued safety metrics.
- Admin Panel TypeScript check passed with `npx tsc --noEmit --incremental false`.
- Backend build TypeScript check passed with `npx tsc -p tsconfig.build.json --noEmit --incremental false`.
- `git diff --check` passed in both repositories.

**Evidence boundaries:**
- Collector behavior is covered by mocked unit tests; the backend snapshot controller change was source-reviewed and type-checked, but no direct controller test was available.
- No live HTTP/Passport request, deployed backend-to-admin-panel request, real database failure, or deployed dashboard rendering was exercised.
- No database/schema changes were made.
- Admin Panel TypeScript configuration excludes the local `backups` directory so archived source copies are not compiled.

**ADM-005 disposition:** PARTIAL. The fabricated-zero failure mode is remediated at the inspected backend query and collector boundaries. Deployed upstream, HTTP, and dashboard behavior remain unverified.


## QA-05 Execution Record — ADM-006 Revenue authorization follow-up — 2026-12-08

**Repository:** `yarsalam/admin-panel`

**Test:** `apps/server/src/executive/controllers/revenue-controller.qa-05.spec.ts`

**Result:** PASS — 1 suite, 10/10 tests.

**Verified:**
- `RevenueController` retains `JwtAuthGuard` and now attaches the dedicated `RevenueAccessGuard`.
- `RevenueAccessGuard` requires both `view_executive_panel` and `view_analytics`; the check uses AND semantics to match the frontend `withPageProtection` contract.
- Access is denied when either permission is absent, when the user is missing, when the permissions list is empty, or when permissions have an invalid shape.
- `RevenueAccessGuard` is registered in `ExecutiveModule`.
- Monthly revenue proxy query encoding and upstream error propagation remain intact.
- Admin Panel TypeScript check (`npx tsc --noEmit --incremental false`) passed.
- `git diff --check` passed.

**Source changes:** Added `apps/server/src/executive/guards/revenue-access.guard.ts`, attached it to `RevenueController` alongside JWT authentication, and registered it in `ExecutiveModule`. Existing generic `PermissionsGuard` behavior was not changed.

**Evidence boundary:**
- The 10 tests are isolated Jest tests, including direct guard tests, controller metadata checks, module provider metadata, and mocked proxy behavior.
- No real HTTP/Passport request, signed JWT authorization flow, deployed Admin Panel-to-backend request, live revenue data, or deployed authorization was exercised.
- No database, schema, or production data was changed.

**ADM-006 disposition:** PARTIAL. The API-side missing-permission-guard finding is remediated within the tested boundary. HTTP/Passport, live backend authorization, real data, and deployed behavior remain unverified. This is not release approval.


## QA-05 Execution Record — ADM-007 SEO access guard — 2026-12-08

**Repository:** `yarsalam/admin-panel`

**Test:** `apps/server/src/growth/controllers/seo-studio-controller.qa-05.spec.ts`

**Result:** PASS — 1 suite, 20/20 tests.

**Verified:**
- `SeoStudioController` retains `JwtAuthGuard` and now attaches `SeoStudioAccessGuard`.
- The controller serves both executive SEO and Growth SEO Studio pages. The dedicated guard therefore permits either complete permission group:
  - `view_executive_panel` AND `view_analytics`, or
  - `view_growth_panel` AND `edit_content`.
- Both permissions in at least one group are required. Missing users, missing permissions, incomplete groups, and malformed permission values are denied.
- `SeoStudioAccessGuard` is registered in `GrowthModule`.
- Existing controller delegation, proxy paths, query/body forwarding, and tested upstream error propagation remain covered.
- Admin Panel TypeScript check (`npx tsc --noEmit --incremental false`) passed.
- Admin Panel `git diff --check` passed.

**Remediation:** Added a dedicated SEO Studio access guard and attached it alongside JWT authentication. The generic `PermissionsGuard` OR behavior was not changed. The two frontend permission groups are represented as alternatives, while each group's individual permissions are mandatory.

**Evidence boundaries:**
- Jest tests exercise the guard and controller with isolated/mocked dependencies; no real HTTP/Passport request, signed JWT flow, or deployed authorization was exercised.
- Actual backend provider availability, provider response correctness, and live SEO data were not verified.
- Existing service fallbacks and the competitor-changes stub remain outside this authorization remediation; this batch does not establish complete provider-backed dashboard data.
- No database, schema, migration, or production data was changed.

**ADM-007 disposition:** PARTIAL. The missing endpoint-level permission enforcement is remediated within the tested boundary. HTTP/Passport, provider runtime/data, and deployed behavior remain unverified. This is not release approval.


### QA-05 / ADM-010 — Redis/Qdrant connectivity — Batch 2

- Result: PARTIAL.
- Changed source: `src/ops/ops.health.service.ts`.
- Updated test: `src/ops/ops-health-connectivity.qa-05.spec.ts`.
- Focused Jest: 1 suite, 7/7 tests PASS.
- Backend TypeScript build check: `npx tsc -p tsconfig.build.json --noEmit --incremental false --tsBuildInfoFile /tmp/yarsalam-backend-tsbuildinfo` completed without errors.
- `git diff --check` passed.
- Verified: Redis is healthy only for `PONG`; unexpected responses and rejected pings report down. Qdrant upsert/search failures report down. Qdrant cleanup now checks the delete HTTP response and reports down when cleanup fails; regression test verifies HTTP 500 is not reported as healthy.
- Backup: `backups/qa05-adm010-qdrant-cleanup-20261208-190901`.
- Evidence boundary: Redis and Qdrant requests are mocked in the focused test. No live Redis/Qdrant connectivity, real vector-store mutation, deployed service credentials/configuration, or production monitoring behavior was verified.
- Disposition: PARTIAL. The false-healthy cleanup behavior was corrected and bounded tests/typecheck passed; live connectivity remains unverified.



<!-- AI-002-ACCEPTANCE-BOUNDARY-2026-12-10 -->
## AI-002 — Embedding bounded acceptance and execution evidence (2026-12-10)

**Current status: PASS — bounded implementation and QA acceptance.** This status covers the verified development implementation, service chain, Matching semantic retrieval consumer contract, HTTP boundaries, security controls and stored-vector compatibility policy. It is not Production Release Approval.

### Required contract
- Public endpoint: authenticated `POST /ai/embed`.
- Request: JSON object containing `text`, a nonempty string, maximum 10,000 characters after trimming.
- Backend-to-ML endpoint: `POST /api/embed`, with `X-ML-Service-API-Key`.
- ML-to-Embedded-AI endpoint: `POST /embed`, with `X-Internal-API-Key`.
- Successful response: an embedding vector of exactly 384 finite numeric values, nonempty `model_name`, nonempty `model_version`, and `dimension: 384`.
- Backend semantic vector handling rejects invalid/zero vectors and normalizes valid vectors.
- Timeout and unavailable/invalid-provider behavior must be explicit. No fabricated vector or silent compatibility fallback is accepted.
- Trace ID must be validated/generated by Backend trace context and propagated to ML; response must expose it.
- Model/version metadata must be retained and used to prevent incompatible vector comparisons.
- Semantic Matching retrieval must call the metadata-bearing embedding service and filter Qdrant candidates by exact model name, model version and dimension; the current user is excluded.
- Feature Store refresh HTTP access must fail closed through `AdminApiGuard`.

### Evidence recorded
- Live ML-to-Embedded-AI request: HTTP 200; 384 finite values; model `/app/models/minilm-model`; version `minilm-local-v1`.
- Live authenticated Backend `POST /ai/embed`: HTTP 201; valid 384-element finite vector and required model metadata.
- Unauthenticated Backend request: HTTP 401.
- Authenticated trace request: response `X-Trace-Id` exactly matched `ai002-live-synthetic-002`.
- Runtime service-key presence checks: 7/7 PASS.
- Backend focused Jest run: 9 suites / 45 tests PASS, including semantic upsert metadata, collection compatibility, semantic retrieval filters, HTTP DTO boundaries and fail-closed Feature Store refresh endpoint authorization.
- Additional Feature Store refresh-safety test: 1 suite / 1 test PASS; when canonical Metrics are unavailable, the prior snapshot is preserved and repository/Qdrant/semantic embedding writes are skipped.
- HTTP DTO negative cases: 11/11 PASS, including missing auth, empty/whitespace text, invalid JSON value types, oversized text and unknown properties.
- Python ML embedding client contract: 10/10 PASS.
- Embedded AI internal-auth tests: 8/8 PASS.
- AI moderation embedding-auth tests: 7/7 PASS.
- AI assistant embedding-auth test: 1/1 PASS.
- AI backlink embedding-auth test: 1/1 PASS.
- Backend TypeScript check: PASS at its recorded execution point before the final refresh-safety test was added. The final typecheck must be recorded separately if rerun.
- `git diff --check`: PASS at recorded execution points; the new untracked test file was separately executed successfully.

### Matching consumer and Qdrant compatibility policy
- `VectorSearchService.findSemanticUsers()` calls `SemanticEmbeddingService.embedTextWithMetadata()` and queries the semantic Qdrant collection using exact `model_name`, `model_version` and `dimension` filters; it excludes the requesting user.
- The semantic collection contract is 384 dimensions with Cosine distance. Missing collections may be created; incompatible existing collection dimensions/distance are not automatically deleted or recreated.
- Semantic upsert uses the stable `userId` as the point ID and writes current model/version/dimension metadata. A successful upsert for that user replaces the point at the same ID.
- Existing legacy points without required metadata are excluded from semantic retrieval rather than mixed with current-version vectors. They are not automatically deleted or migrated.
- The scheduled refresh runs every 35 minutes and selects at most 1,000 active users whose `lastActive` is within seven days. It is not a guaranteed full-collection backfill.
- Re-embedding is lazy and per-user: a selected user's successful `refreshSingle` can update their semantic point. If canonical Metrics are unavailable, refresh returns before snapshot or vector writes; the existing state is preserved. If semantic embedding fails after the structured snapshot and vector are saved, the failure is logged and the structured state remains.
- A focused test verifies that missing Metrics cause no repository save, structured Qdrant upsert or semantic embedding call. This is a bounded safety test, not a live Qdrant migration test.

### Evidence limitations and release boundary
- The live JWT used a synthetic subject and short expiry. It verified signature, expiry, guard and revocation-path integration without creating a user account or database record.
- HTTP 201 is the successful NestJS POST status; it must not be misclassified as failure.
- Matching consumer callsite and query contract are verified at the Backend service/test boundary; end-to-end recommendation ranking quality and Mobile presentation are not established by AI-002.
- Legacy vectors without metadata may remain indefinitely if their users are not selected for refresh or refresh cannot obtain canonical Metrics. No guaranteed all-user backfill, migration, deletion or re-index was performed.
- No production deployment, production DB write, real-user-data test, or Production rollout verification was performed.
- Production configuration, monitoring, capacity and rollout remain separate release gates and are not implied by this bounded AI-002 PASS.
- AI-001 Recommendation/Ranking remains a separate criterion and is not closed by AI-002.

### Disposition
**AI-002: PASS — bounded implementation and QA acceptance.** The defined development acceptance criteria are met within the evidence boundaries above. Production Release Approval is not granted by this disposition.

### Non-rerun policy
Retain the passing evidence above. Do not repeat unchanged PASS tests or runtime checks. Re-run only when relevant source, configuration, model, contract or environment changes invalidate the evidence.


### QA-02 / COM-015 — MySQL report-action transaction evidence — 2026-12-13

**Date:** 2026-12-13  
**Repository:** `yarsalam/backend`  
**Integration test:** `src/report-block/report-block.mysql.integration.spec.ts`  
**Database:** isolated MySQL database `yarsalam_report_test_20261213` on `127.0.0.1:13307`.

**Result:** PASS — 1 suite, 6/6 tests.

**Verified against real MySQL:**
- Confirm commits report status, `AdminReportAction` receipt, `PartitionedEvent`, and `EventOutbox` atomically.
- Reject commits report status, receipt, Event, and Outbox atomically.
- Three distinct confirmed reporters trigger the configured three-day system-generated Admin Block.
- Concurrent requests with the same `operationId` replay without duplicate effects.
- Reusing an `operationId` with a different payload is rejected.
- Failure during Event insertion rolls back report status and receipt.

**Additional checks:**
- Backend TypeScript build check passed:
  `npx tsc -p tsconfig.build.json --noEmit --incremental false --tsBuildInfoFile /tmp/yarsalam-backend-tsbuildinfo`
- Post-test cleanup verified: synthetic users, reports, receipts, events, outbox rows, admin blocks, and block actions all have count zero.
- No production database was accessed or modified. The manual migration was not executed.

**Evidence boundary:** This is isolated MySQL integration evidence for the service transaction and persistence behavior. It does not establish deployed HTTP/Passport behavior, live Admin Panel-to-Backend integration, production schema migration, production credentials/configuration, or production runtime behavior.

**Disposition:** COM-015 remains PARTIAL. The real-MySQL transaction and idempotency gap covered by these scenarios is now verified; HTTP and deployed integration remain unverified. This supplemental evidence does not reopen or change the previously recorded QA-02 closure decision.

<!-- AI-004 PACKAGE 1 — CONSENT EPOCH — 2026-12-15 -->
## AI-004 — Consent epoch package evidence — 2026-12-15

**Acceptance scope covered by this package**
- A text OCEAN assessment must be associated with the exact consent epoch under which analysis began.
- Persistence must compare the captured epoch with current consent while holding the user row lock.
- Revocation followed by re-grant must not make an older assessment current or Matching-eligible.
- Replacing the current assessment must preserve the prior assessment in history.
- Re-grant must establish a distinct epoch.

**Recorded implementation reference:** `yarsalam/mobApp`, branch `ai-004/personality-matching`, commit `9d70d6c4ead05fb63829bf5b815fb7372862c2fd`.

**Executed evidence**
- `npx jest src/personality/personality.service.spec.ts --runInBand` — PASS, 1 suite, 17/17 tests.
- `npx tsc -p tsconfig.build.json --noEmit --incremental false --tsBuildInfoFile /tmp/ai004-package1-tsbuildinfo` — PASS.
- `git diff --check` — PASS.

**Evidence boundary:** Jest evidence is targeted Unit/Mock coverage. TypeScript validation establishes build-time type correctness only. This package does not establish deployed HTTP/JWT behavior, mobile integration, production database behavior, Cache/Redis/Qdrant invalidation, sentiment/emotion read-path privacy, account resignation/suspension access controls, or full Matching/runtime correctness.

**Disposition:** This package's bounded implementation and checks are recorded. AI-004 remains OPEN pending its separately scoped remaining packages and acceptance evidence. No release approval is implied.

<!-- AI-004-PACKAGE-2-ACCOUNT-ACCESS-2026-12-15 -->
## AI-004 Package 2 — Account Access acceptance criteria — 2026-12-15

Ordinary user access must require both `status === 'active'` and `isCompleted === true`. Null, unknown, invalid, `admin_blocked`, `suspended`, and `resigned` states must not gain ordinary-user access.

Registration continuation is a separate temporary flow:
- Existing incomplete account continuation is allowed only for `status === null` and `isCompleted === false`.
- `isCompleted === true` at registration step 1 returns HTTP 409 Conflict.
- Any other invalid completion state or non-null/unknown account status is rejected.
- Verification must reject invalid account state before OTP completion side effects or temporary-token issuance.
- Successful profile completion must atomically transition the account to `active` and `isCompleted === true`.
- Temporary credentials must not authorize ordinary API access; admin access is separately controlled.

Evidence recorded on 2026-12-15: registration Unit/Mock suite 18/18 PASS; TypeScript build check and `git diff --check` PASS. These results do not establish HTTP or real DB acceptance.

**Acceptance remains open pending HTTP and isolated MySQL integration evidence.**


<!-- AI-004-PACKAGE-2-HTTP-MYSQL-2026-12-15 -->
### AI-004 Package 2 — Account Access: supplemental acceptance evidence (2026-12-15)

The Package 2 acceptance record is supplemented by:
- HTTP acceptance suite: `account-access.http.qa-01.acceptance.spec.ts` — 12/12 PASS.
- Isolated MySQL integration suite: `user-crud.account-access.mysql.qa-01.integration.spec.ts` — 4/4 PASS.
- TypeScript build check and `git diff --check` — PASS.
- Source commit: `87fb339`.

HTTP scenarios verify that ordinary JWTs cannot use the temporary registration completion endpoint, temporary JWTs cannot use ordinary endpoints, and ordinary access is rejected after account state changes to suspended, resigned, admin-blocked, unknown, null-status, or incomplete states. The temporary registration token is accepted only for the null-status/incomplete registration flow and rejected after activation.

MySQL scenarios verify activation of a valid incomplete registration, rejection of invalid account states without DB mutation, filtering of caller-controlled protected fields, and single-winner behavior for concurrent completion attempts.

**Qualification:** The MySQL test uses a restricted EntitySchema projection against a disposable MySQL 8.0.46 database. It does not validate the full production User entity/relations, production migrations, deployed credentials/configuration, or production runtime. HTTP dependencies are exercised in a NestJS/Supertest test module; this is not deployed-environment end-to-end verification.

**Disposition:** Package 2 bounded HTTP and MySQL evidence is recorded. AI-004 remains OPEN pending the other scoped packages and their acceptance evidence. No release approval is implied.

<!-- AI-004-PERSONALITY-UNIT-24-2026-12-15 -->
## AI-004 — Personality service verification — 2026-12-15

Bounded backend verification recorded for test-fix commit `7272f20`:
- `src/personality/personality.service.spec.ts` — PASS.
- `src/personality/questionnaire/bfi29-fa.config.spec.ts` — PASS.
- `src/feature-store/feature-store.service.spec.ts` — PASS.
- Total: **3 suites, 24/24 tests PASS**.
- `npm run build` / `nest build` — PASS.

The evidence fixture now follows the source-indexed quote contract (`sourceIndex`, `quote`). Production quote verification, consent checks, and Tier-C eligibility controls were not relaxed.

Acceptance remains bounded to the named unit suites and build. No HTTP/E2E, operational database/cache/vector-store, scientific validation, or production-readiness claim is made. BFI-29 remains provisional and excluded from Matching until independent Tier-C validation. AI-004 remains OPEN.

<!-- AI-004-STRICT-ANALYSIS-CONSENT-REFRESH-2026-12-17 -->
## AI-004 — Strict personality analysis and consent refresh — 2026-12-17

**Implementation reference:** `yarsalam/mobApp`, branch `ai-004/group4-matching-source-tests`, commit `7b67e37c95f7efb2b7d2ddaa0214741a6f07e9ff`.

### Scope recorded

- Strict LLM execution for personality text analysis; provider absence/failure does not silently fall back to rule-based output.
- Maximum 30 eligible user messages and 30 assistant prompts for the bounded text evidence path.
- Questionnaire consent revocation propagates to dependent Matching consent when applicable.
- Matching consent changes trigger the feature refresh event after persistence; revocation remains persisted if refresh fails.
- Sentiment/emotion POST routes are JWT-guarded; service paths check account eligibility, text consent, eligible messages and consent epoch before and after AI processing.

### Verification

- Focused Jest: **6 suites, 59/59 tests PASS**.
- `npx tsc --noEmit --incremental false`: **PASS**.
- `git diff --check`: **PASS**.
- Commit and upstream branch SHA verified equal: `7b67e37c95f7efb2b7d2ddaa0214741a6f07e9ff`.

### Qualification

The Jest evidence is bounded Unit/Mock coverage. Cache-key separation by consent epoch is not proof of physical Redis deletion. Event-handler/unit evidence is not proof of successful real Redis/Qdrant invalidation or end-to-end stale-vector protection. The route guards and service checks are source-review findings, not a substitute for deployed HTTP acceptance.

Text assessment history is retained; an assessment from an invalidated consent epoch is excluded from current valid exposure/use rather than physically deleted.

BFI-29 remains provisional and unvalidated for Tier-C Matching. Production database/runtime, full pairwise Matching behavior, and release readiness are not established. **AI-004 remains OPEN.**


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

### Implementation scope

- Matching-consent revocation emits a FeatureStore event after consent persistence.
- FeatureStore uses a per-user Redis lock to serialize revocation with the relevant feature-vector writes.
- Revocation preserves the existing `user_vectors` Qdrant point and clears only the five personality dimensions; non-personality dimensions and point payload are retained.
- Preference-vector updates re-check Matching eligibility under the same lock. Eligibility lookup failure fails closed by writing a zero personality vector.

### Bounded verification

- `src/feature-store/feature-store.personality-consent-revocation.ai-004.spec.ts`: **1 suite, 5/5 tests PASS**.
- `npx nest build`: **PASS**.
- `git diff --check`: **PASS**.
- `npx tsc --noEmit --incremental false`: **not clean**; reported existing errors in `admin-actor.guard.spec.ts` (missing Jest globals) and `moderation-preview.spec.ts` (outdated constructor argument count). No errors were reported in the changed AI-004 source files or the new focused test in that run.

### Evidence boundary and disposition

The focused tests use mocks. They do not establish successful operation against live Redis or Qdrant, distributed lock behavior under real concurrency, deployed HTTP behavior, or production stale-vector protection. The Nest build establishes compilation/build success, not runtime acceptance.

AI-004 remains **OPEN**. This entry does not imply production readiness or release approval.

<!-- RELEASE-1-PACKAGE-0-15-SPEC-2026-12-17 -->
## Release-1 execution gates and Package 0–15 sequence — 2026-12-17

The owner-approved package sequence is the release execution order; existing QA workstreams remain the dependency map. Packages 0–3 prepare Release-1, Package 4 is Release-1 deployment/acceptance, Packages 5–14 complete the remaining scope incrementally, and Package 15 is Full Acceptance.

| Package | Scope |
|---|---|
| 0 | Baseline: Backend/Mobile/Admin branch, HEAD, dirty worktree, 41 identifiers, 17 Packs, evidence boundaries, Release-1 blockers and five-document reconciliation. |
| 1 | Matching core: AI-001, AI-002, AI-003, AI-020, AI-035; existing retrieval → RevenueScorer → MMR path, feature availability, pairwise personality eligibility and ranking invariants. |
| 2 | API/security/config: AI-001, AI-020, AI-036; Nest/Python contracts, JWT identity, DTO/limits, service credentials and explicit unavailable states. |
| 3 | Mobile/Admin primary AI connection: AI-001, AI-022, AI-026, AI-033, AI-036; stable contracts only, with unavailable/incomplete features hidden or honestly represented. |
| 4 | Release-1 deployment and acceptance. |
| 5 | Personality and Matching Consent (AI-004). |
| 6 | Assistant and Conversation Intelligence. |
| 7 | Safety, Moderation and Verification. |
| 8 | Feedback and Model Learning. |
| 9 | SEO and AEO. |
| 10 | Support Intelligence. |
| 11 | Monetization and Revenue. |
| 12 | AI Ops and secure configuration. |
| 13 | Audience Intelligence (AUD-001..AUD-005). |
| 14 | Remaining advanced product features. |
| 15 | Full Acceptance for AI-001..AI-036, AUD-001..AUD-005 and all 17 Packs. |

### Package 1 evidence recorded on 2026-12-17
- VectorSearch, RevenueScorer and MMR: **3 suites / 12 tests PASS**.
- Feed/Suggestions orchestration QA-01: **1 suite / 4 tests PASS**.
- Aggregate: **4 suites / 16 tests PASS**.
- All results are bounded Unit/Mock or service-orchestration evidence. They do not prove deployed HTTP, real MySQL, live Redis/Qdrant, Python provider runtime or production ranking quality.
- The active Suggestions path is `GET /suggestions` → retrieval → RevenueScorer → MMR → enrichment/filtering → Mobile SuggestionsList.
- Missing/ineligible personality must not penalize Matching. FeatureStore eligibility wiring still needs real infrastructure/consumer acceptance.
- RevenueScorer's fallback probabilities (0.2/0.3/0.1), neutral 0.5 defaults for missing vectors and default trust value require an explicit missing-data policy and regression tests. The current LTV-separation test does not independently test `purchaseProbability` isolation.
- BFI-29 is mounted in Mobile Settings, but the inspected Backend Personality controller/module did not expose its questionnaire endpoints or persistence writer. Treat as bounded SOURCE GAP; keep BFI-29 provisional and `matchingEligible=false`. Hide/feature-gate the active card for Release-1 until its Backend contract and HTTP acceptance exist.

**No status promotion:** AI-001 remains OPEN, AI-004 remains OPEN, AI-035 remains PARTIAL. Unit/service PASS does not close an identifier or authorize Release-1.


<!-- PACKAGE-1-MATCHING-SOURCE-AUDIT-2026-12-18 -->
## Package 1 — Source-audit findings and required implementation gates — 2026-12-18

Audited `yarsalam/mobApp` branch `fix/auth-device-verification-order-20261130` at `26405286d865e93491b839e3ed4910c2120983ac`. The six scoped Suggestion source/spec files were reported clean locally; unrelated worktree state was not certified.

1. **Hard constraints are currently late.** Retrieval filters active accounts and target gender, but `SuggestionService` applies block, moderation (`canAppearInFeed`) and optional city checks in `enrichResults()`, after RevenueScorer and MMR. Package 1 requires these hard constraints before ranking. QA-01's mocked output filtering is not evidence of pre-ranking exclusion.
2. **Probability defaults need evidence semantics.** RevenueScorer uses 0.2/0.3/0.1 for invalid/missing match, response and purchase probabilities. The feature entity defaults these columns to zero, while metrics can emit zero when no denominator exists. Add explicit evidence/observation semantics before treating a zero as measured evidence or an absent value as a prior.
3. **Optional feature weights need normalization.** Missing behavior/geo vectors can become neutral 0.5 fits; trust can default to 50; preference fit can substitute profile data. Current active-weight normalization excludes personality only. Define which dimensions are truly observed and normalize only over available evidence.
4. **MMR needs missing-segment invariants.** Its base representation zero-fills optional segments to fixed width; unavailable base comparisons use neutral 0.5 similarity. Preserve the existing pairwise rule: personality affects a pair only when both users have eligible non-zero five-axis evidence. Add tests for missing ordinary features so zero-fill does not create artificial diversity/similarity.
5. **Current bounded tests remain unchanged:** 4 suites / 16 tests PASS (3 suites / 12 tests for retrieval/scoring/MMR and 1 suite / 4 tests for mocked Feed/Suggestions orchestration). No new execution is claimed by this audit.

**Required Package 1 acceptance additions:** assert blocked, moderated and city-ineligible candidates are removed before `scoreBatch` and MMR; assert absent/invalid probability and feature evidence does not silently become fabricated scoring input; independently test that changing purchase probability/LTV cannot change compatibility or decision ranking; retain pairwise personality tests.

**Status:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No identifier promotion or release approval.

<!-- PACKAGE-1-HARD-CONSTRAINT-PREFILTER-2026-12-18 -->
## Package 1 — Hard constraints before ranking implementation — 2026-12-18

**Base Backend HEAD:** `2f235e212a9babb17497c50103ca52f8ef0d5315`
**Changed local files:**
- `src/suggestion/suggestion.service.ts`
- `src/feed/suggestions.services.qa-01.integration.spec.ts`

The Suggestions flow now performs candidate eligibility checks before RevenueScorer and MMR. The prefilter rejects invalid/duplicate/self IDs, missing or inactive users, target-gender mismatches, optional-city mismatches, blocked relations and users failing `canAppearInFeed()`. Candidate retrieval order is preserved. Errors during the eligibility lookup fail closed. Final checks remain in enrichment to catch eligibility changes between ranking and response construction.

### Executed verification
- QA-01 + VectorSearch + RevenueScorer + MMR: **4 suites / 16 tests PASS**.
- Build TypeScript check using `tsconfig.build.json`: PASS.
- Prettier check for both changed files: PASS.
- `git diff --check`: PASS.

### Remaining acceptance boundaries
- Current QA-01 regression proves blocked, wrong-gender and non-feed-eligible candidates are excluded before Scorer/MMR.
- Add a dedicated wrong-city pre-ranking assertion and explicit lookup-failure regression coverage.
- Missing/invalid probability and feature evidence, available-feature weight normalization, purchase-probability ranking isolation, and MMR missing-segment behavior remain open.
- No live HTTP, database, Redis, Qdrant, emulator or production-quality acceptance is inferred from these tests.

**Status:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No release approval.

<!-- PACKAGE-1-HARD-CONSTRAINTS-EXECUTION-2026-12-18 -->
## Package 1 — Hard-constraint implementation and verification — 2026-12-18

### Required behavior now implemented
The Suggestions pipeline applies hard eligibility constraints before ranking:
1. Candidate IDs are sanitized, deduplicated and the requesting user is excluded.
2. Candidate records must exist and have active account status.
3. Target gender and optional city constraints are enforced when supplied.
4. Effective relation data must exist for every candidate; incomplete relation batches fail closed.
5. Blocked candidates and candidates failing `canAppearInFeed()` are excluded before RevenueScorer and MMR.
6. User/relation lookup failures fail closed and do not proceed to scoring.
7. Final enrichment independently rejects missing or blocked relation records.

Eligible candidate order is retained.

### Verification record
- Focused Jest command covering QA-01, VectorSearch, RevenueScorer and MMR: **4 suites / 20 tests PASS**.
- QA-01 includes additional cases for incomplete pre-ranking relation data, user lookup failure, relation lookup failure and incomplete final relation data.
- Prettier completed for `suggestion.service.ts` and `suggestions.services.qa-01.integration.spec.ts`.
- TypeScript check: `npx tsc --noEmit --incremental false -p tsconfig.build.json` — **exit 0**.
- `git diff --check` — **exit 0**.

### Acceptance boundary
These results establish focused local Jest and TypeScript evidence only. They do not establish live HTTP/API acceptance, real database behavior, Redis/Qdrant integration, Mobile runtime acceptance, deployed operation or production ranking quality.

### Outstanding gates
Probability provenance and no-observation semantics, available-feature-only score normalization, purchase-probability/LTV isolation, MMR missing-segment behavior, live infrastructure and HTTP-to-Mobile acceptance remain open.

**Status:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No status promotion or release approval.

## Package 1 — Additional execution evidence (2026-12-18)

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
**Acceptance status: IN PROGRESS.**

The local implementation now enforces preference provenance boundaries:
- No profile-vector fallback for missing preference evidence.
- Zero positive/negative counts mean no historical component evidence.
- Legacy combined preference data with historical counts is preserved as combined retrieval data, not relabeled as positive.
- New learning against ambiguous legacy-only data fails closed and requires a separately reviewed manual migration.

Scoring behavior:
- Compatibility uses available preference, profile, personality, behavior and geographic evidence with available-weight normalization.
- Missing/invalid evidence is not replaced with fabricated scores.
- Revenue probabilities and business signals remain unavailable until their observation provenance can be established; default numeric zeros are not treated as proof of measured outcomes.

Verification on 2026-12-18: 6 Jest suites and 38 tests passed; `npx tsc --noEmit --incremental false -p tsconfig.build.json` passed; `git diff --check` passed.

Not covered: live API/HTTP flow, real database persistence, Redis locking/cache behavior, Qdrant integration, or Mobile acceptance of `GET /suggestions?limit=...`. These require separate acceptance evidence.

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
## Package 1 — HTTP query boundary and Mobile request-state verification — 2026-12-18

### Verified behavior
- `GET /suggestions` normalizes invalid and blank limits (`limit=abc`, `limit=`, and whitespace-only `limit=%20%20`) to `undefined` rather than propagating `NaN` or an empty value; the service applies its existing default of 20 and clamps effective values to 1..100.
- QA-01 HTTP acceptance: **11/11 tests PASS**, including authentication-guard boundary, guarded user ID, response contracts, non-finite limit fallback, and service-error propagation.
- Mobile `LoadingWrapper` tests: **4/4 PASS** for loading skeleton, request error, successful empty response, and stale-data preservation on failed refresh.
- Backend build TypeScript check, Mobile TypeScript check, and both repositories' `git diff --check`: PASS.

### Test boundaries
- Backend HTTP tests use a synthetic test guard and mocked service dependencies; they do not prove real JWT validation or live service/database behavior.
- The four Mobile tests exercise `LoadingWrapper`; they do not independently prove retry wiring in `SuggestionsList` or `FeedSlider`, nor actual device rendering.
- Live MySQL, Redis, Qdrant, deployed API, and HTTP-to-Mobile integration remain unverified.
- Package 1 remains IN PROGRESS; this checkpoint does not promote AI identifiers or authorize Release-1 / Full Acceptance.

### HTTP invalid-limit input coverage clarification
- Explicit cases: `limit=abc`, `limit=`, and `limit=%20%20` (whitespace-only). All pass `undefined` to the service, preserving the service-owned default and clamp.

<!-- PACKAGE-1-MOBILE-RETRY-WIRING-2026-12-18 -->
## Package 1 — Mobile Feed and Suggestions retry wiring — 2026-12-18

### Verified behavior
- Feed retry calls `refreshFeed`; the component uses `isRefreshing` to show loading while a request is in flight.
- Suggestions retry calls `refetch`; the component uses `isFetching` to show loading while a request is in flight.
- With no existing data, the loading state takes precedence over the stale request error during retry.
- Existing content is preserved when data is already available.
- Focused Mobile tests: **2/2 suites, 8/8 tests PASS** (`LoadingWrapper.test.tsx` and `FeedRetry.acceptance.test.tsx`).
- Mobile TypeScript check (`npx tsc --noEmit`): PASS.
- Mobile `git diff --check`: PASS.

### Test boundaries
- The retry acceptance suite uses mocked hooks and React test renderer; it verifies component wiring, not real network requests.
- No physical-device/runtime rendering, live authentication, deployed API, database, Redis, Qdrant, or HTTP-to-Mobile end-to-end acceptance is claimed.
- This checkpoint changes no backend implementation or database state.
- Package 1 remains IN PROGRESS; no AI identifier promotion or Release-1 / Full Acceptance approval is implied.

<!-- PACKAGE-1-MOBILE-BACKEND-RUNTIME-2026-12-18 -->
### Package 1 — Mobile-test Backend runtime checkpoint (2026-12-18)

Evidence:
- `Report.confirmedBy` has an explicit nullable `varchar(128)` TypeORM declaration in the local working tree. Remote baseline `c545cae` has not yet received this change.
- `npx jest --runInBand src/report-block/report-block.qa-02.acceptance.spec.ts`: 1 suite / 33 tests PASS.
- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS.
- `git diff --check`: PASS.
- Mobile-test Backend started successfully; `GET /ops/health` returned 200. MySQL and Redis were healthy.
- Overall health was `critical` because Qdrant was unavailable. The scheduled admin block expiry job reported missing table `admin_user_blocks` in the mobile-test database.
- Unauthenticated Feed and Suggestions requests returned 401, confirming the JWT guard boundary only.

Limitations:
No authenticated Feed/Suggestions request, real mobile request, emulator acceptance, Qdrant-backed retrieval, or schema migration has been verified. Do not treat startup or unauthenticated 401 checks as release acceptance. Package 1 remains IN PROGRESS.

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
## Package 1 — Additional runtime acceptance evidence (2026-12-18)

### Verified environment and scope
- Mobile emulator API base URL: `http://10.0.2.2:5001`.
- Backend: main `backend` container.
- MySQL database: `yarsalam` (not `yarsalam_mobile_test`).
- The reviewed manual DDL `database/manual-migrations/20261218_create_admin_user_blocks.sql` was applied to `yarsalam` after a verified database backup.
- `admin_user_blocks` and `admin_user_block_actions` were verified, including their foreign keys; both initially contained zero rows.
- `DB_SYNC=false` remained in effect.
- Backend `/ops/health`: HTTP 200, `overall: healthy`.
- Manual Mobile acceptance reported by the user: profile opened successfully; logout and subsequent login succeeded.

### Acceptance boundary
The above confirms bounded local infrastructure recovery and the reported profile/authentication smoke flow only. It does not prove authenticated Feed/Suggestions acceptance, all product flows, AI-001/AI-004/AI-035 completion, or Release acceptance. Historical references to `yarsalam_mobile_test` remain historical and must not be used as evidence for the active emulator path.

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
## Package 1 — Publication and validation boundary (2026-12-19)

The backend branch was successfully published to `origin/fix/auth-device-verification-order-20261130` at `b6fc07e40d381040ce1398a9c7814a1b344d0ea9` (163 commits; fast-forward, no force push). The committed comparison contained 59 files, 6609 insertions and 786 deletions. The committed diff whitespace check passed.

This publication is not a substitute for runtime acceptance. Full MySQL/Redis/Qdrant integration, deployed authenticated API verification, and real emulator/device consumption remain unverified unless separately evidenced. Package 1 status remains **IN PROGRESS**.

<!-- LOCAL-BOUNDED-VERIFICATION-2026-12-24 -->
## Package 1 and AI-004 — Local verification addendum (2026-12-24)

This addendum records executed regression evidence without changing the original Release QA acceptance criteria.

### Package 1 — Suggestions regression batch

The following Backend suites passed:

- `src/suggestion/retrieval/vector-search.service.spec.ts`
- `src/suggestion/scoring/revenue-scorer.service.spec.ts`
- `src/feed/suggestions.services.qa-01.integration.spec.ts`
- `src/feature-store/feature-store.service.spec.ts`

Result: **4 suites / 42 tests PASS.**

Acceptance layer: unit/mock and service orchestration.

### AI-004 — Tier-C Matching regression batch

The following Backend suites passed:

- `src/personality/personality-independent-matching-consents.qa-05.spec.ts`
- `src/personality/personality-matching-source-routing.qa-04.spec.ts`
- `src/personality/ai004-group5-shared-matching-and-auxiliary.qa-04.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.matching.qa-05.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.http.qa-06.spec.ts`

Result: **5 suites / 31 tests PASS.**

The Tier-C test fixtures use the canonical `personalityMatchingQuestionnaireConsent` metadata field. The controller test uses a synthetic test identity and does not replace deployed authentication acceptance.

### Static verification

- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS, exit 0.
- `git diff --check`: PASS.

### Acceptance criteria remain unchanged

The above results do not replace:
- Live MySQL, Redis, and Qdrant verification.
- Deployed authenticated Feed/Suggestions HTTP acceptance.
- Real Mobile/emulator end-to-end acceptance.
- Production concurrency and race-condition verification.
- Remaining product-level exit criteria.

AI-001 remains OPEN; AI-004 remains OPEN; AI-035 remains PARTIAL. Package 1 remains IN PROGRESS. These bounded results do not authorize Package 2 transition, Release-1, or Full Acceptance.

<!-- PHONE-SERVICE-REGISTRATION-ACCEPTANCE-2026-12-24 -->
## Phone registration acceptance verification requirement — 2026-12-24

The phone lifecycle operations must be treated as separate contracts:
1. `markAsVerified` records phone verification.
2. `markAsRegistrationAccepted` records registration acceptance by setting `isVerified=true`, `isActive=true`, and `verifiedAt`.
3. `markAsActived` activates the phone after profile completion and must not overwrite verification state.

A unit test for an unrelated service behavior or a successful TypeScript typecheck is not sufficient to mark registration acceptance as accepted. Full acceptance requires dedicated evidence for the registration-acceptance path, including the relevant HTTP/application flow and persistence behavior. Until that evidence exists, keep registration coverage PARTIAL.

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
## Package 6 — execution evidence reference update — 2026-12-26

This addendum records bounded evidence and integration references; it does not change the acceptance criteria defined above.

### Published source references
- Backend Moderation fix PR #47 merged into the Backend feature branch; merge commit `7673c5537ea2c79a5816200205d21f11330bc27d`.
- Backend feature PR #48 merged into `main`; merge commit `0e1f1259d4cf225b8239a0fb7d8da58e1745ce53`.
- Mobile feature PR #30 merged into `main`; merge commit `d1e3fc6e7916feb0a2a322cf712d1e1f2e105fcc`.

### Bounded verification references
- Python moderation: 11/11 unit tests PASS.
- Backend moderation service: 22/22 Jest tests PASS.
- Feed scoring: 4/4 Jest tests PASS.
- Backend TypeScript build check: PASS.
- Reviewed `git diff --check`: PASS.

### Required acceptance gates remain open
- Deployed authenticated HTTP behavior, actual moderation allow/block assertions, cross-user authorization, provider-down behavior, persistence, and full Mobile E2E must be evidenced at their relevant test layers.
- APK workflow/build/install/launch evidence is not established by this addendum.
- AI-005 remains SOURCE GAP; AI-006 PARTIAL; AI-023 OPEN; AI-028 PARTIAL until the Moderation correction consumer is implemented/verified with its independent consumer acceptance.
- Package 6 remains IN PROGRESS. No release approval or full package acceptance is implied.

## Package 7 — implementation/CI closeout record — 2026-12-28

<!-- PACKAGE-7-AI008-CI-CLOSEOUT-2026-12-28 -->

This record documents completion of the current implementation and CI batch only; it does not weaken the acceptance criteria defined in this specification.

- AI-008 Backend security implementation merged via PR #50, merge commit `02da2fa501d05dfd09bd37f44bb3b3601071b5c0`.
- CI at PR head `0d5fd3161cece13608ed9ee523d98dfb1e660c58`: Compose configuration validation, Python Image and Verification Contracts, Backend Safety and Package 7 Contracts, Backend runtime image — all SUCCESS.
- Local bounded evidence: AI-008 Jest 8/8; Python image safety 8/8; Python verification 5/5; Python compile, TypeScript check, production Compose validation and `git diff --check` PASS.
- User decision preserved: no end-user image consent field or per-upload consent gate; mandatory service-to-service key remains required.

**Disposition:** Package 7 implementation/CI delivery COMPLETE for this batch. Full Package 7 acceptance remains OPEN: AI-008 complete user-visible flow and actual worker NSFW/EXIF integration are not proven; AI-009 remains PARTIAL; AI-010 remains PARTIAL. No Release-1 or Full Acceptance approval is inferred.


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


## Package 8 — Feedback and Model Learning implementation checkpoint (2026-12-28)

- AI-007 feedback ingestion, queue contract and batch-training paths are implemented with output/model provenance, idempotent storage, and a Python feedback-label training model. The scheduled batch includes durable directly-ingested feedback events.
- AI-032 Feedback/Uplift candidate version registries, evaluation metadata, explicit Superadmin promotion, feedback-score drift reporting, and rollback endpoints are implemented; Admin AI Ops displays registry and drift state.
- AI-033 mobile feedback is linked to the exact personalized advice output and model version. Backend derives the submitting user from JWT.
- Product decision: no consent is required for collecting or using these feedback records for training. Do not introduce a consent gate.
- Status: PARTIAL until the manual DB migration and deployed end-to-end runtime/persistence/rollback evidence are completed. Branch CI alone is not release acceptance.


## Package 8 — bounded operational closure record (2026-12-28)

The Package 8 delivery milestone is closed for the bounded operational scope below; this is not a model-quality approval or release approval.

- Live Mobile feedback reached Backend persistence and the Python training queue. The live batch submitted 16 DB records; 10 records with both `outputId` and `modelVersion` were included in candidate `feedback-20261228174443-487911c1`, while IDs 4–9 were excluded as `excluded_missing_provenance`.
- The candidate reported `conversionEvaluationStatus=insufficient_evaluation_samples`, `feedbackEvaluationStatus=insufficient_labeled_samples`, and `promotionEligible=false`. The active model was not changed.
- The deployed Registry retained the prior rollback event (`feedback-20261228145418-f5c0dc53` → `feedback-20261228115300-67752ef0`). The service was rebuilt/recreated with its named model volume preserved and the deployed trainer hash matched the host source.
- AI-033 is PASS limited to the Mobile feedback widget, traceable submission, Backend persistence and Admin visibility. AI-007 and AI-032 remain PARTIAL pending sufficient evaluation data and remaining lifecycle scope (including Uplift/ml_service). The evaluation threshold currently encoded by the trainer is 50 provenance-complete records with at least 10 holdout samples; only 10 such records are currently available.
- No promotion is authorized by this evidence. A candidate with insufficient evaluation must remain unpromoted. Consent is not required for this feedback flow per the 2026-12-28 product decision.

This bounded closure records completed delivery work while preserving the explicit unresolved QA statuses; it does not mark AI-007/AI-032 or the overall release as PASS.

## Package 8 — final disposition (2026-12-28)

**Status: PARTIAL.** The live dataset has 10 provenance-complete feedback records, below the required 50-record evaluation threshold. Therefore the candidate evaluation remains insufficient and model promotion is blocked. Keep Package 8 recorded as PARTIAL for this sample-count reason; do not claim model-quality PASS or promote the candidate. Proceed to Package 9 with this limitation documented.


## Package 9–15 implementation note — 2026-12-29

The implementation branch contains bounded changes aligned to the existing acceptance criteria. These changes do not alter the acceptance standard: a feature is not accepted solely because a route, service, UI element, or unit test exists.

Acceptance still requires local automated tests, NestJS/Python contract checks, persistence and failure-path checks, Admin/mobile consumer verification, and live evidence where required. No test result or package PASS status is inferred from source changes alone.

Known evidence limitations are recorded in the acceptance ledger: AI-012 has no verified training data/trigger; AI-015 has no verified backlink graph; payment data cannot reconcile refunds/chargebacks; audience data lacks profile-step events and sequential funnel instrumentation; AI Ops configuration/lifecycle remains incomplete.


## Additional source-integrity rule — 2026-12-29

For SEO and revenue acceptance, missing provider credentials, missing source data, and invalid responses must remain unavailable/null or explicit errors. They must not be replaced with mock records, zero-valued placeholder fields, fixed growth assumptions, or cross-currency totals. The 2026-12-29 implementation removes such fallbacks from the current SEO provider, technical, campaign, competitor, and legacy dashboard paths.

## Package 9 execution reference — 2026-12-29

Package 9 is limited to AI-011, AI-012, AI-013, and AI-015. Its detailed test prerequisites, assertions, source/provenance requirements, failure-state expectations, and evidence gates are tracked in `docs/qa/PACKAGE_9_EXECUTION_PLAN_2026-12-29.md`. The package remains IN PROGRESS until each applicable criterion has verified evidence; CI, health, or source presence alone is not acceptance.
