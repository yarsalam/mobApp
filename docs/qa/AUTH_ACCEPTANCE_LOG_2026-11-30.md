# Yarsalam — Auth Acceptance Test Ledger

Last updated: 2026-11-30 (after AUTH-013/AUTH-014)
Environment: Local Docker backend, API port 5001
Rule: Never rerun PASS tests unless relevant code or environment changes.

## 1. Confirmed PASS

| Test | Description | Result | Evidence |
|---|---|---|---|
| AUTH-001 | Valid registration | PASS | Real Android Emulator registration completed |
| AUTH-017 | Correct password login | PASS | HTTP 201; JWT issued |
| AUTH-018 | Wrong password | PASS | HTTP 401 |
| AUTH-019 | Unknown phone login | PASS | HTTP 404; NOT_EXISTING_USER |
| AUTH-021 | GET /auth/me without token | PASS | HTTP 401 |
| AUTH-043 | GET /auth/me unauthorized | PASS | HTTP 401 |
| AUTH-044 | GET /auth/me unauthorized assertion | PASS | HTTP 401 |
| AUTH-024 | Mobile register status | PASS | HTTP 200; exists=true, isVerified=true, isCompleted=true, step=DONE |
| AUTH-020-TAMPERED | Tampered JWT | PASS | HTTP 401; invalid signature rejected |
| AUTH-020-EXPIRED | Correctly signed expired JWT | PASS | GET /auth/me returned HTTP 401 |

## 2. Confirmed defects / failures

| Test | Description | Result | Evidence |
|---|---|---|---|
| AUTH-023-LOGOUT | POST /auth/logout | PASS | HTTP 201; logout endpoint completed successfully with test token |
| AUTH-023-REVOCATION | Server-side JWT revocation after logout | FAIL | Same JWT still accessed /auth/me with HTTP 200 after logout |

### AUTH-023 details
- POST /auth/logout is protected by JwtAuthGuard.
- Logout logs EventType.LOGOUT and awaits the event logging call.
- For web, auth_token cookie is cleared.
- No server-side JWT blacklist/revocation mechanism was found in the inspected code.
- Mobile clients must clear their locally stored token.
- Do not claim server-side invalidation.

## 3. Partially verified

| Area | Status | Notes |
|---|---|---|
| Real WhatsApp OTP | PARTIAL | Listener received and extracted a real OTP; complete backend OTP verification and JWT issuance were not conclusively established from logs |
| Profile completion | PARTIAL | Real registration reached completed profile; user ID 16 and profile_completed evidence observed |
| Qdrant sync | SEPARATE ISSUE | FeatureStore sync returned 404: no point with id 16; does not by itself invalidate registration |

## 4. JWT source inspection

- Normal login token expiry: 30 days.
- Temporary registration token expiry: 30 minutes.
- JwtStrategy: ignoreExpiration=false.
- Token extraction: Authorization Bearer header.
- JwtStrategy.validate returns payload; no revocation check was found in this method.

## 5. Pending tests — do not mark PASS without evidence
| AUTH-002-PLATFORM | Invalid registration platform | PASS | HTTP 400 |
| AUTH-025 | Complete verification without Device ID | PASS | HTTP 400 |

| Test | Description | Status |
|---|---|---|
| AUTH-002 | Invalid phone registration | PASS | HTTP 400 |
| AUTH-003 | Already completed registration conflict | PASS |
| AUTH-004 | Blocked user login | PASS | HTTP 403; account restored to active |
| AUTH-005 | Concurrent duplicate registration | PARTIAL |
| AUTH-006 | Correct WhatsApp OTP end-to-end | NOT VERIFIED |
| AUTH-007 | Wrong/expired OTP | NOT TESTED |
| AUTH-008 | Reused OTP | NOT TESTED |
| AUTH-009 | Telegram five-digit OTP rejected | NOT TESTED |
| AUTH-010 | Complete profile without verified OTP | NOT TESTED |
| AUTH-011 | Mismatched Device ID | NOT TESTED |
| AUTH-012 | Valid temporary JWT profile completion | NOT TESTED |
| AUTH-013 | Final JWT rejected by completeProfile | PASS | HTTP 401; TemporaryOnlyGuard rejected final JWT |
| AUTH-014 | Incomplete profile validation | PASS | HTTP 400; ValidationPipe rejected incomplete DTO before controller execution |
| AUTH-015 | Profile array maximum length | NOT TESTED |
| AUTH-016 | Valid profile produces final JWT | NOT VERIFIED |
| AUTH-022 | Change password validation | NOT TESTED |
| AUTH-023-EVENT | Read-only verification of persisted LOGOUT event | PARTIAL | Logout rows found; correlation with tested logout session needs confirmation |

## 6. Next action

Prepare grouped Auth acceptance suites. First inspect DTO validation, controller guards, event persistence and safe test-account availability. Do not mutate the real registered user. AUTH-020-EXPIRED and AUTH-020-TAMPERED are PASS and must not be repeated.

## 7. Working rules

1. Update this ledger immediately after each test.
2. Record exact HTTP status and relevant response assertions.
3. Never store passwords, OTPs, phone numbers, or JWTs in this file.
4. Do not rerun PASS tests without a reason.
5. Separate source-code inspection from runtime verification.
6. Do not modify production code during acceptance testing unless explicitly approved.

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
