# Yarsalam — Auth Acceptance Ledger

Last updated: 2026-11-30
Repository: yarsalam/mobApp
Branch: fix/auth-device-verification-order-20261130
Environment: Local Docker backend; isolated test API on port 5003 where noted.
Source of truth: This file. Statuses below reflect the latest evidence, not the first attempt.

## Executive status

- Core cases AUTH-001 through AUTH-025: **24 PASS, 1 PARTIAL (AUTH-005)**.
- One supplementary item remains PARTIAL: **AUTH-023-EVENT** (correlation of a persisted LOGOUT event to the tested logout session).
- PASS means the stated test scope passed. Unit/mock and DTO/controller tests are not represented as full HTTP or database end-to-end coverage.
- Do not rerun PASS tests unless relevant code, configuration, or environment changes, or the recorded evidence is insufficient.

## Current acceptance matrix

| Test | Current status | Evidence and scope |
|---|---|---|
| AUTH-001 | PASS | Real Android Emulator registration completed. Profile completion evidence was observed for synthetic/test user ID 16; do not mutate that account. |
| AUTH-002 | PASS | Invalid phone registration: HTTP 400. |
| AUTH-002-PLATFORM | PASS | Invalid registration platform: HTTP 400. |
| AUTH-003 | PASS | Existing completed registration: HTTP 409; EXISTING_USER=true; account unchanged. |
| AUTH-004 | PASS | Blocked account login: HTTP 403 with correct password while status=admin_blocked; test account restored to active. |
| AUTH-005 | PARTIAL | Concurrent duplicate registration: original HTTP race returned [500, 201], with one user and one phone record. Follow-up service Unit Test PASS: ER_DUP_ENTRY with an existing phone owner maps to 409 REGISTRATION_CONFLICT. Real concurrent HTTP/DB retest remains pending. |
| AUTH-006 | PASS | Real WhatsApp OTP flow: HTTP 201 and temporary JWT returned. Earlier FAIL labels were caused by a test script that incorrectly accepted only HTTP 200; corrected result supersedes them. |
| AUTH-007 | PASS | Wrong WhatsApp OTP rejected; no verified flag created. Synthetic identity; secrets withheld. |
| AUTH-008 | PASS | OTP accepted once; replay rejected. Synthetic identity; secrets withheld. |
| AUTH-009 | PASS | Five-digit Telegram code rejected: HTTP 400. |
| AUTH-010 | PASS (service unit) | Unverified WhatsApp and Telegram states rejected by completeVerification; no user lookup, device verification, phone verification, or JWT issuance. The earlier HTTP 401 only proved unauthenticated access rejection, not OTP-state enforcement. |
| AUTH-011-A | PASS (service unit/mock) | Invalid device does not mark phone verified. |
| AUTH-011-B | PASS (service unit/mock) | Valid device verification and temporary JWT issuance. |
| AUTH-012 | PASS (service unit/mock) | Temporary-token profile completion updates isCompleted and issues final JWT. No claim of real DB/HTTP coverage. |
| AUTH-013 | PASS | Final JWT rejected by completeProfile: HTTP 401; TemporaryOnlyGuard. |
| AUTH-014 | PASS | Incomplete profile DTO rejected: HTTP 400 by ValidationPipe before controller execution. |
| AUTH-015 | PASS (DTO validation) | All four array limits independently tested; no HTTP or database mutation. |
| AUTH-016 | PASS (controller unit) | Controller success/error paths tested; success sets final-JWT cookie and returns token; error does not set cookie or send success. |
| AUTH-017 | PASS | Correct password login: HTTP 201; JWT issued. |
| AUTH-018 | PASS | Wrong password login: HTTP 401. |
| AUTH-019 | PASS | Unknown phone login: HTTP 404; NOT_EXISTING_USER. |
| AUTH-020-TAMPERED | PASS | Tampered JWT rejected: HTTP 401; invalid signature. |
| AUTH-020-EXPIRED | PASS | Correctly signed expired JWT rejected by GET /auth/me: HTTP 401. |
| AUTH-021 | PASS | GET /auth/me without token: HTTP 401. |
| AUTH-022 | PASS (DTO validation) | Short password rejected: HTTP 400; no password change performed. |
| AUTH-023-LOGOUT | PASS | POST /auth/logout: HTTP 201. |
| AUTH-023-REVOCATION | PASS (HTTP E2E) | Isolated test DB and Redis, port 5003: GET /auth/me before logout=200; logout=201; same JWT after logout=401. |
| AUTH-023-EVENT | PARTIAL | LOGOUT records were found, including a prior record ID 1332; exact correlation to the tested logout session is not proven. Read-only verification only. |
| AUTH-024 | PASS | Mobile register status: HTTP 200; exists=true, isVerified=true, isCompleted=true, step=DONE. |
| AUTH-025 | PASS | Complete verification without Device ID: HTTP 400. |
| AUTH-043 | PASS | Unauthorized GET /auth/me: HTTP 401. Additional assertion-level check. |
| AUTH-044 | PASS | Unauthorized GET /auth/me assertion: HTTP 401. Additional assertion-level check. |
| AUTH-ME-PASSWORD | PASS | getProfile excludes password; 3 Jest tests passed; TypeScript check passed; isolated HTTP GET /auth/me=200 with PASSWORD_KEY_PRESENT=false, profile ID and userImages present. No secret values logged. |

