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
| AUTH-005 | PARTIAL | Concurrent duplicate registration: responses [500, 201]; one user and one phone record created. Duplicate request handling/error semantics remain unresolved. |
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