## Separate issue — not an Auth acceptance failure

- Qdrant FeatureStore sync returned 404 (no point with ID 16). Track separately; this does not invalidate successful registration or profile completion.

## Historical corrections (superseded; do not reopen)

- AUTH-004 first attempt returned HTTP 201 and failed to deny the blocked account. The corrected retest returned HTTP 403; current status is PASS.
- AUTH-006 had two false FAIL labels because the script expected HTTP 200. HTTP 201 with a returned temporary JWT is successful; corrected current status is PASS.
- AUTH-010's initial unauthenticated HTTP 401 did not prove OTP-state enforcement. The later service-unit test covered unverified WhatsApp and Telegram states; current status is PASS at service-unit scope.
- AUTH-015 had failed test harness attempts (missing Jest imports / reflect-metadata). The corrected independent DTO validation run passed all four limits; current status is PASS.
- AUTH-023-REVOCATION initially failed before Redis-backed revocation was implemented. The later isolated HTTP end-to-end retest proved 200 → 201 → 401; current status is PASS.
- AUTH-ME-PASSWORD had an older pending note. It is superseded by the later recorded successful HTTP verification and unit/type-check evidence above.

## Remaining work — only these items

1. **AUTH-005:** determine whether the HTTP 500 is an expected conflict translated incorrectly or an actual concurrency defect; verify safe duplicate-request behavior without touching the real registered user.
2. **AUTH-023-EVENT:** if needed, perform a read-only correlation of the persisted LOGOUT event with the isolated HTTP logout test. Do not mutate event history.

No other Auth test is currently scheduled. Do not create another broad test suite or repeat any PASS case without a specific code/environment change.

## Working rules

1. Update this ledger immediately after any new verification.
2. Record exact HTTP status, assertions, test layer, and evidence.
3. Never store passwords, OTPs, phone numbers, JWTs, or secret values.
4. Keep historical failed attempts only as concise superseded corrections; the current matrix is authoritative.
5. Separate source inspection, DTO validation, unit tests, controller tests, and real HTTP/database verification.
6. Do not modify production code during acceptance testing unless explicitly approved.


## Separate source-review findings — not included in the acceptance count

| Finding | Status | Required resolution |
|---|---|---|
| AUTH-LOG-PRIVACY | OPEN — source inspection | Registration service logs the submitted phone in console output and error logs. Remove sensitive phone data only after explicit approval. |
| AUTH-REGISTRATION-RACE | OPEN — source inspection | step1 performs findByPhone followed by create/update without an evident transaction or atomic uniqueness guard at this service layer. Inspect DB constraints and service behavior before proposing a production fix. |

## Local chronological evidence

The following entries preserve detailed test evidence from the pre-sync local ledger. The current acceptance matrix and executive status above remain authoritative.

## اجرای بسته اول — بخش اعتبارسنجی (2026-11-30T16:26:36+03:30)

این اجرا از توکن‌های کوتاه‌عمر ساخته‌شده محلی استفاده کرد. محتوای توکن‌ها در دفتر ثبت نشده است.

- **AUTH-015: NOT VERIFIED** — HTTP=400؛ رد شدن هر چهار محدودیت آرایه اثبات نشد. پاسخ: {"message":["حداکثر ۳ ارزش می‌توانید انتخاب کنید","حداکثر ۵ سبک زندگی می‌توانید انتخاب کنید","حداکثر ۳ ارزش می‌توانید انتخاب کنید","حداکثر ۵ سبک زندگی می‌توانید انتخاب کنید"],"error":"Bad Request","statusCode":400}
- **AUTH-022: PASS** — HTTP 400 برای رمز کوتاه؛ آزمون فقط اعتبارسنجی DTO را پوشش می‌دهد و تغییر رمز انجام نمی‌دهد.
- **AUTH-023-EVENT: PARTIAL** — رکورد خروج قبلی با شناسه 1332 مشاهده شده، اما ارتباط قطعی آن با همان اجرای تست هنوز اثبات نشده است؛ وضعیت تغییر نکرد.
- **AUTH-010 و AUTH-011: NOT VERIFIED** — منتظر بررسی منطق واقعی `complete-verification` برای طراحی آزمون امن هستند.


### AUTH-003 evidence — 2026-11-30T17:05:15+03:30
- Result: **PASS**
- Evidence: HTTP=409; EXISTING_USER=True; account unchanged=True


### AUTH-004 evidence — 2026-11-30T17:05:33+03:30
- Result: **FAIL**
- Evidence: HTTP=201; blocked login denied=False; response body/token suppressed; original status active restored and verified


### AUTH-005 evidence — 2026-11-30T17:20:16+03:30
- Result: **PARTIAL**
- Evidence: HTTP responses=[500, 201]; 2xx responses=1; 5xx responses=1; database before=(0, 0); database after=(1, 1); one user and one phone record=True
- Next pending: AUTH-006 — Correct WhatsApp OTP end-to-end


### AUTH-004 retest evidence — 2026-11-30T17:33:03+03:30
- Result: **PASS**
- Evidence: HTTP=403 with correct password while status=admin_blocked; account ID=3 restored to active and verified.
- Code: admin_blocked guard added before password validation.

- 2026-11-30T17:40:27+03:30 — AUTH-006 supplementary evidence: Webhook connectivity smoke: HTTP response received; real WhatsApp OTP remains PARTIAL.

- 2026-11-30T18:01:35+03:30 — AUTH-006 final attempt: FAIL; HTTP 201; temporary JWT: YES; HTTP response did not confirm temporary JWT issuance. Secret values withheld.

- 2026-11-30T18:02:00+03:30 — AUTH-006 final attempt: FAIL; HTTP 201; temporary JWT: YES; HTTP response did not confirm temporary JWT issuance. Secret values withheld.

- 2026-11-30T18:02:27+03:30 — AUTH-006 correction: PASS. HTTP 201 is successful; temporary JWT was returned. The previous FAIL label was caused by an incorrect script condition accepting only HTTP 200. This correction supersedes that label.

- 2026-11-30T18:06:01+03:30 — AUTH-007 wrong OTP: PASS; HTTP 201; Wrong WhatsApp OTP rejected; original OTP preserved; no verified flag created. Synthetic test identity only; secrets withheld.

- 2026-11-30T18:07:14+03:30 — AUTH-008 OTP replay: PASS; first HTTP 201; second HTTP 201; OTP accepted once, consumed, and replay rejected. Synthetic test identity only; secrets withheld.

- 2026-11-30T18:08:56+03:30 — AUTH-009: PASS; HTTP 400; Five-digit Telegram code validation.

- 2026-11-30T18:08:56+03:30 — AUTH-010: PARTIAL; HTTP 401; Unauthenticated profile completion rejected; does not prove OTP-state enforcement for a valid temporary JWT.

### Auth registration service unit tests — 2026-11-30T18:22:19+03:30
- AUTH-011-A: PASS — Invalid device must not mark phone verified.
- AUTH-011-B: PASS — Valid device verification and temporary JWT.
- AUTH-012: PASS — Temporary-token profile completion and final JWT.
- Evidence: Typed unit tests passed: AUTH-011-A invalid device leaves phone unverified; AUTH-011-B valid device verifies phone and issues temporary JWT; AUTH-012 temporary-token profile completion updates isCompleted and issues final JWT. Mock-only; no database or real account used.

### جمع‌بندی اصلاح‌شده AUTH-011 و AUTH-012 — 2026-11-30

- **AUTH-011-A: PASS** — دستگاه نامعتبر؛ شماره تلفن تأیید نشد.
- **AUTH-011-B: PASS** — دستگاه معتبر؛ تأیید شماره و صدور توکن موقت موفق بود.
- **AUTH-012: PASS (Service Unit Test / Mock)** — تکمیل پروفایل با توکن موقت، به‌روزرسانی `isCompleted` و صدور JWT نهایی در سطح سرویس با Mock تأیید شد. این نتیجه اثبات‌کننده اجرای کامل مسیر HTTP یا تغییر پایگاه داده واقعی نیست.

این جمع‌بندی بر ثبت‌های جزئی قبلی متکی است؛ تست‌های PASS فوق بدون تغییر مرتبط در کد یا محیط تکرار نشوند.

### AUTH-015 — چهار محدودیت مستقل آرایه — 2026-11-30
- **NOT PASS / NEEDS REVIEW** — اجرای Jest با خطا پایان یافت؛ خروجی همان اجرا باید بررسی شود. تا رفع خطا، AUTH-015 تأیید نشده است.

### AUTH-015 — نتیجه اجرای اصلاح‌شده — 2026-11-30
- **NOT VERIFIED**؛ پس از اصلاح import نیز اجرای تست موفق نشد. خروجی Jest ملاک بررسی بعدی است.

### AUTH-015 — اجرای مستقل چهار محدودیت آرایه — 2026-11-30
- اجرای اولیه متوقف شد: import توابع Jest موجود نبود.
- اجرای دوم متوقف شد: reflect-metadata پیش از DTO بارگذاری نشده بود.
- اجرای اصلاح‌شده: **PASS**؛ هر چهار محدودیت آرایه به‌صورت مستقل آزموده شدند.
- سطح آزمون: DTO validation؛ بدون HTTP و بدون تغییر پایگاه داده.

### AUTH-010 — OTP تأییدنشده — 2026-11-30T18:35:36+03:30
- نتیجه: **PASS**
- آزمون: `AuthRegistrationService.completeVerification` با هر دو کانال WhatsApp و Telegram در وضعیت تأییدنشده.
- شواهد: Jest؛ ۱ تست PASS، کد خروجی ۰.
- Assertions: `UnauthorizedException`؛ عدم جست‌وجوی کاربر؛ عدم بررسی دستگاه؛ عدم تأیید شماره؛ عدم صدور JWT.
- دامنه: آزمون واحد سرویس؛ بدون HTTP و بدون تغییر پایگاه داده.

### AUTH-016 — کنترلر تکمیل پروفایل — 2026-11-30T18:36:19+03:30
- نتیجه: **PASS**
- شواهد: Jest؛ دو تست کنترلر موفقیت و خطای سرویس.
- Assertions موفقیت: فراخوانی سرویس با DTO و کاربر موقت؛ تنظیم cookie با JWT نهایی؛ پاسخ JSON موفق شامل token.
- Assertions خطا: در صورت خطای سرویس، cookie تنظیم نمی‌شود و پاسخ موفق ارسال نمی‌شود.
- دامنه: تست واحد کنترلر؛ بدون HTTP واقعی و بدون تغییر پایگاه داده.


## Historical AUTH-023-REVOCATION-IMPLEMENTATION evidence — superseded
- Date: 2026-11-30T19:01:28+03:30
- Scope: Redis-backed JWT revocation implementation.
- Evidence: focused Jest suites passed (AuthController existing tests, logout controller tests, TokenRevocationService tests, JwtStrategy tests).
- Build result: FAIL — `EACCES: permission denied, rmdir dist/admin-api`.
- Security behavior covered: SHA-256 token key only; TTL bounded by JWT expiration; revoked token rejected; Redis lookup/write failures fail closed; logout revokes before event logging and success response.
- Historical limitation at the time of this entry: only unit-test and build evidence was available; the HTTP sequence had not yet been verified.
- Superseded by the isolated HTTP end-to-end evidence in the next section, which verified the sequence `200 → 201 → 401`.

### AUTH-023 — HTTP JWT revocation end-to-end — 2026-11-30
- Result: **PASS**
- Environment: isolated test database `yarsalam_mobile_test`, test API on port 5003, Redis-backed revocation.
- Identity: synthetic test account; JWT stored locally with restricted permissions; token value not logged.
- Baseline: `GET /auth/me` with JWT before logout — HTTP **200**.
- Logout: `POST /auth/logout` with the same JWT — HTTP **201**, success message confirmed.
- Replay: `GET /auth/me` with the exact same JWT after logout — HTTP **401**.
- Rejection message: `JWT is invalid or has been revoked`.
- Assertion: logout succeeds and the previously valid JWT is rejected on the next authenticated request.
- Scope: real HTTP flow against isolated test DB and Redis; not production.
- Historical AUTH-023 revocation FAIL remains as historical evidence; this successful retest supersedes it for the tested implementation.
- Historical next action: inspect password exposure. **Superseded** by the later AUTH-ME-PASSWORD PASS evidence below.

### AUTH-ME-PASSWORD — consolidated final evidence — 2026-11-30

- Result: **PASS**
- Implementation: `AuthProfileService.getProfile` returns a copy without the `password` field; the original entity is not mutated.
- Unit evidence: **PASS** — three Jest tests; password excluded, other profile fields and images preserved, null preserved, invalid ID rejected.
- TypeScript: **PASS** — `npx tsc --noEmit -p tsconfig.build.json`.
- HTTP evidence: **PASS** — isolated environment on port 5003; `GET /auth/me` returned HTTP 200.
- Assertions: `PASSWORD_KEY_PRESENT=false`; `PROFILE_ID_PRESENT=true`; `USER_IMAGES_PRESENT=true`.
- Security: password value and JWT were not printed or stored.
- Scope: synthetic account and isolated test database; not Production.
- Duplicate earlier entries that marked HTTP evidence PENDING are historical and superseded by this verified HTTP result.


### AUTH-005-RACE-UNIT — 2026-11-30
- Result: **PASS**
- Layer: AuthRegistrationService unit test with mocks; not HTTP/DB end-to-end.
- Assertion: duplicate insert (`ER_DUP_ENTRY`, errno 1062) followed by successful phone-owner lookup returns HTTP 409 with code `REGISTRATION_CONFLICT`.
- Jest: 1 passed; 4 skipped by test-name filter.
- Next: verify patched code is running in the isolated mobile-test backend, then perform a controlled concurrent HTTP/DB retest.
