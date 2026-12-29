# Yarsalam Release QA Acceptance Ledger
Date: 2026-12-01

## Purpose
Cumulative evidence ledger for the coordinated Release QA run.
Only tests actually executed are recorded as PASS or FAIL.
Existing Auth/Profile acceptance records remain separate source records.


## Batch 1 — Database Config Safety

- Date: 2026-12-01
- Spec: `src/config/database.config.spec.ts`
- Layer: Unit / Configuration Safety
- Suites: 1 passed, 0 failed
- Tests: 3 passed, 0 failed
- Exit code: 0
- Result: PASS

Assertions:
- Production forbids `DB_SYNC=true`.
- Production synchronization remains disabled when explicitly false.
- Explicit synchronization is permitted only outside production.

Evidence:
- Jest output supplied in the QA conversation.
- No database connection or schema mutation performed by this test.

## Batch 2 — Core Service Unit Tests

- Date: 2026-12-01
- Layer: Unit / Service Contracts
- Suites: 14 passed, 0 failed
- Tests: 75 passed, 0 failed
- Exit code: 0
- Result: PASS

Specs:
- `src/payments/payments.service.spec.ts`
- `src/payments/promotion-engine.service.spec.ts`
- `src/payments/promotion-exposure.service.spec.ts`
- `src/payments/wallet/wallet.service.spec.ts`
- `src/product/product.service.spec.ts`
- `src/personality/personality.service.spec.ts`
- `src/notification/notification.service.spec.ts`
- `src/notification/orchestrator.notification.spec.ts`
- `src/moderation/moderation.service.spec.ts`
- `src/feed/services/feed-promotion.service.spec.ts`
- `src/suggestion/retrieval/vector-search.service.spec.ts`
- `src/revenue/revenue-analytics.service.spec.ts`
- `src/user-device/user-device.service.spec.ts`
- `src/feature-store-rvenue/feature-store-rvenue.service.spec.ts`

Evidence:
- Jest output supplied in the QA conversation.
- Simulated dependency failures logged by promotion tests; corresponding fail-closed assertions passed.
- MySQL integration specs were not included.

## Execution Constraints

- Do not rerun recorded PASS tests unless relevant source/environment changes or evidence is insufficient.
- MySQL integration tests remain excluded pending database safety review.
- No production data/schema changes are authorized by this ledger.

## Batch 3 — Unit and Controller/Provider Tests
**Date:** 2026-12-01  
**Result:** PASS  
**Suites:** 9/9  
**Tests:** 34/34  
**Exit code:** 0  
**Execution:** Jest --runInBand --coverage=false

| Spec | Tests | Result |
|---|---:|---|
| admin-api/controllers/safety/safety-users.controller.spec.ts | 2 | PASS |
| ai-assistant/context/user-context.service.spec.ts | 5 | PASS |
| app.controller.spec.ts | 3 | PASS |
| common/guards/development-only.guard.spec.ts | 5 | PASS |
| payments/payments.controller.promotion.spec.ts | 4 | PASS |
| payments/wallet/providers/card-transfer.provider.spec.ts | 5 | PASS |
| payments/wallet/providers/crypto.provider.spec.ts | 2 | PASS |
| payments/wallet/verification/crypto-watcher.processor.spec.ts | 5 | PASS |
| payments/wallet/verification/manual-verifier.service.spec.ts | 3 | PASS |

**Evidence scope:** Unit/controller/provider behavior with test doubles. These results do not establish live MySQL integration, real payment-provider connectivity, or real blockchain settlement.

**Cumulative QA execution:** 24 suites, 112 tests passed across Batches 1–3.

**Excluded:** MySQL integration specs and users.controller.routes.acceptance.spec.ts pending separate preflight review.

## Batch 4 — Remaining Unit and HTTP Acceptance Tests
**Date:** 2026-12-01
**Result:** PASS
**Suites:** 5/5
**Tests:** 18/18
**Exit code:** 0
**Execution:** Jest --runInBand --coverage=false

| Spec | Tests | Result |
|---|---:|---|
| manual-promotions/manual-promotion.service.spec.ts | 6 | PASS |
| notification/notification.gateway.spec.ts | 3 | PASS |
| notification/reengagement.service.spec.ts | 6 | PASS |
| suggestion/scoring/revenue-scorer.service.spec.ts | 1 | PASS |
| users/users.controller.routes.acceptance.spec.ts | 2 | PASS |

**Evidence scope:** Unit tests and isolated Nest HTTP acceptance with mocked service and guard. No live MySQL or production backend was used.

**Cumulative execution:** Batches 1–4: 29 suites, 130 tests passed.

BATCH 5 — USERS CONTROLLER
## Batch 5 — UsersController account actions

| Spec | Tests | Result |
|---|---:|---|
| src/users/users.controller.spec.ts | 7 | PASS |

Execution:
- Command: `npx jest --runInBand --coverage=false --verbose --runTestsByPath src/users/users.controller.spec.ts`
- Test Suites: 1 passed, 1 total
- Tests: 7 passed, 7 total
- Snapshots: 0
- Exit code: 0
- Scope: isolated controller unit tests with mocked UsersService; no real database or external service.
- Assertions: cross-account profile update rejection; authenticated self-update; JWT-subject-derived self-suspension and resignation; legacy cross-account suspend/resign rejection; invalid authenticated user ID rejection.

Cumulative result through Batch 5: 30 suites, 137 tests passed.

Historical note: users.controller.routes.acceptance.spec.ts was excluded at the time of Batch 3 and subsequently passed in Batch 4 (2 tests).


## PROFILE-PRIVACY-002..008 — Acceptance run
- Date: 2026-12-02
- Command: `npx jest --runInBand --no-cache --coverage=false --verbose --runTestsByPath src/privacy/profile-privacy-002-008.acceptance.spec.ts`
- Result: 1 suite; 7 tests — 1 PASS, 6 FAIL; Jest exit code 1.
- PASS: PROFILE-PRIVACY-008 — static-root configuration assertion and explicit moderation admin-guard metadata checks.
- FAIL: PROFILE-PRIVACY-002 — `findAllUsersExceptMe` result exposes `phone` in the fixture-backed service output.
- FAIL: PROFILE-PRIVACY-003 — Explore result exposes `phone`. Filter assertion was not reached and remains unverified.
- FAIL: PROFILE-PRIVACY-004 — similar-user result exposes `phone`.
- FAIL: PROFILE-PRIVACY-005 — visitor image result exposes internal `path` (and assertions cover other entity fields).
- FAIL: PROFILE-PRIVACY-006 — image response includes `id` and `filename` in addition to `url` and `isMain`; record as data-minimization concern pending product-field policy, not as proven secret disclosure.
- FAIL: PROFILE-PRIVACY-007 — AI image result exposes internal storage `path`.
- Scope limitation: direct service/controller tests with mocked fixtures; not HTTP authorization exploit tests. Static-root assertion does not prove that pending/rejected files are reachable.
- Production code was not changed. No real MySQL, migrations, or destructive schema operations were used.
- Next: split Explore and Filter assertions; add HTTP-level owner-authorization tests for user-image and AI-image routes; verify image moderation filtering. Obtain explicit approval before any production-code change.


## PROFILE-PRIVACY-009..012 — HTTP acceptance run
- Date: 2026-12-02
- Command: `npx jest --runInBand --no-cache --coverage=false --verbose --runTestsByPath src/privacy/profile-privacy-009-012.http.acceptance.spec.ts`
- Result: 1 suite; 4 tests — 0 PASS, 4 FAIL; Jest exit code 1. Tests executed successfully after correcting mock typings.
- FAIL PROFILE-PRIVACY-009: authenticated fixture user `sub=10` requested `GET /user-image/22`; actual HTTP status was 200 instead of expected 403.
- FAIL PROFILE-PRIVACY-010: authenticated fixture user `sub=10` requested `GET /ai-image/user/22`; actual HTTP status was 200 instead of expected 403.
- FAIL PROFILE-PRIVACY-011: HTTP response passed through mocked UserImageService output containing `path`. This proves controller response pass-through, not that the real `getImagesByUserId` method returns `path`. Previously inspected real service maps `url`, `isMain`, `filename`, and `id`.
- FAIL PROFILE-PRIVACY-012: HTTP response passed through mocked AI image output containing internal `path`. Source inspection also shows real `AiImageService.findByUser` returns the full repository entities.
- Scope: Supertest/Nest HTTP requests with JwtAuthGuard overridden to set `request.user={sub:10}`; mocked image services; no real DB or authentication-token validation.
- Production code unchanged. No MySQL, migrations, or destructive schema operations.
- Next: independently test UserImage moderation filtering against pending/rejected/flagged fixtures; complete the independent Filter assertion for PROFILE-PRIVACY-003. Production remediation requires explicit user approval.

### PROFILE-PRIVACY-013 — User image moderation boundary
- Result: FAIL (real Jest test execution; 1 failed, 0 passed).
- Test: `src/privacy/profile-privacy-013.moderation.acceptance.spec.ts`
- Method: Instantiated `UserImageService` with a mocked repository; no real database or filesystem operation.
- Evidence: `getImagesByUserId(22)` called repository `find` with `where: { user: { id: 22 } }` only.
- Expected query constraints: `approved: true` and `moderationStatus: 'approved'` in addition to the user ID.
- Finding: The service query does not enforce either moderation condition.
- Scope limitation: The repository-query assertion failed first; subsequent result assertions were not executed. This test does not establish HTTP behavior or production database results.
- Production code changed: No.
- Next: Continue read-only privacy QA; fix production only after explicit authorization, then rerun this test and relevant regressions.

### PROFILE-PRIVACY-017 — Main image moderation
- Result: BLOCKED — 0 tests ran.
- Test file: `src/privacy/profile-privacy-017.main-image-moderation.acceptance.spec.ts`
- Execution: Jest `--runInBand --no-cache --coverage=false`.
- Blocker: Importing `UserImageService` loads `helpers/resizeImage.ts`, which imports ESM `uuid`; Jest fails parsing `node_modules/uuid/dist-node/index.js` with `SyntaxError: Unexpected token 'export'`.
- Classification: Test infrastructure/import blocker; no behavioral assertions executed.
- Production code and database: untouched.
- Next: Mock `helpers/resizeImage` in the test before importing `UserImageService`, then rerun this batch.

### PROFILE-PRIVACY-017 — Main image moderation (actual execution)
- Result: FAIL — 5 failed, 2 passed; 1 suite executed.
- Test file: `src/privacy/profile-privacy-017.main-image-moderation.acceptance.spec.ts`
- The earlier BLOCKED result was an import/ESM issue and is superseded by this successful test execution.
- FAIL: `setMainImage` accepted pending/false, flagged/false, rejected/false, pending/true, and approved/false images.
- PASS: image with `approved:true` and `moderationStatus:'approved'` can be selected.
- PASS: nonexistent image throws `Image not found` and does not update the repository.
- Finding: `setMainImage` currently does not enforce either moderation field before changing the main image.
- Production code and database: untouched.

## PROFILE-PRIVACY-018..020 — Admin image moderation

- Execution: Jest, `--runInBand --no-cache --coverage=false`
- Result: 3 tests executed; 2 FAIL, 1 PASS; exit code 1.
- 018 FAIL: `approveContent('image', 22, 7)` updates image with `{ moderationStatus: 'approved' }` only; expected `approved: true` was absent. Audit-log assertions were not reached.
- 019 FAIL: `rejectContent('image', 22, 7)` updates image with `{ moderationStatus: 'rejected' }` only; expected `approved: false` was absent. Audit-log assertions were not reached.
- 020 PASS: `getFlaggedImages()` calls image repository `find` with `{ where: { moderationStatus: 'flagged' } }` and returns the repository result.
- Scope: isolated controller tests with mocked repositories; no database, filesystem, HTTP deployment, or production-code mutation.
- Follow-up: audit-log behavior remains unverified in 018/019 because earlier assertions stopped those test cases.

### PROFILE-PRIVACY-021..023 — BLOCKED (2026-12-02)
- Test file: `src/privacy/profile-privacy-021-023.image-creation-replacement.acceptance.spec.ts`
- Jest result: 1 suite failed before test execution; **0 tests ran**.
- Blocking error: TypeScript cannot resolve Jest globals/types (`jest`, `describe`, `it`, `expect`).
- Classification: BLOCKED / test compilation configuration; not behavioral FAIL.
- No production code, database, or filesystem data was changed by the test run.
- Next: inspect existing Jest spec import conventions and correct only the new test file.

### PROFILE-PRIVACY-021..023 — EXECUTED (2026-12-02)
- Test file: `src/privacy/profile-privacy-021-023.image-creation-replacement.acceptance.spec.ts`
- Jest: PASS — 1 suite, 3 tests passed, 0 failed.
- 021 PASS (behavioral finding): `createUserImage` passes `approved:false` but omits `moderationStatus` from the repository create payload. Entity/DB default behavior was not tested.
- 022 PASS (behavioral finding): `createUserImage` accepts an upload with `approved:false` and `isMain:true`, demotes the prior main image, and saves the unapproved upload as main.
- 023 PASS (behavioral finding): `deleteMainImageAndSetNew` accepts a replacement with `approved:false` and `moderationStatus:'pending'`, sets `isMain=true`, saves it, and deletes the old image record.
- Interpretation: 022 and 023 demonstrate moderation bypasses in main-image selection/replacement. These are findings, not security approvals.
- Scope: mocked repositories and mocked filesystem; no real database or filesystem mutation.
- Earlier BLOCKED / 0 tests entry for this batch is superseded by this successful execution.
- Production code unchanged.

### PROFILE-PRIVACY-024..029 — EXECUTED (2026-12-02)
- Test file: `src/privacy/profile-privacy-024-029.photo-ranking-moderation.acceptance.spec.ts`
- Jest: PASS — 1 suite, 6 tests passed, 0 failed.
- 024 PASS (behavioral finding): pending image is automatically selected as main when no current main exists.
- 025 PASS (behavioral finding): flagged image is automatically selected as main when no current main exists.
- 026 PASS (behavioral finding): rejected image is automatically selected as main when no current main exists.
- 027 PASS (behavioral finding): higher-scoring pending image replaces an approved current main.
- 028 PASS (behavioral finding): getPhotoAdvice ranks and recommends a pending image.
- 029 PASS: empty ranking list completes without error; this does not establish moderation filtering.
- Security interpretation: PhotoRankingService does not enforce approval/moderation status before automatic main selection or photo advice.
- Scope: mocked repository; no real database or filesystem mutation.
- Production code unchanged.

### PROFILE-PRIVACY-030..032 — BLOCKED (0 tests ran)
- Jest stopped during import of UserImageController.
- Cause: ESM `uuid` export in `helpers/resizeImage.ts` is incompatible with the current Jest runtime.
- No test assertions executed; no behavioral result established.
- Next: mock `src/helpers/resizeImage` and rerun the same batch.

### PROFILE-PRIVACY-030..032 — EXECUTED (2026-12-02)
- Jest: PASS, 1 suite / 3 tests passed.
- 030 PASS (behavioral finding): getUserImages accepts an arbitrary target user ID and forwards it to the service without requester identity.
- 031 PASS (security finding): JwtAuthGuard is class-level; getUserImages has no separate ownership guard.
- 032 PASS (configuration finding): image URL path maps beneath `/app/public`, the configured public static root.
- Scope: controller unit test and static source/config assertion only. Actual unauthenticated HTTP access to image files is NOT proven.
- The earlier BLOCKED / 0 tests entry is superseded by this successful execution.
- No production code, database, or real image files changed.

### PROFILE-PRIVACY-033..035 — EXECUTED (2026-12-02)
- Jest: 1 suite, 1 passed, 2 failed.
- 033 FAIL: isolated static HTTP request for pending fixture returned 404 instead of 200.
- 034 FAIL: isolated static HTTP request for rejected fixture returned 404 instead of 200.
- 035 PASS: missing fixture returned 404.
- Interpretation: static HTTP serving from the isolated test root is not yet demonstrated. This does not establish production accessibility or security.
- No production code or database changed; temporary test fixtures are cleaned by afterAll.


### PROFILE-PRIVACY-036..039 — EXECUTED (2026-12-02)
- Jest: PASS, 1 suite / 4 tests passed.
- 036: missing API key rejected with HTTP 401.
- 037: incorrect API key rejected with HTTP 401.
- 038: configured API key accepted with HTTP 200.
- 039: SECURITY FINDING — when INTERNAL_API_KEY and x-api-key are both absent, undefined === undefined allows access (HTTP 200).
- Scope: isolated NestJS HTTP guard probe; no database or production code changed.

### PROFILE-PRIVACY-040..043 — BLOCKED (2026-12-02)
- Jest compilation failed before test execution: TS2345, mockResolvedValue inferred argument type `never`.
- Tests executed: 0. No behavioral result established.
- Next: correct mock typing and rerun the same batch.

### PROFILE-PRIVACY-040..043 — EXECUTED (2026-12-02)
- Jest: PASS, 1 suite / 4 tests passed.
- 040: image approval audit log verified.
- 041: image rejection audit log verified.
- 042: message approval audit log verified.
- 043: message rejection audit log verified.
- Verified adminId, action, targetId, targetType, createdAt, one save call, and update-before-save ordering.
- Scope: isolated controller tests with mocked repositories; no real database or production changes.
- This successful execution supersedes the earlier BLOCKED entry.

### PROFILE-PRIVACY-044..047 — EXECUTED (2026-12-02)
- Jest: PASS, 1 suite / 4 tests passed.
- 044: flagged image query filter verified.
- 045: flagged message query filter verified.
- 046: total image count and flagged image count verified.
- 047: moderation logs scoped to requested userId.
- Scope: isolated controller tests with mocked repositories; no real database or production changes.
- Successful execution supersedes the earlier TypeScript BLOCKED entry.

### PROFILE-PRIVACY-048..051 — EXECUTED (2026-12-02)
- Test: `src/privacy/profile-privacy-048-051.moderation-failure-audit.acceptance.spec.ts`
- Result: PASS — 4/4 tests.
- 048: Image approval update failure propagates; no audit log create/save.
- 049: Image rejection update failure propagates; no audit log create/save.
- 050: Message approval update failure propagates; no audit log create/save.
- 051: Message rejection update failure propagates; no audit log create/save.
- Scope: Isolated controller unit tests with mocked repositories; no database or production changes.

### PROFILE-PRIVACY-052..055 — EXECUTED (2026-12-02)
- Test: `src/privacy/profile-privacy-052-055.audit-save-failure.acceptance.spec.ts`
- Result: PASS — 4/4 tests.
- 052: Image approval update succeeds; audit save failure propagates.
- 053: Image rejection update succeeds; audit save failure propagates.
- 054: Message approval update succeeds; audit save failure propagates.
- 055: Message rejection update succeeds; audit save failure propagates.
- Finding: The moderation update can succeed while audit persistence fails; the current controller does not provide an atomic transaction/rollback across both operations.
- Scope: Mock-based controller unit tests; no database or production changes.

### PROFILE-PRIVACY-056..059 — EXECUTED (2026-12-02)
- Test: `src/privacy/profile-privacy-056-059.moderation-invalid-type.acceptance.spec.ts`
- Result: PASS — 4/4 tests (behavioral security finding).
- 056: Unknown type `video` is routed to message approval.
- 057: Unknown type `video` is routed to message rejection.
- 058: Empty type is routed to message approval.
- 059: Unknown type `user` is routed to message rejection.
- Finding: Controller treats every non-`image` type as `message`; no explicit type validation.
- Scope: Mock-based controller unit tests; no database or production changes.

### PROFILE-PRIVACY-060..063 — EXECUTED (2026-12-02)
- Test: `src/privacy/profile-privacy-060-063.moderation-invalid-id.acceptance.spec.ts`
- Result: PASS — 4/4 tests (behavioral security finding).
- 060: Zero ID forwarded to image approval repository and audit payload.
- 061: Negative ID forwarded to image rejection repository and audit payload.
- 062: Fractional ID forwarded to message approval repository and audit payload.
- 063: NaN ID forwarded to message rejection repository and audit payload.
- Finding: Controller performs no target-ID validation before repository update or audit-log creation.
- Scope: Mock-based controller unit tests; actual TypeORM/database behavior not tested; no production changes.

### PROFILE-PRIVACY-064..067 — EXECUTED (2026-12-02)
- Test: `src/privacy/profile-privacy-064-067.moderation-invalid-admin-id.acceptance.spec.ts`
- Result: PASS — 4/4 tests (behavioral security finding).
- 064: Undefined adminId does not prevent image approval or audit creation.
- 065: Zero adminId does not prevent image rejection or audit creation.
- 066: Negative adminId does not prevent message approval or audit creation.
- 067: NaN adminId does not prevent message rejection or audit creation.
- Finding: Controller does not validate adminId before moderation update or audit-log creation.
- Scope: Mock-based controller unit tests; database constraint behavior not tested; no production changes.

### PROFILE-PRIVACY-068..079 — EXECUTED (2026-12-02)
- Test: `src/privacy/profile-privacy-068-079.moderation-log-user-id.acceptance.spec.ts`
- Result: PASS — 12/12 tests.
- Coverage: undefined, null, zero, negative, fractional, NaN, positive/negative Infinity, numeric string, empty string, whitespace string, and valid positive integer.
- Finding: `getLogsForUser()` forwards all supplied values to the repository without controller-level validation or type conversion.
- Scope: Direct controller unit tests with mocked repository; HTTP parameter parsing and database behavior not tested.
- Production changes: None.

### PROFILE-PRIVACY-080..095 — EXECUTED (2026-12-02)
- Test: `src/privacy/profile-privacy-080-095.moderation-query-behavior.acceptance.spec.ts`
- Result: PASS — 16/16 tests.
- Coverage: moderation log retrieval, flagged image/message retrieval, empty results, unchanged result forwarding, repository errors, query conditions, and image statistics.
- Scope: Mock-based controller unit tests; real database and HTTP behavior not tested.
- Production changes: None.


### QA-02 — Batch 1: Message ownership and read state — EXECUTED

- Timestamp: 2026-12-02T06:29:09+03:30
- Environment: local laptop; Jest; isolated MessageService unit tests with mocked dependencies.
- Test file: `src/message/message.qa-02.acceptance.spec.ts`
- Command: `npx jest src/message/message.qa-02.acceptance.spec.ts --runInBand --no-coverage`
- Result: **13 PASS / 1 FAIL / 14 total**
- COM-002 Inbox ownership: 2 PASS.
- COM-003 Sent ownership: 2 PASS.
- COM-004 Conversation access: 1 PASS, 1 FAIL. The failing assertion compares the conversation query's SQL expression. The received query contains both participant directions and the corresponding deletion filters, but the assertion did not pass. This is recorded as a test/assertion failure; no service defect is confirmed.
- COM-005 Read status: 2 PASS.
- COM-006 Unread count: 1 PASS.
- COM-007 Edit/delete ownership: 3 PASS.
- COM-008 Message report access and duplicate protection: 2 PASS.
- Scope limitation: mocked unit/service layer only. No real database, full application HTTP authorization, deployed API, or live Socket.IO behavior was established.
- No production code or database changes were made.
- Follow-up: correct and rerun only the COM-004 failing assertion as part of the next planned QA-02 batch.



### QA-02 — Batch 1A: COM-001 / COM-004 gap verification — EXECUTED

- Timestamp: 2026-12-02T06:35:00+03:30
- Environment: local laptop; Jest; isolated MessageService unit tests with mocked dependencies.
- Test file: `src/message/message.qa-02.gaps.acceptance.spec.ts`
- Command: `npx jest src/message/message.qa-02.gaps.acceptance.spec.ts --runInBand --no-coverage`
- Result: **8 PASS / 1 FAIL / 9 total**
- COM-001 send message:
  - 7 tests PASS: persistence and notification/chat side effects, sender identity derived from service argument, blocked relation rejection, inactive receiver rejection, moderation unavailable fail-closed, medium severity confirmation, moderation block rejection.
  - 1 test FAIL: allowed message is saved without `moderationStatus: 'approved'`; repository create payload contains content/from_id/to_id/is_free only. Entity default is `pending`.
  - Finding: message moderation state is not explicitly persisted as approved in the successful send path. Production-code change not authorized or performed.
- COM-004 conversation query: 1 test PASS after completing the QueryBuilder mock; both participant directions and corresponding deletion filters are present.
- Prior COM-004 assertion failure was a test normalization issue; corrected targeted assertion now passes.
- Scope limitation: mocked unit/service layer only; no real database, HTTP authorization, deployed API, or live Socket.IO acceptance.
- Production code and database unchanged.
- Next: obtain explicit approval before changing the message service to persist the appropriate moderation state; then add a focused regression test.



### QA-02 — Batch 1B: COM-001 / COM-004 moderation-state regression — EXECUTED

- Timestamp: 2026-12-02T06:39:00+03:30
- Test file: `src/message/message.qa-02.gaps.acceptance.spec.ts`
- Command: `npx jest src/message/message.qa-02.gaps.acceptance.spec.ts --runInBand --no-coverage`
- Result: **10 PASS / 0 FAIL / 10 total**
- COM-001: 9 unit tests PASS, including sender identity, blocked relation, inactive receiver, moderation fail-closed, medium confirmation, moderation block, notification/chat delivery, and moderation state persistence.
- Moderation state regression: `low` persists as `approved`; `medium` with explicit confirmation persists as `flagged`.
- COM-004: conversation query verifies both participant directions and deletion filters; 1 unit test PASS.
- Implementation change: `sendMessage` now sets `moderationStatus` using the same low-versus-non-low rule as `editMessage`.
- Scope limitation: mocked service/unit tests only; HTTP, real DB persistence, deployed API and live Socket.IO acceptance remain unverified.
- No database mutation was performed.
- Next: COM-013..016 block/report/admin-report lifecycle tests. QA-02 remains OPEN.



---

### QA-02 — Batch 2: Block / Report / Admin Safety

**Executed:** 2026-12-02  
**Test file:** `src/report-block/report-block.qa-02.acceptance.spec.ts`  
**Command:** `npx jest src/report-block/report-block.qa-02.acceptance.spec.ts --runInBand --no-coverage`  
**Result:** PASS — 23 passed, 0 failed, 1 suite passed.

- COM-013: Block/unblock, duplicate block, daily counter, cache invalidation, event logging, blocked-user listing, JWT identity assertions.
- COM-015: Self-report rejection, invalid reason rejection, pending report creation, existing report update, daily quota, reporter trust threshold.
- COM-016: Admin report listing/filter, confirm, reject, missing-report handling, block/unblock controller behavior, API-key acceptance/rejection.
- No real database, deployed HTTP, or live integration was exercised.
- Security observation: Admin block actor ID is currently read from request body. This is recorded as an unresolved identity-trust risk, not a PASS.
- COM-014 and COM-020 remain unverified and are assigned to the final bounded QA-02 batch/review.


---

### QA-02 — Batch 3: Relation Status / Block Enforcement

**Executed:** 2026-12-02  
**Test file:** `src/relation-status/relation-status.qa-02.acceptance.spec.ts`  
**Command:** `npx jest src/relation-status/relation-status.qa-02.acceptance.spec.ts --runInBand --no-coverage`  
**Result:** PASS — 8 passed, 0 failed, 1 suite passed.

- Verified cached relation behavior.
- Verified block state in both directions.
- Verified unblocked state.
- Verified Block priority over Match.
- Verified Redis cache write and TTL.
- Verified empty batch behavior and bidirectional batch block mapping.
- Mocked unit tests only; no real DB, Redis, HTTP, or deployed integration.

**Coverage update:** COM-013 and COM-014 remain PARTIAL pending HTTP/alternate-path acceptance.


---

### QA-02 — Batch 4: Admin Safety HTTP Integration

**Executed:** 2026-12-02  
**Test file:** `src/admin-api/safety-reports.qa-02.integration.spec.ts`  
**Command:** `npx jest src/admin-api/safety-reports.qa-02.integration.spec.ts --runInBand --no-coverage`  
**Initial result:** 3 PASS / 2 FAIL.

- Wrong API key: HTTP 401, PASS.
- Configured API key: HTTP 200, PASS.
- Confirm route: HTTP request reached controller; assertion expected numeric ID but Nest supplied string `"77"`. Test expectation requires correction; no production defect established by this assertion.
- Block route: body-supplied adminId was accepted as actor; unresolved identity-trust risk.
- Missing INTERNAL_API_KEY: HTTP 200 instead of 401. Confirmed fail-open security defect in AdminApiGuard.
- No production code changed.
- No real database or deployed Admin/backend integration was used.


---

### QA-02 — Batch 4 Final Rerun and Disposition

**Executed:** 2026-12-02  
**Test file:** `src/admin-api/safety-reports.qa-02.integration.spec.ts`  
**Command:** `npx jest src/admin-api/safety-reports.qa-02.integration.spec.ts --runInBand --no-coverage`  
**Final rerun:** 4 PASS / 1 FAIL / 5 tests.

| Test | Final result | Evidence |
|---|---|---|
| Incorrect API key | PASS | HTTP 401; repository not called |
| Configured API key | PASS | HTTP 200; report listing reached controller |
| Confirm route | PASS | Corrected assertion confirms path ID is string `"77"` |
| Block route actor identity | PASS — risk observed | Body-supplied `adminId=999` accepted as actor |
| Missing INTERNAL_API_KEY | FAIL | Request without header and without configured key receives HTTP 200 instead of 401 |

**Confirmed security defect:** `AdminApiGuard` fails open when `process.env.INTERNAL_API_KEY` and the request header are both undefined.  
**Additional unresolved risk:** the safety block endpoint trusts `adminId` supplied by the request body.  
**Test boundary:** mocked repositories and Nest HTTP test application; no real DB or deployed Admin/backend end-to-end acceptance.  
**Production source changed:** No.

**QA-02 final status: BLOCKED.** The planned QA-02 test batches are complete. No further QA-02 tests are authorized by this finite plan. Reopen only after a relevant source/config/contract change or an explicitly approved remediation verification.

### QA-03 / PAY-011 — Manual Promotion Quote HTTP — Attempt 1

- Test file: `src/manual-promotions/manual-promotion-quote.qa-03.integration.spec.ts`
- Command: `npx jest src/manual-promotions/manual-promotion-quote.qa-03.integration.spec.ts --runInBand --no-coverage`
- Result: BLOCKED — TypeScript compilation failed before Jest tests executed.
- Executed tests: 0
- Failure: Jest globals (`describe`, `it`, `expect`, `jest`, lifecycle hooks) were not recognized by the test TypeScript compilation.
- Behavioral result: NOT VERIFIED. No HTTP assertion ran.
- Production code changed: No.
- Database/provider/real financial operation: None.
- Next action: inspect existing Jest import conventions and test TypeScript configuration; correct only the test file, then rerun this batch.

### QA-03 / PAY-011 — Manual Promotion Quote HTTP — Attempt 2

- Test file: `src/manual-promotions/manual-promotion-quote.qa-03.integration.spec.ts`
- Command: `npx jest src/manual-promotions/manual-promotion-quote.qa-03.integration.spec.ts --runInBand --no-coverage`
- Result: PASS — 1 suite, 3 tests.
- Assertions: missing authorization rejected; authenticated synthetic user and route parameters passed to service; service exception translated to HTTP error.
- Test boundary: `JwtAuthGuard` and `ManualPromotionService` are mocked. This proves controller HTTP behavior only, not real JWT validation, database persistence, or full promotion integration.
- Production code changed: No.
- Real database/payment operation: None.
- Acceptance disposition: PARTIAL; remaining PAY-011 persistence/integration evidence is not established.

### QA-03 / PAY-014 — Manual payment confirmation and recovery

- Attempt 1: BLOCKED — TypeScript mock typing errors; 0 tests executed. No behavioral failure inferred.
- Attempt 2: PASS — `src/payments/wallet/verification/manual-verifier.qa-03.spec.ts`; command: `npx jest src/payments/wallet/verification/manual-verifier.qa-03.spec.ts --runInBand --no-coverage`.
- Result: 1 suite, 4 tests passed.
- Covered: pending-to-processing claim; wallet credit invocation with stable payment/idempotency keys; successful paid settlement; recovery to pending after wallet-credit failure; rejection of repeat confirmation for a non-pending payment; stale processing-claim recovery.
- Evidence boundary: `Payment` repository, wallet service and user-event service are mocks. This proves service-level control flow only; it does not prove MySQL transaction durability, real wallet persistence, crash consistency or live admin authorization.
- Acceptance status: PARTIAL. No production code or database was changed.


### QA-03 / PAY-013 — Crypto watcher replay and transfer verification

**Result:** 5/5 PASS — one Jest suite.

**Test file:** `src/payments/wallet/verification/crypto-watcher.qa-03.spec.ts`

**Command:** `npx jest src/payments/wallet/verification/crypto-watcher.qa-03.spec.ts --runInBand --no-coverage`

**Verified scenarios:**
1. A transaction already associated with another payment is not credited again.
2. A transfer to a different wallet address is not settled.
3. A transfer timestamped before payment creation is not settled.
4. An underpaid transfer is not automatically settled.
5. A TronGrid API error leaves the payment retryable.

**Evidence boundary:** These are synthetic processor-level tests. Payment repository, wallet service, entitlement service and HTTP service are test doubles. They do not prove live TronGrid connectivity, blockchain finality/confirmations, durable database replay protection, or a signed callback endpoint. The inspected PaymentsController exposes no dedicated signed crypto callback route; the current crypto verification path is a BullMQ polling processor.

**Disposition:** PAY-013 remains PARTIAL. The five tested processor scenarios pass, but callback-signature coverage and live provider verification remain unproven. Do not mark the entire criterion PASS based on these tests.

**Safety:** No production source code, database, real payment, or real-user financial record was changed.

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


## AI-001 — Recommendation — Static source audit

- Status: OPEN
- Test execution: NOT RUN (static source/configuration evidence only)
- NestJS call: `AiController POST /ai/recommend` -> `AiService.recommend`.
- Local `.env` points `PYTHON_AI_URL` to `ai_image:8008`, not the matching service.
- Production `.env` points to `ml_service:8000`, but NestJS calls `/recommend` while Python exposes `/api/recommend`.
- Payload mismatch: NestJS sends `weights`; Python `RecommendIn` expects `limit`.
- `AiController` has no visible authentication guard or request DTO validation in the inspected source.
- Fallback returns fixed score `0.5`; this is not verified as a valid recommendation ranking.
- Disposition: keep OPEN; track implementation remediation outside QA-04. Do not expand QA-04 scope or repeat this audit absent a relevant code/configuration change.


## AI-002 — Embedding — Static source audit

- Status: OPEN
- Test execution: NOT RUN (static source/configuration evidence only)
- NestJS: `AiController POST /ai/embed` -> `AiService.embedText(body.text)`.
- NestJS sends `{ text }` to `${PYTHON_AI_URL}/embed`.
- Production example config points `PYTHON_AI_URL` to `http://ml_service:8000`.
- `ml_service` defines the embedding route in its matching router, mounted under `/api`; expected route is `/api/embed`, not `/embed`.
- `ml_service` uses `EmbeddingClient` to call the separate `embedded_ai` service; that service exposes its own `/embed` endpoint on port 8100.
- `EmbedDto` validates string type only; non-empty and length constraints are not present in the inspected DTO.
- No direct `AiService.embedText` or `/ai/embed` test was found in the inspected test search. Existing VectorSearch tests do not establish this HTTP integration.
- Disposition: OPEN due to route mismatch and unverified input/data handling. No test added; remediation belongs to implementation work outside the frozen QA-04 scope.


## AI-003 — Similarity by ID — Static source audit

- Status: SOURCE GAP
- Test execution: NOT RUN (static source evidence only; no verified product endpoint).
- `AiService.compareById()` calls `${PYTHON_AI_URL}/similarity-by-id`.
- `AiController` does not expose a route that invokes `compareById()`.
- No matching `/similarity-by-id` Python endpoint was found in the inspected services.
- Python `ml_service` exposes `/predict` under `/api`, expecting `user_a` and `user_b`; NestJS `AiService.predict()` sends camelCase `userA` and `userB`. This is a separate contract mismatch, not evidence that the specified similarity-by-ID product path exists.
- Existing `UserSimilarityService` acceptance test belongs to a different implementation path and does not prove this integration.
- Disposition: SOURCE GAP. No test added. Do not invent a product call site to satisfy this criterion; implementation work remains outside the frozen QA-04 scope.

## AI-004 — Personality — Bounded source audit

- Status: OPEN
- Test execution: No new tests run. Existing personality service test evidence was inspected; PASS tests were not repeated.
- Proven: JWT guards protect text-analysis consent GET/PATCH and OCEAN text-estimate GET/POST routes.
- Proven: revoking consent removes persisted `personalityTextAnalysis` metadata while preserving unrelated metadata.
- Proven: OCEAN analysis rejects absent consent before querying messages or calling the language model.
- Proven: text-derived estimates are not matching-eligible; matching eligibility requires a validated questionnaire assessment and explicit matching consent.
- Gap: `POST /personality/sentiment` and `POST /personality/emotion` have no visible `JwtAuthGuard`; their service methods call the AI client without a consent check.
- Gap: sentiment/emotion results are cached in Redis for 24 hours; cache invalidation/deletion was not established.
- Gap: complete personality-data deletion during account deletion was not established. The scoped search in `src/users`, `src/privacy`, and `src/auth` found no matching flow; this does not prove no flow exists elsewhere.
- Disposition: OPEN. No new test added because the immediate findings are source-level authorization, consent, and retention gaps. Remediation remains outside the frozen QA-04 test scope.

## AI-005 — Assistant analysis — Bounded source audit

**Disposition:** SOURCE GAP

**Evidence**
- `AssistantClientService.analyzeUser()` contains a request to the Python `/api/assistant/analyze` endpoint.
- Repository reference search found only the class definition and dependency-graph metadata; no injection or invocation was found.
- `AiAssistantModule` does not register `AssistantClientService` in its providers.
- The Python endpoint exists, but its existence does not establish a real product call path.
- The Python handler accepts `user_id` from the request body and persists results in Redis (7-day TTL) and JSON storage. Authentication and ownership enforcement were not evidenced in that handler.

**Acceptance decision**
- Real product-flow accessibility is unproven; therefore AI-005 is SOURCE GAP.
- No runtime test was run because no real product call-site was established.
- Residual risk: authorization and ownership controls on the Python endpoint remain unverified.

**Next:** Continue to AI-006 within the frozen AI-001..AI-021 scope.

## AI-006 — Assistant advice — Bounded source audit

**Disposition:** PARTIAL

**Evidence**
- `AiAssistantController` exposes `GET /ai-assistant/advice`.
- The controller has class-level `JwtAuthGuard`; the handler obtains `userId` through `@GetUser('id')`, not a caller-supplied user ID.
- `AiAssistantService.getAdvice()` invokes `ProblemDetectorService`, `PhaseOptimizerService`, and `GuidanceGeneratorService`, then returns summary, top problems, guidance, and optimization plan.
- `AdminApiAssistantController` exposes `GET /admin-api/assistant/advice/:userId` behind `AdminApiGuard`.
- `AssistantClientService.getAdvice()` calls the Python `/api/assistant/advice/{user_id}` endpoint, but repository references show no registration or invocation of this client. The Python endpoint is therefore not proven to be part of the product flow.
- Recommendation quality and output correctness have not been runtime-validated.

**Acceptance decision**
- PARTIAL: a real, JWT owner-scoped NestJS advice flow exists, but the specified Python endpoint is disconnected and output quality remains unverified.
- No runtime test was run; this was a bounded source audit.

**Next:** Continue to AI-008 within the frozen AI-001..AI-021 scope.



## AI-007 — AI feedback training — Bounded source audit

**Disposition:** PARTIAL

**Test execution:** NOT RUN — bounded static source audit only.

**Proven**
- `AiFeedbackController POST /feedback` calls `AiFeedbackService.create()`, persists feedback and enqueues `new_feedback`.
- `AiFeedbackProcessor` consumes the `ai-feedback` queue and calls Python `/feedback/train_incremental`.
- `AiImageProcessor` sends implicit image feedback to the same Python endpoint after image analysis.
- Admin endpoint `POST /admin-api/product/feedback/train-incremental` is protected by `AdminApiGuard` and forwards the request to the AI feedback service.
- Python `ai_feedback` exposes `/feedback/train_incremental` and expects a `FeedbackRequest` object with top-level `userId`, `feature` and optional fields.
- `AiFeedbackService.trainConversionModel()` schedules daily training data collection from the last 30 days and enqueues a `train_conversion` job.

**Gaps / risks**
- `AiFeedbackProcessor` posts `{ feedback: ... }`, but Python expects the `FeedbackRequest` fields at the top level. This is a source-level contract mismatch.
- `AiImageProcessor` uses the same wrapped payload and therefore has the same mismatch.
- The `train_conversion` job contains `{ feedbacks, timestamp }`, but the processor treats every job as a single feedback record and sends it to `/feedback/train_incremental`. The job name is not used to distinguish processing behavior.
- The admin forwarding route accepts `any` and returns `null` on downstream errors; Python contract validation and failure visibility are therefore not established end-to-end.
- The scheduled training query includes user feedback and related payment information without an evidenced explicit training-consent filter.
- No explicit training-consent, revocation, or provenance enforcement was found in the inspected DTO, service, entity, processors, or Python request model.
- `FeedbackRequest` does not declare several fields used elsewhere in the NestJS feedback model, including `source`, `context`, `convertedToPurchase` and payment-derived `revenue`; handling of those fields is not established by this endpoint contract.

**Acceptance decision**
- PARTIAL: a real feedback collection and training integration exists, but queue payload incompatibilities and missing consent/provenance evidence prevent PASS.
- No runtime test was run. No production code was changed.
- Remediation is tracked outside the frozen QA-04 audit scope; do not expand QA-04 or invent tests for unproven behavior.

**Next:** Continue to AI-008 within the frozen AI-001..AI-021 scope.


## AI-008 — Image analysis — Bounded source audit

**Disposition:** OPEN

**Test execution:** NOT RUN — bounded static source audit. Existing privacy acceptance tests were inspected but not rerun.

**Proven**
- `AiImageModule` registers `AiImageController`, `AiImageService`, and `AiImageProcessor`.
- `UserImageService.createUserImage()` calls `AiImageService.upload()` after saving a profile image; this establishes a real product call path into the AI image queue.
- `AiImageService.upload()` persists the image record and enqueues an `ai-image` job.
- `AiImageProcessor` sends the queued image to Python `/image/analyze`.
- Direct `POST /ai-image/upload` is protected by `JwtAuthGuard`; `CurrentUser` reads `request.user`, and the handler derives `userId` from the authenticated user.
- The direct AI-image upload pipe has a 5 MB limit and an image-extension validator.
- The separate profile-image upload flow configures a 5 MB file-size limit and a MIME allowlist.
- Existing privacy acceptance tests cover access to image retrieval routes. Their evidence was inspected; no test was repeated.

**Gaps / risks**
- No global Multer disk-storage configuration was found under `src`. The direct AI-image route uses `FileInterceptor('file')` without explicit storage options. Multer's default memory storage does not provide reliable `file.path` or `file.filename`; the controller nevertheless passes both to the service. The processor may therefore skip this direct-upload job when the path is absent.
- `GET /ai-image/user/:userId` checks JWT authentication but the controller does not verify that the requested user ID belongs to the authenticated user.
- The separate `GET /user-image/:userId` path also accepts a caller-supplied user ID; its inspected controller does not establish an ownership check.
- Python `/image/analyze` has no visible authentication or consent enforcement in the inspected handler. Whether an internal network boundary provides protection was not established.
- The image processor logs processing errors but no durable failure-state update was evidenced in the inspected path.
- Python `/image/upload` is a separate endpoint; the NestJS processor calls `/image/analyze`. The `/image/status/{filename}` handler is a stub and does not establish processing completion.
- The image feedback request also has the nested payload mismatch already recorded under AI-007; it is not counted as a separate AI-008 test.

**Acceptance decision**
- OPEN: a real profile-image-to-AI queue path exists, but direct-upload storage compatibility, owner-scoped retrieval, consent/authentication at the Python boundary, and durable processing failure behavior are not sufficiently established.
- No new tests were added or run. No production code was changed.
- Remediation remains outside the frozen QA-04 audit scope.

**Next:** Continue to AI-009 within the frozen AI-001..AI-021 scope.


## AI-009 — Face verification — Bounded source audit

**Disposition:** PARTIAL

**Test execution:** NOT RUN — bounded static source audit. No dedicated Verification spec was found in the inspected test search.

**Proven**
- `AdminApiVerificationController` exposes `POST /admin-api/verification/:userId/re-verify` behind class-level `AdminApiGuard`.
- The controller passes the requested user ID and uploaded selfie to `VerificationService.requestVerification()`.
- The service validates positive safe-integer user ID, non-empty file buffer, maximum 5 MB size, and JPEG/PNG/WebP MIME type.
- The service loads the target user and an approved main profile image before invoking face verification.
- The selfie is written to a unique temporary path with mode `0600`; cleanup is attempted in `finally`.
- NestJS calls `${FACE_VERIFICATION_URL}/verify` and validates that `verified` is boolean and `confidence` is finite and within [0,1].
- On successful verification, the service conditionally updates `isFaceVerified`, `faceVerifiedAt`, and trust score only where the user is still unverified. This prevents duplicate trust-score increments from concurrent successful requests.
- The active `python-ai/services/ai_verification/app.py` exposes `/verify`, accepts selfie and profile photo uploads, checks image content types and a 10 MB per-file limit, and removes its temporary files in `finally`.
- The Python response includes the verifier result and timestamp.

**Gaps / risks**
- Explicit user consent for biometric processing is not evidenced in the inspected NestJS or Python verification flow.
- The verified operational entry point found is admin-initiated re-verification; a user-initiated verification route was not found in the inspected sources.
- `FileFieldsInterceptor` in the admin controller has no visible file-size or file-count limits. The service's 5 MB check occurs after Multer has received the upload.
- The Python `/verify` handler has no visible authentication or user-identity authorization. Whether a trusted internal network boundary protects it was not established.
- The Safety controller's `verify-face` route is explicitly a placeholder and is not counted as an operational call site.
- No dedicated Verification test was found in the inspected test search; runtime behavior and integration with the deployed Python service remain unverified.

**Acceptance decision**
- PARTIAL: a real admin-guarded verification flow, response validation, temporary-file cleanup, and conditional persistence are evidenced. Missing consent evidence, admin-only initiation, upload interceptor limits, and unverified Python boundary prevent PASS.
- No tests were added or run. No production code was changed.
- Remediation remains outside the frozen QA-04 audit scope.

**Next:** Continue to AI-010 within the frozen AI-001..AI-021 scope.

## AI-010 — Moderation AI — Bounded source audit

**Disposition: PARTIAL**

**Evidence reviewed**
- `src/message/message.service.ts`: `sendMessage()` and `editMessage()` invoke `ModerationService.moderateMessage()`.
- `MessageModule` imports `ModerationModule`; the service is provided and exported.
- NestJS calls `${AI_MODERATION_URL}/moderate`; Python exposes `POST /moderate`.
- NestJS normalizer accepts `allowed` and validates finite confidence in `[0,1]`.
- Service includes timeout, failure counter, circuit breaker, retry queue, and fallback moderation.
- Existing `moderation.service.spec.ts` covers confidence validation and selected operational safety contracts.

**Gaps / risks**
- NestJS sends `sender_id` and `receiver_id`; Python `ModerateRequest` defines `user_id` instead. Sender/receiver identity is not propagated to the Python request model.
- Python does not return a `severity` field. NestJS infers severity from a narrow reason mapping; for example, `semantic_violation` falls through to `medium`.
- Python emits `matched_exemplar`, while NestJS normalizer reads `matched`; this evidence is not retained in normalized flags.
- Existing tests do not prove the actual NestJS-to-Python response contract or end-to-end provider behavior.
- No tests were executed for this audit.

**Decision**
Real product integration exists, so this is not SOURCE GAP. Contract and evidence gaps prevent PASS. Keep AI-010 PARTIAL; do not treat this QA result as release approval.


## AI-011 — SEO forecast — Bounded source audit

**Disposition:** PARTIAL

**Test execution:** NOT RUN — bounded static source audit. No runtime test was executed and no production code was changed.

**Proven**
- `src/seo/seo.controller.ts` exposes `GET /seo/revenue-dashboard` behind class-level `JwtAuthGuard`.
- The dashboard reads `AI_SEO_URL` and, when configured, calls `GET ${AI_SEO_URL}/api/forecast`.
- `SEOModule` registers `SEOController` and is imported by the application module.
- The Python SEO service exists at `python-ai/services/ai_seo/api/app.py`.
- Its inspected forecasting route is `POST /predict/traffic`, which requires `historical_data` and accepts optional `days`.
- The Python route invokes `PredictiveSEOEngine.forecast_traffic()`, which requires at least 14 historical records and returns forecast rows, `growth_rate`, and `peak_periods`.

**Gaps / risks**
- The NestJS request (`GET /api/forecast`) does not match the inspected Python route (`POST /predict/traffic`); no compatible `/api/forecast` route was found in the inspected service.
- The Python forecast route expects historical traffic data, but the NestJS call shown does not provide that request payload.
- The dashboard silently catches forecast request errors.
- When no forecast is returned, NestJS supplies a synthetic fallback: 10% growth, fixed seasonal periods, and empty alerts. This is not evidence of an AI-generated forecast.
- An authenticated SEO dashboard flow exists, but the required Admin flow and valid end-to-end forecast output were not established.
- No runtime provider-contract test was run.

**Acceptance decision**
- PARTIAL: a real authenticated dashboard call site and a Python forecasting implementation exist, but their HTTP method/path/input contracts do not match. Silent fallback behavior prevents treating the displayed forecast as verified AI output.
- No tests were added or run. No production code was changed.
- Remediation remains outside the frozen QA-04 audit scope.

**Next:** Continue to AI-012 within the frozen AI-001..AI-021 scope.

## AI-012 — SEO recommender — Bounded source audit

**Disposition: PARTIAL**

Evidence:
- `AdminApiSeoController` exposes `GET /admin-api/seo/recommendations/personalized` under `AdminApiGuard` and calls `SeoRecommenderService.recommend(userId, 5)`.
- `AdminApiAeoController` also calls the recommender service.
- NestJS uses `AI_SEO_RECOMMENDER_URL`, defaulting to `http://ai_seo_recommender:8033`.
- Docker Compose defines the independent `ai_seo_recommender` service.
- Python exposes `POST /recommend`, `POST /train`, and `GET /health`.
- NestJS recommendation payload `{user_id, n}` matches Python `RecommendRequest`; training payload `{interactions: [...]}` matches Python `TrainRequest`.
- Python model code saves and loads model state through `CF_MODEL_PATH`.

Gaps:
- No product call site invoking `SeoRecommenderService.train()` was found in `src`.
- Training-data provenance and actual delivery of product interactions are unproven.
- Python returns HTTP 400 when the model is not trained; runtime behavior of the admin flow in that state was not tested.
- NestJS catches recommender errors and returns `null`; consumer handling and user-facing fallback are unverified.
- Model persistence across container restart is not runtime-verified.

No runtime tests were executed. This is a bounded source audit, not production acceptance.

## AI-013 — AEO tracker — Bounded source audit

**Disposition: PARTIAL**

Evidence:
- `AdminApiAeoController` exposes `POST /admin-api/seo/aeo/check-mentions` under `AdminApiGuard`.
- The controller calls `AEOTrackerService.getMentions(brand, prompts)`.
- NestJS posts `{brand, prompts}` to `${AEO_TRACKER_URL}/check-mentions`.
- Python `python-ai/services/ai_aeo_tracker/app.py` exposes `POST /check-mentions` and validates a non-empty brand and at least one prompt.
- Docker Compose defines the `aeo_tracker` service.

Gaps:
- The NestJS service reads `AEO_TRACKER_URL`, while system-health configuration references `AI_AEO_TRACKER_URL`; effective runtime URL alignment is unverified.
- NestJS controller-level DTO validation and prompt-size/count limits were not established by this audit.
- The controller converts provider exceptions into `{success: false, data: null}`; real provider contract and failure behavior were not runtime-tested.
- History persistence depends on Redis; durable persistence in the deployed environment was not verified.

No runtime tests were executed. No production code was changed. This is a bounded source audit, not production acceptance.

## AI-014 — Campaign uplift — Bounded source audit

**Disposition: SOURCE GAP**

Evidence:
- `CampaignUpliftService` is registered and exported by `SEOModule`.
- NestJS defines `trainFromActivities()`, `predictUplift()` and `compareUpliftByPlatform()`.
- Python `ai_uplift` exposes matching `/train` and `/predict-uplift` contracts.
- Docker Compose defines the `ai_uplift` service.
- `UpliftMonitorService` calls only the health method.

Gaps:
- No product call site for `trainFromActivities()`, `predictUplift()` or `compareUpliftByPlatform()` was found in `src`.
- The only external use found is health monitoring; this does not prove a campaign decision or prediction flow.
- Training data provenance and model readiness are therefore not established through a real product flow.
- If `econml` is unavailable, the Python service falls back to a treated/control mean difference; this is not equivalent to a validated causal uplift model.
- No dedicated uplift tests were found in the inspected paths.

No runtime tests were executed. No production code was changed. This is a bounded source audit, not production acceptance.

## AI-015 — Backlink quality — Bounded source audit

**Disposition: SOURCE GAP**

Evidence:
- `BacklinkQualityService` is registered and exported by `SEOModule`.
- NestJS implements `calculateTrustFlow()`, `getTopicSimilarity()` and `scoreBacklinkOpportunity()`.
- Python `ai_backlink_quality` exposes `/trust-flow` and `/topic-similarity`.
- The Python implementation includes PageRank-based TrustFlow and topic-similarity calculation.
- Admin backlink-quality routes call only `health()`.

Gaps:
- No product call site for the scoring methods was found in `src`.
- No real product flow supplying backlink graph edges or trusted seed provenance was established.
- The admin endpoint does not return a calculated backlink-quality score.
- No dedicated backlink-quality tests were found in the inspected paths.
- The system-health default URL uses port 8000 while the NestJS service default and Compose mapping use 8032; health configuration consistency remains unverified.

No runtime tests were executed. No production code was changed. This is a bounded source audit, not production acceptance.


## AI-016 — Support sentiment — Bounded source audit

- **Disposition:** PARTIAL.
- **Scope:** AI-016 only. Bounded source audit; no production code changes and no runtime test.
- **NestJS product flow:** `TicketController` is protected by `JwtAuthGuard`. The authenticated user ID is derived from the JWT. `TicketService.createTicket()` persists the ticket and queues `analyze-ticket`.
- **Processor integration:** `AiSupportProcessor` posts ticket data to `${AI_SUPPORT_URL}/api/analyze`, receives `analysis`, and persists sentiment score, label, emotions and urgency score in `SupportTicket.sentimentAnalysis`.
- **Python contract:** Active `python-ai/services/ai_support/api/app.py` exposes `/api/analyze`, not `/analyze_sentiment`. It caches results in process memory; cache durability across restarts is not established.
- **Admin/brand flow:** `SocialController` is protected by `AdminApiGuard`. Its `analyze-texts` route calls `BrandSentimentService.analyzeSentiment()`, which posts to the missing `/analyze_sentiment` endpoint. On provider failure, the service returns a fabricated neutral/0.5 result. `analyzeBrandMentions()` is a stub returning zero mentions and neutral sentiment.
- **Privacy/security limitations:** Authentication and authorization at the Python service boundary are not evidenced in the inspected code. Runtime privacy, retention and cache behavior were not tested.
- **Evidence inspected:** `ticket.controller.ts`, `ticket.service.ts`, `ai-support.processor.ts`, `ai_support/api/app.py`, `brand-sentiment.service.ts`, `social.controller.ts`, `ai-support.module.ts`, and `ticket.entity.ts`.
- **Decision rationale:** A real user-facing support-ticket sentiment flow exists, so this is not a complete SOURCE GAP. The specified `/analyze_sentiment` brand-analysis integration is broken/incomplete, so this cannot be PASS.
- **Next:** Continue with AI-017. QA-04 remains bounded to AI-001 through AI-021; AI-021 is the terminal criterion.


## AI-017 — Monetization — Bounded source audit

- **Disposition:** PARTIAL.
- **Scope:** AI-017 only. Source audit; no production code changes and no new test execution.
- **Real product flow:** `FeedPromotionService.decidePromotion()` invokes `PromotionEngineService.decide()` for feed promotion decisions. `PaymentsModule` registers and exports `PromotionEngineService`.
- **Candidate restrictions:** The engine checks each candidate through `PromotionExposureService.canShow()` before calling the model. If exposure verification fails, it returns no promotion. The model response must name an eligible candidate and contain a finite numeric score.
- **Failure behavior:** Feature retrieval failure and exposure/Redis failure stop the decision. Model-provider failure may use a rule-based fallback restricted to the already eligible candidates; fallback failure returns no promotion.
- **Python contract:** `ai_monetization/app.py` mounts the promotion router under `/api`; the active endpoint is `POST /api/predict-promotion`. Its request expects `user_id`, `features`, and `candidates`, consistent with the main `PromotionEngineService` request.
- **Model limitation:** `ModelLoader` loads a persisted model when available. If none is available, it instantiates an untrained `LogisticRegression`; if `predict_proba()` fails, it returns heuristic rule-based scores. These scores are not evidence of a trained or validated prediction model.
- **Other call sites:** Admin monetization and experiment controllers call the endpoint but convert provider errors to `null`. The A/B experiment controller explicitly sends an empty `features` object.
- **Persistence:** Base Compose configuration mounts `monetization_models` at `/app/models`; production Compose removes exposed ports while inheriting the base service configuration. This establishes configured model-volume persistence, not successful deployed persistence or model provenance.
- **Existing tests:** `promotion-engine.service.spec.ts` covers eligible-candidate restrictions, exposure failure, feature failure and invalid model candidate responses using mocked dependencies. It does not prove the live Python contract or model quality. No test was rerun.
- **Unverified:** Training-data provenance and representativeness, actual trained-model availability, live provider behavior, score calibration/quality, and production persistence after restart.
- **Decision rationale:** The real Feed decision flow and bounded fallback behavior rule out SOURCE GAP. The untrained/heuristic model path and unverified data and runtime quality prevent PASS.
- **Next:** Continue with AI-019. QA-04 remains strictly bounded to AI-001 through AI-021; AI-021 is the terminal criterion.


## AI-018 — Revenue attribution — Bounded source audit

- **Disposition:** PARTIAL.
- **Scope:** AI-018 only. Read-only source and call-site audit; no production code changes and no runtime tests.
- **Payment source:** `RevenueAttributionService.calculateLTVBySource()` queries users in the selected signup window, joins payments, and counts only payments with `status === 'paid'`. Revenue is grouped by acquisition source and currency; unsupported currencies are excluded and unlike currencies are not added together.
- **Real call sites:** `SEOController`, `AdminApiSeoController`, `CampaignsController`, and `AdminApiRevenueController` call `calculateLTVBySource()`. The revenue admin controller is protected by `AdminApiGuard` and validates bounded date windows and supported currencies.
- **Attribution limitations:** Missing acquisition source is defaulted to `organic`. Source weights are read but discarded in `calculateLTVBySource()` (`void weight`); therefore they do not affect reported LTV. `getCACForSource()` is private and was not found called by the inspected paths. CAC and payback are returned as `null`, avoiding unsupported cost/unit assumptions.
- **Revenue reconciliation:** The inspected LTV path filters on `paid` but does not demonstrate refund/chargeback reconciliation. The fallback cohort calculation also sums paid payments and separates currencies; it does not establish net revenue after refunds or chargebacks.
- **Feature provenance:** `FeatureStoreRevenueService` records source, time, window, units, transformation and revision for each feature. Missing source data is represented as `null` with `status: missing`; realized LTV, CAC and payback are deliberately `null`. Several of the 12 model features are currently missing.
- **Python contract:** NestJS posts the 12 scalar fields to `/predict/ltv`. Python requires complete values and provenance for all 12 features and returns HTTP 422 for incomplete inputs. Python training requires labeled `actualLtv` records and complete provenance.
- **Training and model persistence:** No product call site for the `ai_revenue` `/train` endpoint or `predictor.train_gb()` was found. The inspected `ai_revenue` Compose service has no model volume configured, so model persistence across container recreation is not established by configuration.
- **Prediction fallback:** NestJS rejects Python fallback responses and invalid predictions, then attempts a same-city/same-gender cohort estimate only when the cohort has exactly one paid currency. This is a bounded fallback, not proof of ML prediction quality.
- **Other integration boundary:** `RevenueAttributionService` is imported by `PaywallDecisionService`, but the inspected Paywall implementation does not inject or invoke it. A Paywall LTV decision flow is therefore not established.
- **Decision rationale:** Real reporting and administrative call sites exist, and payment currency separation and provenance controls are present. Missing training integration, incomplete feature coverage, unproven refund/chargeback reconciliation and model persistence prevent PASS.
- **Evidence inspected:** `revenue-attribution.service.ts`, `feature-store-rvenue.service.ts`, `ai_revenue/app.py`, `ai_revenue/predictor.py`, `admin-api-revenue.controller.ts`, `admin-api-revenue-ml.controller.ts`, `seo.controller.ts`, `admin-api-seo.controller.ts`, `campaigns.controller.ts`, `phase-learning.service.ts`, `paywall-decision.service.ts`, and `docker-compose.yml`.
- **Next:** Finalize QA-04 at AI-021. No criteria beyond AI-021.

No runtime tests were executed. No production code was changed. This is a bounded source audit, not production acceptance.

## AI-019 — AI Ops / ML — Bounded source audit

- **Disposition:** PARTIAL.
- **Scope:** AI-019 only. Read-only source audit; no production code changes and no runtime tests.
- **Admin monitoring:** `GET /admin-api/ai-ops/overview` is protected by `AdminApiGuard`. It aggregates Redis, Embedded AI, ML, Uplift and system metrics plus performance issues.
- **Monitoring limitations:** `MlMonitorService` checks ML health and Redis training-event stream length. Optional matching metrics may be null; this does not prove model quality or successful training.
- **Operator workflow:** `AiOpsController` has no routes. The inspected AI Ops module exposes read-only monitoring, not model training, deployment, rollback, registry management or drift remediation.
- **Python boundary:** `ai_ops/api/app.py` exposes `/health`, `/metrics/latest`, `/issues` and `/alerts/test`. No authentication dependency or authorization guard was found on these routes; the test-alert route can trigger an alert.
- **Related retraining:** Monetization `retrain` and `train` endpoints are under `AdminApiGuard`, but are service-specific and do not establish a general AI Ops lifecycle workflow. Independent Python-boundary authorization was not established.
- **Decision rationale:** A real protected admin monitoring flow exists, so this is not SOURCE GAP. Missing lifecycle operations and unprotected inspected Python operations endpoints prevent PASS.
- **Evidence inspected:** `ai-ops.controller.ts`, `ai-quality.controller.ts`, `ai-ops.service.ts`, `ml-monitor.service.ts`, `monetization.controller.ts`, and `python-ai/services/ai_ops/api/app.py`.
- **Next:** AI-019 is the final newly audited criterion. Preserve existing AI-020 and AI-021 PASS evidence and prepare the bounded QA-04 final disposition. Do not add criteria or tests.

No runtime tests were executed. No production code was changed. This is a bounded source audit, not production acceptance.


---

### QA-04 — Final Reconciliation and Disposition

**Final disposition — 2026-12-02**

| Result | Count |
|---|---:|
| PASS | 2 |
| FAIL | 0 |
| PARTIAL | 11 |
| SOURCE GAP | 4 |
| OPEN | 4 |
| BLOCKED | 0 |
| **Total** | **21** |

**Scope:** AI-001 through AI-021 only. All 21 criteria have been assessed or retained at their existing recorded status. AI-020 and AI-021 remain PASS; they were not rerun. No criteria or tests have been added beyond AI-021.

**Unresolved findings:** AI-001, AI-002, AI-004 and AI-008 remain OPEN. AI-003, AI-005, AI-014 and AI-015 remain SOURCE GAP. The 11 PARTIAL criteria retain their documented integration, authorization, provenance, persistence, contract or runtime-evidence limitations. No FAIL or BLOCKED status is recorded in this final Matrix count.

**QA-04 disposition: CLOSED — bounded assessment complete, with unresolved findings.** This closes the QA-04 assessment scope; it does not mean all AI criteria are accepted. No further QA-04 criteria or tests are planned. Any future work requires a separately authorized scope.

**Release decision:** QA-04 closure is not Release Approval. The unresolved findings and the other QA coverage/release-gate requirements remain in force.


### QA-05 / ADM-001 — Admin authentication — Batch 1

**Date:** 2026-12-02  
**Repository:** `yarsalam/admin-panel`  
**Test file:** `apps/server/src/admin/auth/admin-login.qa-05.spec.ts`  
**Command:** `npx jest src/admin/auth/admin-login.qa-05.spec.ts --runInBand --no-coverage`  
**Result:** PASS — 1 suite, 5 tests.

**Verified scenarios:**
1. Valid email/password accepted.
2. Incorrect password rejected with `UnauthorizedException`.
3. Unknown email rejected without password comparison.
4. Account without `passwordHash` rejected without password comparison.
5. Valid credentials for an inactive account are currently accepted by `validateUser`.

**Security finding:** `validateUser()` does not check `isActive` or `isVerified` before returning the user. The test confirms that an inactive account can pass credential validation and proceed to token issuance through the login flow. The JWT strategy separately checks `isActive` when protected routes are accessed; this does not remove the login/token issuance finding.

**Evidence boundary:** Service-level Jest test with mocked repository, bcrypt comparison and JWT dependency. This does not prove browser session behavior, token expiry/rejection, revocation, protected-route behavior in a running environment, or deployed Admin login.

**Disposition:** ADM-001 = PARTIAL. Credential validation is covered by this batch; session and expiry acceptance remain unverified. Do not treat the five passing unit tests as complete Admin authentication acceptance.

**Production status:** No production source, database, or live account was changed.


### QA-05 / ADM-001 — Admin authentication — Batch 2

**Date:** 2026-12-02  
**Repository:** `yarsalam/admin-panel`  
**Test file:** `apps/server/src/admin/auth/admin-jwt.qa-05.spec.ts`  
**Initial command:** `npx jest src/admin/auth/admin-jwt.qa-05.spec.ts --runInBand --no-coverage`  
**Initial result:** BLOCKED — 0 tests executed; Jest could not resolve `src/config/security-config`.  
**Successful command:** `npx jest admin/auth/admin-jwt.qa-05.spec.ts --runInBand --no-coverage --moduleNameMapper='{"^src/(.*)$":"<rootDir>/$1"}'`  
**Final result:** PASS — 1 suite, 4 tests.

**Verified scenarios:**
1. Valid JWT payload accepted for an active admin.
2. Missing/inactive admin rejected by `JwtStrategy.validate`.
3. Expired JWT rejected by `JwtService.verify`.
4. JWT signed with a different secret rejected.

**Evidence boundary:** Unit-level tests using a real `JwtService` and mocked repository. Expiry and signature checks use `JwtService.verify`; the test does not exercise Passport's full request/guard pipeline, HTTP login, browser session restoration, revocation, or deployed behavior.

**Combined ADM-001 evidence:** Batch 1 = 5/5 PASS; Batch 2 = 4/4 PASS. Total = 9 passing unit tests across two suites.

**Remaining findings/limitations:**
- `validateUser()` accepts valid credentials for an inactive account before token issuance.
- Frontend token restoration does not explicitly check the JWT `exp` claim.
- No complete HTTP/browser/deployed authentication and session acceptance evidence has been established.

**Disposition:** ADM-001 remains PARTIAL. The two passing batches do not constitute full authentication acceptance.

**Production status:** No production source, database, or live account was changed.


### QA-05 / ADM-002 — Admin roles — Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/admin/common/guards/admin-roles.qa-05.spec.ts`
**Result:** PASS — 1 suite, 5/5 tests.

**Verified:** permitted role accepted; disallowed role rejected; matching permission accepted; missing permission rejected; no role metadata permits access.

**Source finding:** `PermissionsGuard` is not attached to the inspected controllers, while `@RequirePermissions` is used by Referrals endpoints. Permission enforcement at those endpoints is therefore unproven and potentially ineffective. This batch tests the guard in isolation, not controller integration.

**Disposition:** ADM-002 = PARTIAL. Controller-level enforcement and complete role/access matrix remain unverified.


### QA-05 / ADM-003 — Admin users — Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/admin/users/admin-users.qa-05.spec.ts`
**Result:** PASS — 1 suite, 4/4 tests.

Verified duplicate-email rejection, inactive/unverified account creation with setup token, default empty permissions, and restricted user-list fields.

**Evidence boundary:** service unit tests only. Controller-level authorization, user search, role/permission updates, deactivation, and deployed HTTP behavior remain unverified.

**Disposition:** ADM-003 = PARTIAL.


### QA-05 / ADM-004 — Safety reports — Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Controller test:** `apps/server/src/safety/controllers/reports-controller.qa-05.spec.ts`
**Controller result:** PASS — 5/5 tests.
**Existing service test:** `apps/server/src/safety/services/reports.service.spec.ts` covers listing, status filtering, upstream error propagation, confirm, reject, block and unblock API paths. This existing test was inspected but not rerun in this batch.

**Verified:** controller JWT guard metadata and delegation of listing and moderation actions to the service.

**Findings / limitations:** controller has JWT authentication but no explicit role guard; frontend block action supplies literal `adminId: "system"`; deployed HTTP authorization and actual upstream moderation effects remain unverified.

**Disposition:** ADM-004 = PARTIAL.


### QA-05 / ADM-005 — Risk dashboard — Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/executive/intelligence/collectors/raw-data-collector.qa-05.spec.ts`
**Result:** PASS — 2/2 tests.

**Verified:** upstream request failures propagate; successful but incomplete snapshots receive zero defaults for missing fields, including highRiskCount, verifiedAllCount and reportsToday.

**Finding:** zero defaults on incomplete successful responses can make missing risk data appear as zero. This does not satisfy strict fail-closed semantics.

**Evidence boundary:** Collector unit tests only. Actual upstream payload completeness, deployed dashboard behavior and UI presentation remain unverified.

**Disposition:** ADM-005 = PARTIAL.


### QA-05 / ADM-006 — Revenue dashboard — Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/executive/controllers/revenue-controller.qa-05.spec.ts`
**Result:** PASS — 4/4 tests (after correcting the guard assertion to use actual guard classes).

**Verified:** JWT guard metadata exists; controller has no RolesGuard or PermissionsGuard metadata; monthly revenue query is proxied with encoded parameters; MRR upstream errors propagate.

**Source findings:** The frontend page checks `view_executive_panel` and `view_analytics`, but the RevenueController enforces only JWT at controller level. Direct API callers with a valid JWT are not subject to those page permissions at this controller. RevenueAnalyzer currently hardcodes churnRate to zero and estimates LTV as ARPU × 6.

**Evidence boundary:** Unit tests and source audit only. No deployed HTTP authorization, real upstream revenue reconciliation, refund/chargeback reconciliation, currency-unit validation or dashboard runtime evidence.

**Disposition:** ADM-006 = PARTIAL. Backend role/permission enforcement and revenue-data correctness remain unverified or deficient.


### QA-05 / ADM-007 — SEO/Growth dashboard — Batch 1

**Date:** 2026-12-02
**Repository:** `yarsalam/admin-panel`
**Test:** `apps/server/src/growth/controllers/seo-studio-controller.qa-05.spec.ts`
**Result:** PASS — 9/9 tests. Initial Jest invocation was blocked by the `src/` path alias; rerun with the explicit Jest moduleNameMapper executed all tests successfully.

**Verified:** JWT guard metadata; delegation of content, keyword, competitor and recommendation endpoints; forwarding of SERP/Google Trends parameters and keyword-gap body; proxy calls for SEO recommendations, funnel, monthly trends and traffic history; propagation of upstream errors.

**Source findings:** `SeoStudioController` applies `JwtAuthGuard` but has no `RolesGuard` or `PermissionsGuard`. The SEO page checks `view_executive_panel` and `view_analytics` in the frontend; this does not establish backend API authorization. Personalized recommendations accept a `userId` query parameter; ownership/authorization behavior has not been verified.

**Evidence boundary:** Controller tests use mocked services and API client. Real provider connectivity, provider credentials, freshness and provenance of SEO metrics, backend authorization in deployed HTTP, and end-to-end dashboard rendering remain unverified.

**Disposition:** ADM-007 = PARTIAL.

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


### QA-05 / ADM-011 — APK provenance — Batch 1

**Date:** 2026-12-02

**Workflow:** `44708317969` — Android signed production release; conclusion SUCCESS; workflow HEAD `8469f4a01289dddf8a0a548726806d8537d6eec2`.

**Artifact:** `yarsalam-signed-production-apks` (artifact ID `14616941083`).

**Verified:** Downloaded arm64 and armeabi-v7a APK SHA-256 values match the artifact's `SHA256SUMS.txt`; `sha256sum -c SHA256SUMS.txt` passed for both APKs.

**Finding:** Artifact `SOURCE_COMMIT.txt` contains `06d96845ff993ae6f35a6d95adec12ff50550043`, which does not match the workflow run HEAD. The exact source identity of the artifact is therefore unresolved.

**Disposition:** ADM-011 = PARTIAL. Checksums establish artifact integrity against its checksum manifest, not source provenance.

### QA-05 / ADM-012 — APK signature — Batch 1

**Date:** 2026-12-02

**Result:** PASS — both downloaded APKs pass `apksigner verify`.

**Verified:** Both APKs have one signer and v2 signature enabled. Certificate SHA-256 fingerprint: `82cc55806f509d38da40fa2247136a6f937490be6bad0a9256b78143f5b7a80b`, matching the expected signing certificate.

**Scope limitation:** v1, v3, v3.1, v4 and SourceStamp signatures were not present. This PASS is limited to cryptographic APK verification and expected certificate identity; it does not resolve ADM-011 provenance.

**Disposition:** ADM-012 = PASS.

### QA-05 / ADM-013 — APK installation — Batch 1

**Date:** 2026-12-02

**Result:** PASS.

**Evidence:** User removed the prior app installation and successfully installed the signed ARM64 APK on a physical Android phone. ADB was unavailable because no USB device was connected; installation was completed directly on the phone.

**Disposition:** ADM-013 = PASS for the tested physical device and APK.

### QA-05 / ADM-014 — APK launch — Batch 1

**Date:** 2026-12-02

**Result:** PASS — user confirmed the installed app opens and operates without an observed startup error.

**Observation:** The app displayed version `1.0.00`. The exact version metadata embedded in the downloaded APK was not independently inspected; the display discrepancy remains an observation, not a verified build-metadata defect.

**Disposition:** ADM-014 = PASS for initial launch only. Extended crash-free runtime and device coverage were not established.

### QA-05 / ADM-015 — Mobile backend connectivity — Batch 1

**Date:** 2026-12-02

**Result:** PARTIAL.

**Verified:** User reports successful account login through the Android Emulator.

**Not verified:** Login and live API connectivity from the physical phone. The Backend is not currently deployed/reachable in the user's phone test setup. USB cable absence alone does not prevent network connectivity, but no successful physical-device request was demonstrated.

**Disposition:** ADM-015 = PARTIAL. Emulator evidence must not be generalized to the physical phone.

### QA-05 / ADM-016 — Mobile core flows — Batch 1

**Date:** 2026-12-02

**Result:** PARTIAL — manual Emulator acceptance observations.

**Observed working:** Login; profile view and edit; photo upload and deletion; setting a primary photo and seeing it reflected across app surfaces; like, dislike and report actions; viewing promotions and recommendations.

**Observed failure:** Message sending is unavailable because moderation classifies messages as harmful. This is a functional product finding and is not treated as a successful messaging test.

**Scope limitations:** These observations are from the Emulator, not the physical phone. No additional automated test suite was run in this batch. The moderation classification behavior and its underlying cause were not debugged or changed.

**Disposition:** ADM-016 = PARTIAL. Messaging remains a failed observed flow; other listed flows passed manual observation.


### QA-05 / ADM-017 — Release traceability — Batch 1

**Date:** 2026-12-02

**Repository snapshots (local Git HEAD):**
- Backend — branch `fix/auth-device-verification-order-20261130`; HEAD `42adc25e7cc01b910884babbf4e2e98d6d189099`; latest commit `2026-12-01T05:39:17+03:30`, `test(qa): record PROFILE-CONTRACT-001 failure`.
- Mobile — branch `main`; HEAD `2574034d3f9d1af65609f962db4afc64a9c01507`; latest commit `2026-11-19T15:32:50+03:30`, `fix(ci): resolve runner temp context in signed release workflow (#26)`.
- Admin Panel — branch `chore/admin-vps-production-readiness-v2`; HEAD `ae15ea3d20c8a3e1585ee2c168fd0b4dbe7c042d`; latest commit `2026-11-27T01:02:02+03:30`, `docs: require bounded staged audit execution`.

**Findings / limitations:**
- All three working trees contain uncommitted modifications and/or untracked files, including QA artifacts.
- The mobile signed-release workflow run HEAD was `8469f4a01289dddf8a0a548726806d8537d6eec2`, while the artifact's `SOURCE_COMMIT.txt` contains `06d96845ff993ae6f35a6d95adec12ff50550043`.
- The local Mobile HEAD is also different from the signed-release workflow HEAD.
- These local HEAD values identify committed repository snapshots only; they do not prove that the uncommitted working-tree contents match deployed services or the installed APK.

**Disposition:** ADM-017 = PARTIAL. Commit snapshots were captured, but exact source-to-build-to-deployment traceability is not established.

**QA-05 bounded scope note:** ADM-011 through ADM-017 have been assessed. This does not constitute Release Approval. Previously recorded ADM-001 through ADM-010 findings remain unchanged.


### PROFILE-PRIVACY-013..023 — REMEDIATED UNIT TEST EXECUTION (2026-12-02)

- Result: PASS — 5 suites, 23 tests passed, 0 failed.
- Tests:
  - `src/privacy/profile-privacy-013.moderation.acceptance.spec.ts`
  - `src/privacy/profile-privacy-014-016.moderation-display.acceptance.spec.ts`
  - `src/privacy/profile-privacy-017.main-image-moderation.acceptance.spec.ts`
  - `src/privacy/profile-privacy-018-020.admin-moderation.acceptance.spec.ts`
  - `src/privacy/profile-privacy-021-023.image-creation-replacement.acceptance.spec.ts`
- Verified source behavior:
  - User image retrieval requires `approved=true` and `moderationStatus='approved'`.
  - Filter, Explore, profile, similarity, feed, and visitor image projections exclude unapproved images.
  - Image projections expose only the intended URL/main-image fields in the covered paths.
  - Main-image selection and replacement require both moderation controls to approve the image.
  - New uploads are explicitly pending, unapproved, and non-main.
  - Admin image approval/rejection updates both moderation fields consistently.
- Test mocks were corrected to enforce repository `where` conditions; this execution supersedes earlier failing executions for these assertions.
- Scope: Jest unit tests with mocked repositories/services. No live database, deployed HTTP, static-file authorization, or production runtime verification.
- Production changes are represented by the current local source state; this entry does not establish release approval.
- Remaining image security work: direct static-file access, AI-image endpoint authorization/projection, and ownership checks for arbitrary user-image retrieval.



## QA-02 — Verified test evidence update (2026-12-03)

- **PASS — Moderation regression batch:** `npx jest src/moderation/moderation-preview.spec.ts src/moderation/moderation.service.spec.ts --runInBand` — 2 suites / 12 tests.
- **PASS — Message acceptance batch:** `npx jest src/message/message.qa-02.gaps.acceptance.spec.ts --runInBand` — 1 suite / 11 tests. Send and edit paths both have dedicated operationId forwarding assertions. The edit test verifies `edit-operation-1`, participant IDs, confirmation flag, commit mode, and saved edited content.
- **PASS — Mobile operationId serialization:** `npx jest src/api/queries/messages.test.ts --runInBand` — 1 suite / 3 tests.
- **PASS — Static checks:** backend `tsc --project tsconfig.build.json --noEmit --incremental false --pretty false` and mobile `tsc --noEmit --pretty false` completed successfully.
- **Edit-path verification:** the dedicated backend Jest test passed. This is service-level test evidence, not a claim of full end-to-end runtime verification.


## PROFILE-PRIVACY-002..008 — API boundary follow-up (2026-12-04)

- Result: PASS — 1 suite, 7 tests, included in the combined 22/22 passing run.
- Scope: UsersController all-users and Explore projections; Filter response projection; Similarity response projection and visible-avatar selection; ProfileVisitorsService projection; UserImageController response projection; absence of the legacy AI-image HTTP controller; existing static-root/moderation guard assertions.
- Evidence: controller-level tests now verify the public response contract rather than expecting internal repository/service entities to be pre-sanitized.
- Limitation: mocked repositories and services; no live database or deployed HTTP behavior.
- Supersedes the 2026-12-02 failing assertions for the overlapping test IDs. Historical execution remains unchanged.

## PROFILE-PRIVACY-009..012 — HTTP boundary follow-up (2026-12-04)

- Result: PASS — 1 suite, 3 executed tests, included in the combined 22/22 passing run.
- PROFILE-PRIVACY-009: authenticated request to `/user-image/22` reaches the service with `(targetUserId=22, viewerId=10)`. The previous expectation of unconditional 403 was removed because access is governed by per-image visibility, not ownership alone.
- PROFILE-PRIVACY-011: HTTP response contains only `url` and `isMain`; mocked internal fields are not exposed.
- PROFILE-PRIVACY-012: AiImageModule has no registered HTTP controllers. The legacy AI-image controller source was deleted; AiImageService remains for internal consumers.
- PROFILE-PRIVACY-010: superseded by removal of the legacy AI-image HTTP route; it is no longer an active route authorization test.
- Scope: isolated Nest HTTP test with JwtAuthGuard overridden to set `sub=10`; UserImageService mocked; no database or real JWT validation.
- Important limitation: PROFILE-PRIVACY-009 proves viewer-ID propagation, not actual repository-backed visibility enforcement. Access policy is tested separately in UserImageAccessService tests.
- Supersedes overlapping 2026-12-02 failing HTTP assertions without deleting their history.

## PROFILE-PRIVACY-014..016 — Moderation and visibility regression (2026-12-04)

- Result: PASS — 1 suite, 9 tests, included in the combined 22/22 passing run.
- Evidence: approved/moderation state filtering and visibility behavior assertions.
- Scope: mocked/unit-level behavior; no deployed static-file or database verification.

## PROFILE-PRIVACY-030..032 — Image access boundary follow-up (2026-12-04)

- Result: PASS — 1 suite, 3 tests, included in the combined 22/22 passing run.
- PROFILE-PRIVACY-030: authenticated viewer ID is forwarded with the target user ID; response follows the reduced `{url,isMain}` contract.
- PROFILE-PRIVACY-031: class-level JWT guard metadata remains present; there is no separate ownership guard because per-image access is decided by visibility policy in the service.
- PROFILE-PRIVACY-032: authenticated private-file delivery route and service authorization path are present.
- Scope: controller unit tests and source assertions; does not prove deployed static serving, real filesystem permissions, or live database behavior.

## Combined execution evidence — 2026-12-04

- TypeScript: `npx tsc --noEmit --incremental false --tsBuildInfoFile /tmp/yarsalam-tsbuildinfo` completed with no errors.
- Jest: 4 suites, 22/22 tests passed with `--runInBand`.
- Suites:
  - `src/privacy/profile-privacy-002-008.acceptance.spec.ts`
  - `src/privacy/profile-privacy-009-012.http.acceptance.spec.ts`
  - `src/privacy/profile-privacy-014-016.moderation-display.acceptance.spec.ts`
  - `src/privacy/profile-privacy-030-032.image-access-boundary.acceptance.spec.ts`
- This is bounded regression evidence only. It does not establish live database, production deployment, or release approval.

<!-- IMAGE_VISIBILITY_D2_API_BOUNDARIES_2026-12-04 -->

## D3 Acceptance Record — Feed and Suggestion Image Visibility

Evidence marker: IMAGE_VISIBILITY_D3_FEED_SUGGESTION_2026-12-04

- Feed test file: `src/feed/services/feed-assembler.image-visibility.d3.spec.ts` — 4/4 PASS.
- Suggestion test file: `src/suggestion/suggestion.image-visibility.d3.spec.ts` — 4/4 PASS.
- Combined Jest run: 2 suites passed, 8 tests passed.
- TypeScript compilation: PASS using `--incremental false` and `/tmp/yarsalam-tsbuildinfo`.
- Confirmed: only public and moderation-approved images are projected; private, chat-contact, selected-user, pending, and rejected images are excluded.
- Confirmed: public main-image preference, first-public fallback, empty/null behavior, and candidate-order preservation.
- Evidence classification: service-level unit tests and static compilation.
- Not claimed: full DB-backed Feed/Suggestion integration, HTTP authorization, or runtime deployment verification.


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


## QA-05 — Admin Image Moderation — Bounded Evidence Update (2026-12-06)

Evidence marker: `ADMIN_IMAGE_MODERATION_BOUNDED_2026-12-06`

### Backend and Admin Panel evidence

- Backend image-moderation controller: 15/15 Jest tests PASS.
- Admin Panel Server related batch: 5 suites, 30/30 tests PASS.
- Admin Web TypeScript check: PASS.
- Admin Web ESLint on changed files: zero warnings.
- `git diff --check`: PASS.

### Legacy test cleanup and regression

The obsolete image-moderation test cases were removed from mixed privacy suites while preserving message moderation, audit, failure, statistics, and log coverage.

Three obsolete test files were deleted:
- `profile-privacy-018-020.admin-moderation.acceptance.spec.ts`
- `profile-privacy-056-059.moderation-invalid-type.acceptance.spec.ts`
- `profile-privacy-060-063.moderation-invalid-id.acceptance.spec.ts`

Six retained mixed suites were updated to call the explicit message-only controller methods where applicable.

Execution:

npx jest --runInBand src/privacy/profile-privacy-040-043.moderation-audit-log.acceptance.spec.ts src/privacy/profile-privacy-048-051.moderation-failure-audit.acceptance.spec.ts src/privacy/profile-privacy-052-055.audit-save-failure.acceptance.spec.ts src/privacy/profile-privacy-064-067.moderation-invalid-admin-id.acceptance.spec.ts src/privacy/profile-privacy-080-095.moderation-query-behavior.acceptance.spec.ts src/privacy/profile-privacy-044-047.moderation-query.acceptance.spec.ts

Result: 6 suites passed, 23/23 tests passed.

Legacy reference search:

- `approveContent`
- `rejectContent`
- `getFlaggedImages`
- `flagged-images`

Result: no matches in `src/privacy` test files.

### Scope and disposition

The dedicated image-moderation flow and preserved message-moderation regression assertions have bounded passing unit-test evidence.

Not established by this batch:

- Full authenticated HTTP execution across browser, Admin Panel Server, and Backend.
- Deployed Redis nonce replay protection.
- Real filesystem preview authorization and delivery.
- Live database transaction behavior under concurrent requests.
- Production or release behavior.

The Backend image-moderation service suite passed 7/7 tests. Combined with the controller suite, Backend image-moderation coverage is 22/22 PASS.

Disposition: PARTIAL — bounded source and unit-test evidence only. No QA package closure or Release Approval is implied.


### Feed image visibility correction — 2026-12-07

Implementation evidence:
- `FeedAssemblerService` filters each candidate's images through `UserImageAccessService.filterVisibleImages(userImages, ownerId, viewerId)` before selecting the main/fallback image.
- Suggestion results are rehydrated with candidate `userImages` because the suggestion enrichment path previously returned profile/avatar data without the complete image relation.
- Focused Feed assembler suite: 5/5 PASS (historical result; not rerun during this documentation/cleanup step).
- Backend TypeScript check and `git diff --check` passed after the implementation.
- Runtime smoke: user confirmed the candidate image appeared in the home Feed slider after restarting the Backend container.
- Temporary diagnostic traces were removed from Feed services and `AuthorizedImage`; image load callbacks remain connected.

Disposition: PARTIAL — implementation, focused unit-test, and one runtime smoke scenario verified. This does not establish all image visibility modes or complete Package 2 acceptance.

### Mobile image visibility — manual runtime verification — 2026-12-07

The user confirmed manual runtime testing of all four visibility scenarios:
- `private` → `public`, including save and persistence after leaving and reopening the page.
- `public` → `private`, including save and persistence after leaving and reopening the page.
- `chat_contacts`, with two accounts and authorized/unauthorized viewer checks.
- `selected_users`, with two accounts and selected/non-selected viewer checks.

Disposition: MANUAL RUNTIME PASS for the scenarios above.

Evidence boundary:
- This result is based on user-reported manual testing.
- It is not a substitute for automated integration tests.
- Direct/static URL bypass, cache bypass, and immediate revocation under an existing cache have not been independently established by this entry.
- Package 2 closure and Release Approval are not implied.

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


## QA-01 — QA01-09: Profile field boundaries (F-027) — 2026-12-07

**Test file:** `src/auth/dto/profile-f-027-boundaries.acceptance.spec.ts`

**Command:**
`npx jest src/auth/dto/profile-f-027-boundaries.acceptance.spec.ts --runInBand --no-coverage`

**Result:** PASS — 1 suite, 30/30 assertions.

**Verified DTO boundaries:**
- Required `birthDate` and nested date-part validation.
- `nickname` minimum and maximum length.
- `aboutme` and `partner_about` maximum length.
- Array shape, element string types, and configured size limits.

**Acceptance scope:** Isolated DTO validation only. This result does not establish HTTP route or global `ValidationPipe` behavior, persistence behavior, or calendar validity of date values.

**Historical context:** The 2026-12-01 PROFILE-F-027 run recorded 13/30 PASS and 17/30 FAIL. The 2026-12-07 follow-up now passes all 30 DTO boundary assertions; the historical result remains preserved.

**Matrix disposition:** ID-011 changes from FAIL to PARTIAL. Do not mark full PASS until the required HTTP validation boundary is demonstrated. No rerun of the separate historical AUTH-015 array-maximum test is required.

## QA-01 — Batch 3: Relation Status / Profile Visitors — 2026-12-07

### Relation Status — shared evidence

- Test: `src/relation-status/relation-status.qa-02.acceptance.spec.ts`
- Original execution: 8/8 unit tests PASS, recorded under QA-02.
- Reused as shared evidence for QA-01 ID-016; deliberately not rerun.
- Scope: isolated unit/mock behavior, including relation mapping, block precedence,
  cache behavior, and batch handling as recorded in the original evidence.
- This is not real HTTP, database, Redis deployment, or end-to-end proof.

### Profile Visitors — focused gap tests

- Test: `src/profile-visitors/profile-visitors.qa-01.acceptance.spec.ts`
- Command:
  `npx jest src/profile-visitors/profile-visitors.qa-01.acceptance.spec.ts --runInBand --no-coverage`
- Final result: **PASS — 1 suite, 5/5 assertions**.

Verified scenarios:
1. A visitor blocked by the profile owner is excluded from the result.
2. If relation authorization lookup fails, the service fails closed and returns no visitor data.
3. `markAsRead` updates only the exact `{ profileId, visitorId }` pair.
4. Controller passes the authenticated owner ID from `req.user.sub` to the service.
5. A repeated visit updates the existing record and increments visit count and duration.

### Source correction

`ProfileVisitorsService.getProfileVisitors` previously logged relation lookup
errors and continued with an empty relation map. That allowed visitor records
to be returned without successful Block/relation evaluation.

The catch branch now returns an empty result on relation lookup failure.
The focused five-test suite passed after this correction.

### Acceptance boundary and disposition

- ID-016: PASS — reused QA-02 Unit/Mock evidence, 8/8; no rerun.
- ID-017: PASS — focused Unit/Mock evidence, 5/5.
- The Profile Visitors tests use mocked repositories and services. They do not
  establish real database behavior, concurrent persistence, or a full authenticated
  HTTP integration path.
- Controller identity propagation is verified by a direct controller unit test,
  not by a real JWT/HTTP request.
- These results close the bounded Batch 3 test scope only; they do not imply
  QA-01 package closure or Release Approval.

## QA-01 — Batch 4: Feed / Suggestions — 2026-12-07

### Existing evidence reused — no rerun

**Feed image visibility**
- Test: `src/feed/services/feed-assembler.image-visibility.d3.spec.ts`
- Historical result: 5/5 PASS.
- Covers visibility authorization, moderation approval, main-image selection,
  and fallback to the first authorized image.
- Runtime smoke: user confirmed the candidate image appeared in the home Feed
  slider after Backend container restart.

**Suggestions image visibility**
- Test: `src/suggestion/suggestion.image-visibility.d3.spec.ts`
- Historical result: 4/4 PASS.
- Covers public approved avatar selection, main-image preference, fallback,
  null avatar, and candidate order.

These existing suites were not rerun in Batch 4.

### New relation-enforcement evidence

- Test: `src/feed/suggestion-access.qa-01.acceptance.spec.ts`
- Command:
  `npx jest src/feed/suggestion-access.qa-01.acceptance.spec.ts --runInBand --no-coverage`
- Result: **PASS — 1 suite, 4/4 tests.**

Verified:
1. Feed excludes blocked users while retaining non-user promotion items.
2. Feed relation lookup failure propagates as an error; no unfiltered relation map
   is returned.
3. Suggestions excludes blocked candidates.
4. Suggestions relation lookup failure propagates as an error.

### Acceptance boundary and disposition

- ID-018 Feed: PARTIAL — existing image visibility unit evidence, one reported
  runtime smoke, and new relation-enforcement Unit/Mock evidence.
- ID-019 Suggestions: PARTIAL — existing image visibility and VectorSearch
  evidence plus new relation-enforcement Unit/Mock evidence.
- The new four-test suite uses synthetic data and mocked dependencies.
- It does not establish database-backed candidate eligibility, real HTTP/JWT
  behavior, deployed relation/cache behavior, or full runtime pagination.
- No production database or external service was used.
- Batch 4 bounded test scope is complete. QA-01 package closure and Release
  Approval are not implied.


## QA-01 — Batch 5: Interactions — 2026-12-07

**Test file:** `src/interaction/interaction.qa-01.acceptance.spec.ts`

**Command:**
`npx jest src/interaction/interaction.qa-01.acceptance.spec.ts --runInBand --no-coverage`

**Final result:** PASS — 1 suite, 9/9 tests, exit code 0.

**Verified behavior:**
- Active users can interact with other active users.
- Self-interaction is rejected before repository access.
- Inactive sender or target is rejected.
- A block in either direction prevents interaction.
- View, Like, and Superlike are persisted and both relation-cache
  directions are invalidated.
- Rejected interactions are not persisted and do not invalidate cache.

**Source correction:** `InteractionsService.canInteract` now rejects
invalid/non-positive IDs and self-interaction before querying user records.
The initial run exposed the self-interaction gap; after the correction,
the same test file passed 9/9.

**Evidence boundary:** Isolated Unit/Mock tests. This does not establish
real database persistence, deployed Redis behavior, controller HTTP/JWT
authorization, or mobile runtime behavior.

**Matrix disposition:** ID-020 — PASS at Unit/Mock layer only.
ID-021 (Message entry point) is not covered by this batch and remains
separate. QA-01 package closure and Release Approval are not implied.


## QA-01 — Batch 6: Profile CRUD — 2026-12-07

**Test file:** `src/users/crud/user-crud.qa-01.acceptance.spec.ts`

**Command:**
`npx jest src/users/crud/user-crud.qa-01.acceptance.spec.ts --runInBand --no-coverage`

**Final result:** PASS — 1 suite, 5/5 tests, exit code 0.

**Verified behavior:**
- `findFullProfile` requests the specified user together with `userImages`.
- A missing profile produces `NotFoundException`.
- `update` writes the allowed changes, reloads the user, and logs changed profile fields.
- `platform` and `recaptchaToken` are excluded from persistence and profile-change event metadata.
- The input DTO is not mutated when system-only fields are filtered.
- A missing user during update preserves `NotFoundException`.

**Source correction:** `UserCrudService.update` now copies the input DTO into
`safeUpdate`, removes `platform` and `recaptchaToken` from that copy, computes
changed fields from the filtered copy, and persists only the filtered fields.
This also prevents mutation of the caller's DTO.

**Evidence boundary:** Isolated Unit/Mock tests using mocked repository and
event-service dependencies. These tests do not establish actual database
persistence, transaction behavior, database constraints, or deployed HTTP/JWT
authorization. No real database was used.

**Matrix disposition:** ID-012 — PARTIAL — Unit/Mock. A separate bounded
Integration test against a verified isolated test database is required before
claiming database-backed persistence. QA-01 package closure and Release
Approval are not implied.

## QA-01 — ID-021: Message Entry Point — 2026-12-07
- Automated test file: `src/components/MessageItem.qa-01.acceptance.test.tsx`
- Automated command: `npx jest src/components/MessageItem.qa-01.acceptance.test.tsx --runInBand --no-coverage`
- Automated result: **1 suite, 5/5 tests PASS**.
- Automated verification:
  - `MessageItem` navigates to `Chat` with the correct `userId` and `nickname`.
  - Navigation is prevented for `adminBlocked`, `resigned`, `blockedByMe`, and `blockedMe`; the expected error toast is shown.
- Source review:
  - `MessageList` passes the selected item's `userId` and name to `Chat`.
  - `UserProfileMobile` passes the profile user's ID and nickname.
  - `InnerApp` registers `ChatScreen` for the `Chat` route.
  - `ChatScreen` consumes `route.params.userId` and `route.params.nickname`.
- Android runtime smoke — 2026-12-07:
  - Target: running Yarsalam app on Android Emulator (`emulator-5554`).
  - Observed Chat UI with the conversation title `صبا`, previously loaded conversation content, message composer, and bottom controls.
  - Foreground activity remained `com.yarsalam/.MainActivity`.
  - The inspected recent log output contained no `FATAL EXCEPTION` or `Unhandled JS Exception`.
  - React Native logs included a user record with ID `3` and nickname `صبا`, consistent with the displayed Chat title. The route parameter value itself was not independently logged; exact runtime `route.params.userId` equality is therefore not claimed.
- Evidence boundary: this establishes Chat entry and UI rendering in the Android runtime, in addition to the component test and source review. It does not establish sending/receiving a new message, socket delivery, backend integration, real JWT authorization, or DB persistence. No message was sent and no QA-02 message send/receive tests were rerun.
- Disposition: **PASS — Component/Unit + Source Review + Android Runtime Smoke**, limited to Chat entry and rendering. Message delivery/socket/backend integration remains outside this ID-021 evidence scope.

## QA-01 — Admin API Key Guard Regression — 2026-12-07

**Command**
`npx jest src/admin-api/guards/api-key.guard.spec.ts src/privacy/profile-privacy-036-039.admin-api-key.acceptance.spec.ts --runInBand --no-coverage`

**Result:** PASS — 2 suites, 9/9 tests.

**Unit evidence — `src/admin-api/guards/api-key.guard.spec.ts`:**
- Exact configured API key accepted.
- Both configured key and request header absent: rejected.
- Configured key absent: rejected.
- Missing or incorrect request header: rejected.
- Array-valued request header: rejected.

**Isolated HTTP evidence — `src/privacy/profile-privacy-036-039.admin-api-key.acceptance.spec.ts`:**
- Missing configured key: HTTP 401.
- Incorrect key: HTTP 401.
- Correct configured key: HTTP 200.
- Regression 039 now expects HTTP 401 for missing configuration and missing header; previous HTTP 200 expectation was stale.

**Test harness correction:** `api-key.guard.spec.ts` now imports `afterEach`, `describe`, `expect`, and `it` from `@jest/globals`, matching the repository's existing Jest test convention. No global tsconfig or dependency change was made.

**Disposition:** AdminApiGuard missing-key fail-open defect is regression-verified as corrected in the tested source. The earlier historical failure entries remain as execution history and are superseded only for these exact assertions.

**Evidence boundary:** Unit and isolated Nest HTTP tests with synthetic configuration. No real admin identity, profile ownership authorization, DB persistence, deployed environment configuration, or production runtime was tested. No database or production data was changed.

## QA-01 — ID-011 Complete Profile HTTP Validation — 2026-12-07

**Test file:** `src/auth/complete-profile.http.qa-01.acceptance.spec.ts`

**Command:**
`npx jest src/auth/complete-profile.http.qa-01.acceptance.spec.ts --runInBand --no-coverage`

**Result:** PASS — 1 suite, 14/14 tests.

**Verified:**
- Valid profile accepted through `POST /auth/register/completeProfile`.
- Nickname minimum and maximum lengths.
- `aboutme` and `partner_about` maximum lengths.
- Required `birthDate` and nested date-part structure.
- Rejection of empty/non-string date parts.
- Maximum lengths of all four profile arrays.
- Rejection of unknown fields by the global `ValidationPipe` configuration.

**Evidence boundary:** The test uses the real Nest controller and isolated HTTP application with the production-equivalent `ValidationPipe` options. `TemporaryOnlyGuard` is overridden with a synthetic temporary user and `AuthService.completeProfile` is mocked. No real JWT verification or database persistence is claimed. Calendar-date validity (e.g. impossible day/month combinations) is not tested.

**Disposition:** ID-011 remains **PARTIAL** because calendar-date semantics remain unverified.


## QA-01 — ID-012 Profile CRUD — 2026-12-07

- Unit/Mock test: `src/users/crud/user-crud.qa-01.acceptance.spec.ts` — 5/5 PASS.
- Isolated MySQL test: `src/users/crud/user-crud.mysql.integration.spec.ts` — 1/1 PASS.
- Verified MySQL behavior: synthetic user creation, persisted read, update, read-after-update, exclusion of `platform` and `recaptchaToken`, and profile-update event invocation.
- Database boundary: the integration test used a limited `EntitySchema` containing only the columns required by this test. It did not validate the complete production `User` entity, all relations, migrations, or the existing mobile-test database.
- Cleanup: temporary test file, dedicated MySQL container, its anonymous volume, and dedicated Docker network were removed. Container and network absence were verified.
- Disposition: **PARTIAL — Unit/Mock + limited MySQL Integration**. This does not establish full production-schema persistence or Release Approval.


## QA-01 — ID-013 / ID-014 / ID-015 — Recent Similar Users Image Privacy — 2026-12-07

- Test file: `src/users/similarity/user-similarity.image-privacy.qa-01.spec.ts`
- Command: `npx jest src/users/similarity/user-similarity.image-privacy.qa-01.spec.ts --runInBand --no-coverage`
- Result: **PASS — 1 suite, 4/4 tests**.
- Assertions:
  - Unauthorized main image is not selected when an authorized image exists.
  - No authorized image produces `avatar: null`.
  - Only the expected `SimilarUserResult` fields are returned; phone, password hash, metadata, moderation fields, and filesystem paths are not exposed.
  - Blocked candidates are excluded and their images are not evaluated.
  - Viewer ID is forwarded to the image access service.
- Evidence boundary: Unit/Mock. The image access service itself and the repository, relation status, and FeatureStore dependencies are mocked. No real JWT, DB, deployed HTTP, or static-file authorization is claimed.
- Matrix disposition: ID-013, ID-014, and ID-015 remain **PARTIAL**. This batch verifies the recent-similar result and Avatar-selection contract only; it does not close the broader privacy, authorization, upload, retrieval, or runtime requirements.


## QA-01 — ID-018 / ID-019 — Feed and Suggestions HTTP Controller Boundary — 2026-12-07

**Test file:** `src/feed/suggestions.controllers.qa-01.http.acceptance.spec.ts`

**Command:**
`npx jest src/feed/suggestions.controllers.qa-01.http.acceptance.spec.ts --runInBand --no-coverage`

**Result:** PASS — 1 suite, 8/8 tests.

**Test breakdown:**
- Shared Guard boundary: 2/2 — unauthenticated Feed and Suggestions requests rejected with HTTP 403.
- Feed Controller: 4/4 — guarded user ID, limit cap/default/clamping, mobile response envelope, and service failure propagation as HTTP 500.
- Suggestions Controller: 2/2 — guarded user ID and mobile array response contract, plus service failure propagation as HTTP 500.

**Verified response contracts:**
- `GET /feed`: `{ success, data, timestamp }`.
- `GET /suggestions`: direct array with the mobile fields `id`, `nickname`, `age`, `city`, `gender`, and `avatar`; `userImages` is not exposed in the fixture response.
- A conflicting client-supplied `userId` does not override the synthetic authenticated user ID.

**Evidence boundary:** Real Nest HTTP controllers and Supertest, but synthetic `JwtAuthGuard` and mocked application services. No real JWT verification, DB/repository integration, production relation filtering, or deployed mobile/backend runtime is established by this batch. Invalid Suggestions `limit` handling (`NaN`) remains untested.

**Disposition:**
- ID-018: bounded controller-level QA work item closed; remains **PARTIAL** pending broader service/DB/runtime evidence.
- ID-019: bounded controller-level QA work item closed; remains **PARTIAL** pending broader service/DB/runtime evidence.
- Do not rerun this controller batch without a relevant source/configuration change. This result is not Release Approval.


### QA-01 — ID-018 / ID-019 — Service Orchestration PASS — 2026-12-07

- Test: `src/feed/suggestions.services.qa-01.integration.spec.ts`
- Command: `npx jest src/feed/suggestions.services.qa-01.integration.spec.ts --runInBand --no-coverage`
- Result: PASS — 1 suite, 3/3 tests.
- ID-018 Feed: `FeedAssemblerService.buildFeed` executed; synthetic candidate aggregation, duplicate/city/moderation/block filtering, promotion placement and metrics invocation verified.
- ID-019 Suggestions: `SuggestionService.getSuggestionsForUser` executed; candidate/scoring/MMR orchestration, ordering, block/gender/city/moderation filters, public-approved avatar selection and limit verified.
- Invalid user ID: empty result, candidate retrieval not called.
- Combined with the previously recorded HTTP controller boundary batch (8/8 PASS); Feed also retains its earlier runtime smoke evidence.
- Evidence boundary: application/service orchestration and HTTP controller boundary. Dependencies were mocked; no live DB, Redis, Qdrant or provider integration was tested.
- Final disposition: ID-018 PASS; ID-019 PASS.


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
- Verified: `UserPhonesService.verifyCode` restricts phone lookup to the requesting `userId`, in addition to matching the submitted phone number.
- Negative case: a phone not belonging to the requesting user is rejected with `BadRequestException`.
- Evidence boundary: Unit/Mock only; no real JWT, HTTP, database, concurrency, or OTP-provider behavior is established.
- Disposition: Phone verification ownership regression check **PASS**. Full phone-verification flow remains outside this test's scope.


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

- Command:
  `npx jest --runInBand src/auth/dto/complete-profile.dto.acceptance.spec.ts src/auth/dto/profile-f-027-boundaries.acceptance.spec.ts src/auth/complete-profile.http.qa-01.acceptance.spec.ts`
- Result: **PASS — 3 suites, 57/57 tests**.
- Coverage: numeric month compatibility; Persian month-name input; valid leap-year Esfand 30; invalid non-leap Esfand 30; month-length overflow; day 32; numeric month 13; unknown Persian month; non-numeric day.
- TypeScript build check: PASS; `git diff --check`: PASS.
- Implementation boundary: existing `dayjs`/`jalaliday` dependencies only. No dependency upgrades, DB/schema changes, stored month conversion, registration-flow changes, or profile-update-flow changes.
- Evidence boundary: DTO and synthetic HTTP/ValidationPipe tests. No mobile runtime, live DB, or production E2E verification.
- Disposition: Calendar-date validation is covered at the DTO/HTTP boundary. ID-011 remains **PARTIAL** pending mobile/runtime and real-data integration evidence. The new acceptance spec is untracked and must be intentionally included in the eventual change set.


### QA-01 — ID-014 Profile Authorization Closure — 2026-12-08

- **Result: PASS — controller Unit/Mock and source-evidence scope.**
- Existing controller assertions cover owner-only profile update, JWT-derived self-suspend/self-resign targets, cross-account rejection, and invalid authenticated user ID rejection.
- Recent-similar privacy/authorization suite: 4/4 PASS; viewer ID propagation and blocked-candidate exclusion verified.
- AdminApiGuard: 9/9 PASS as separate admin-key evidence.
- No additional test execution and no production-code or database changes for this closure.
- Boundary: no claim of live JWT cryptographic validation, deployed HTTP authorization, or database-backed authorization.
- This entry supersedes the earlier ID-014 PARTIAL disposition for the stated controller authorization scope.


## QA-02 — COM-016 Security Remediation Verification — 2026-12-08

**Backend test:** `src/admin-api/safety-reports.qa-02.integration.spec.ts`  
**Command:** `npx jest --runInBand src/admin-api/safety-reports.qa-02.integration.spec.ts`  
**Result:** PASS — 1 suite, 6/6 tests.

- Incorrect API key rejected with HTTP 401.
- Configured API key permits report listing.
- Confirm action reaches the controller; path ID behavior is verified.
- Unsigned block action rejected with HTTP 401 and no repository writes.
- Signed block request uses authenticated actor ID `17`, not body-supplied `adminId=999`.
- Missing `INTERNAL_API_KEY` and missing header rejected with HTTP 401.

**Admin panel service test:** `apps/server/src/safety/services/reports.service.spec.ts`  
**Result:** PASS — 4/4 tests, previously executed and not rerun in this remediation batch. Verifies the panel service's signed actor service contract and block request path.

**Related regression evidence:** AdminApiGuard fail-closed unit/isolated HTTP regression 9/9 PASS, recorded separately.

**Security disposition:** The historical Batch 4 findings (missing-key fail-open and body-supplied block actor) are superseded for the exact tested assertions. The block action now requires AdminActorGuard signed actor authentication.

**Evidence boundary:** Nest HTTP test with mocked repositories, synthetic HMAC secret, and mocked Redis nonce storage. No real DB persistence, deployed Redis, production secret configuration, or deployed Admin-to-backend end-to-end integration was tested. COM-016 remains PARTIAL for these integration boundaries.

**QA-02 disposition — 2026-12-08:** CLOSED WITH ACCEPTED DEFERMENTS. Remaining COM-001..COM-008, COM-013..COM-015 and COM-020 integration limitations remain explicit. This closure is not release approval.


### QA-05 / ADM-011 — APK provenance reconciliation — 2026-12-08

**Result: PASS — exact source checkout verified from the successful workflow logs.**

- Workflow run: `44708317969` — SUCCESS.
- Workflow event `headSha`: `8469f4a01289dddf8a0a548726806d8537d6eec2`.
- `actions/checkout@v5` received `ref: 06d96845ff993ae6f35a6d95adec12ff50550043`.
- The checkout log confirms fetch and checkout of that exact SHA.
- Runner `git log -1 --format=%H`: `06d96845ff993ae6f35a6d95adec12ff50550043`.
- Artifact `SOURCE_COMMIT.txt`: same SHA.
- Artifact SHA-256 manifest:
  - `783175c41928327f2b181d897763926c8ec84d617dc8711c9931e9c4dd2fd0f4  yarsalam-arm64-v8a.apk`
  - `ef47cd022269539e91dd9e9ae2e447f1a389b659a846e9eff80af73ad3278200  yarsalam-armeabi-v7a.apk`

**Finding reconciliation:** the old comparison incorrectly treated workflow event `headSha` as the build source commit. The workflow explicitly checked out the selected `source_ref`, which was the exact SHA embedded in the artifact. The old ADM-011 PARTIAL finding is superseded.

**Boundary:** exact source checkout and artifact checksum consistency are verified. This does not establish production deployment provenance or a complete source-to-deployment chain.


### QA-05 / ADM-001 — Authentication remediation and regression — 2026-12-08

**Result: 13/13 Jest tests PASS across 3 suites.**

- `admin-login.qa-05.spec.ts`: credential validation and inactive-account rejection.
- `admin-jwt.qa-05.spec.ts`: active/inactive account validation, expiry, and signature rejection.
- `auth.service.spec.ts`: existing authentication service/bootstrap tests.
- Inactive accounts are now rejected by `validateUser()` before password comparison.
- Jest `moduleNameMapper` was added to the Admin server package configuration to resolve the existing `src/...` alias during tests. No production import was rewritten.
- Source review found Passport `JwtAuthGuard` usage on protected controllers; no complete HTTP/Passport pipeline was exercised in this batch.
- Browser token lifecycle, revocation, and deployed authentication remain unverified.

**Evidence boundary:** Jest unit tests and source inspection only. No live database, production account, production secret, or deployed login was tested.

**Disposition:** ADM-001 remains PARTIAL. The inactive-account login finding is resolved within the tested path; remaining runtime/session evidence is deferred.


### QA-05 / ADM-001 — JWT configuration hardening follow-up — 2026-12-08

**Result: 20/20 Jest tests PASS across 5 suites.**

- `security-config.spec.ts`
- `admin-users.qa-05.spec.ts`
- `admin-login.qa-05.spec.ts`
- `admin-jwt.qa-05.spec.ts`
- `auth.service.spec.ts`

`AdminUsersModule` now obtains its JWT secret through `getRequiredJwtSecret(config)` instead of the hardcoded `super-secret` fallback. The focused security configuration and admin authentication tests passed.

**Evidence boundary:** Jest tests with isolated dependencies and source configuration review. No live database, production secret, deployed HTTP/Passport pipeline, browser session lifecycle, or token revocation was tested.

**Disposition:** ADM-001 remains PARTIAL. This entry supplements the earlier 13/13 regression record and documents the additional JWT configuration hardening.


### QA-05 / ADM-002 — Referrals permission enforcement follow-up — 2026-12-08

**Date:** 2026-12-08  
**Repository:** `yarsalam/admin-panel`  
**Tests:** `admin-roles.qa-05.spec.ts`; `referrals-controller.qa-05.spec.ts`  
**Result:** PASS — 2 suites, 15/15 tests.

**Verified:** 9/9 existing guard tests and 6/6 new metadata assertions. The three mutating Referrals campaign methods attach `PermissionsGuard`, require `manage_referral_campaigns`, and the guard is registered by `ReferralsModule`. JWT controller guard remains present; read-only campaign listing does not receive the mutation permission requirement.

**Remediation:** The earlier finding that Referrals declared permission metadata without attaching `PermissionsGuard` is superseded for these three methods only.

**Limitations:** No real HTTP/Passport request, deployed authorization, or complete role/access matrix was tested. No database or production data was changed.

**Disposition:** ADM-002 remains PARTIAL. The targeted Referrals permission enforcement gap is closed within the tested metadata boundary; broader authorization acceptance remains open.


### QA-05 / ADM-003 — Admin users safe-response follow-up — 2026-12-08

**Date:** 2026-12-08  
**Repository:** `yarsalam/admin-panel`  
**Result:** PASS — 2 suites, 8/8 tests.

- `admin-users.qa-05.spec.ts`: 4/4 service tests PASS.
- `admin-users-controller.qa-05.spec.ts`: 4/4 controller tests PASS.
- Update/deactivation response fields are allowlisted; `passwordHash` and `setupToken` are not returned.
- Missing admin records produce `NotFoundException`; repository save is not called.

**Remediation:** `AdminUsersController.update` and `deactivate` now construct explicit safe response objects after saving. No database or entity changes were made.

**Limitations:** Direct controller/service tests with mocked dependencies only. Search, management UI, request validation, HTTP/Passport authorization, and deployed behavior remain unverified.

**Disposition:** ADM-003 remains PARTIAL. This follow-up closes the tested response-exposure and missing-record assertions only; it is not release approval.


### QA-05 / ADM-004 — Safety reports — Batch 2 — 2026-12-08

**Repository:** `yarsalam/admin-panel`

**Tests:**
- `src/safety/controllers/reports-controller.qa-05.spec.ts`
- `src/safety/services/reports.service.spec.ts`

**Result:** PASS — 2 suites, 11/11 tests.

**Verified:** authenticated JWT actor forwarding for block; confirm/reject/block/unblock controller delegation; rejection of missing/invalid actor identity; ReportsService API contract coverage for list/filter/error propagation and moderation paths.

**Unresolved backend risks:**
- Admin actor IDs originate from the separate `admin_users` identity domain and must not be used as `Block.user` foreign keys to `User`.
- Current unblock deletes every block targeting the selected user, not only an administrative restriction.
- Durable admin attribution for rejection is not represented in the current `Report` entity; the image-specific audit entity is not an appropriate substitute.
- Backend database persistence and deployed HTTP/upstream behavior remain unverified.

**Evidence boundary:** Panel-layer mocked Jest tests only. No backend DB integration, deployed end-to-end authorization, or durable report audit was established. No schema or database changes were made.

**Disposition:** ADM-004 = PARTIAL. Batch 2 supplements the historical Batch 1 evidence; it does not close the backend findings.


### QA-05 / ADM-005 — Safety dashboard fail-closed follow-up — 2026-12-08

**Repositories:** `yarsalam/backend`, `yarsalam/admin-panel`

**Test:** `apps/server/src/executive/intelligence/collectors/raw-data-collector.qa-05.spec.ts`

**Result:** PASS — 1 suite, 8/8 tests.

**Verified:**
- Complete safety payloads are accepted; legitimate zero values are preserved.
- Missing and invalid safety metrics are rejected with `BadGatewayException`.
- Upstream request failures propagate.
- Six backend safety queries no longer convert database failures into zero defaults.
- Backend and Admin Panel TypeScript checks passed.
- `git diff --check` passed in both repositories.

**Evidence boundary:** Collector tests use mocked upstream responses. The backend controller change has source-review and TypeScript evidence, but no direct controller test. Live database failure behavior, HTTP integration, deployed upstream connectivity, and dashboard rendering remain unverified. No schema or database changes were made.

**Disposition:** ADM-005 = PARTIAL. The zero-default safety-data defect is remediated in the inspected code paths; deployment-level verification remains deferred. This follow-up supplements and supersedes the specific Batch 1 finding about incomplete successful snapshots being accepted as zero-valued safety metrics.


### QA-05 / ADM-006 — Revenue authorization follow-up — 2026-12-08

**Repository:** `yarsalam/admin-panel`

**Test:** `apps/server/src/executive/controllers/revenue-controller.qa-05.spec.ts`

**Result:** PASS — 1 suite, 10/10 tests.

**Verified:**
- RevenueController attaches both `JwtAuthGuard` and `RevenueAccessGuard`.
- Both `view_executive_panel` and `view_analytics` are mandatory; the guard denies access if either is missing.
- Missing users, empty permissions, and malformed permission values fail closed.
- The guard is registered in `ExecutiveModule`.
- Monthly proxy query encoding and upstream error propagation are preserved.
- Admin Panel TypeScript and `git diff --check` passed.

**Remediation:** Added a Revenue-specific permission guard without changing the generic `PermissionsGuard` OR semantics or other controllers. This aligns API authorization with the frontend page's panel-plus-item permission checks.

**Limitations:** Isolated Jest tests and source/configuration checks only. No HTTP/Passport end-to-end authorization, live JWT, deployed upstream request, real revenue data, or deployed behavior was tested. No database/schema changes were made.

**Disposition:** ADM-006 remains PARTIAL. The missing Revenue API permission guard is fixed within the tested boundary; deployment-level authorization and data verification remain deferred.


### QA-05 / ADM-007 — SEO Studio access guard follow-up — 2026-12-08

**Repository:** `yarsalam/admin-panel`

**Test:** `apps/server/src/growth/controllers/seo-studio-controller.qa-05.spec.ts`

**Result:** PASS — 1 suite, 20/20 tests.

**Verified:**
- `SeoStudioController` attaches `JwtAuthGuard` and `SeoStudioAccessGuard`.
- The dedicated guard accepts either complete permission group: `view_executive_panel` AND `view_analytics`, or `view_growth_panel` AND `edit_content`.
- Missing/incomplete permission groups, malformed permission values, and missing user identity fail closed.
- Guard provider is registered in `GrowthModule`.
- Existing controller delegation/proxy behavior remains covered.
- Admin Panel TypeScript and `git diff --check` passed.

**Remediation:** Added API-side authorization matching the two alternative frontend page permission groups. Generic `PermissionsGuard` semantics were not modified.

**Limitations:** Isolated Jest tests and source/configuration checks only. No HTTP/Passport end-to-end request, signed JWT flow, deployed authorization, provider runtime, or live SEO data was verified. Existing provider fallbacks and competitor-changes stub were not addressed. No database/schema changes were made.

**Disposition:** ADM-007 remains PARTIAL. The missing SEO endpoint permission guard is fixed within the tested boundary; provider and deployment-level verification remain deferred.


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


---

## AI inventory extension — 2026-12-09

- **نوع ثبت:** تکمیل مستندات و موجودی محصولی؛ نه اجرای تست پذیرش.
- **منبع:** `origin/pr-38`, path: `docs/qa/AI_INVENTORY_MATRIX.md`.
- **شناسه‌های افزوده‌شده به Coverage:** AI-022..AI-036 و AUD-001..AUD-005.
- **Inventory:** نسخه PR در `docs/qa/AI_INVENTORY_MATRIX.md` ثبت شد.
- **وضعیت AI-022..AI-036:** سیزده مورد OPEN و دو مورد PARTIAL (AI-025 و AI-035)، مطابق شمارش نهایی Coverage Matrix.
- **وضعیت AUD-001..AUD-005:** همگی OPEN.
- **شواهد تست جدید:** هیچ‌کدام؛ در این تغییر تستی اجرا نشده است.
- **اثر بر وضعیت QA:** هیچ PASS، PARTIAL، FAIL یا BLOCKED قبلی ارتقا یا حذف نشده است.
- **منشأ کد:** این Inventory به‌تنهایی وجود قابلیت یا آمادگی انتشار را اثبات نمی‌کند؛
  مبنای سورس و محدودیت‌های آن در خود Inventory درج شده‌اند.
- **مرزبندی:** Acceptance Ledger تاریخچه شواهد اجراشده را حفظ می‌کند؛
  این ورودی صرفاً ثبت تغییر مستندات است.


### AI-002 — Live integration and security follow-up — 2026-12-10

**Disposition: PARTIAL — P0.** The authenticated live NestJS-to-Python embedding chain, runtime contract and trace propagation are verified. Full product-level acceptance remains open for Matching consumer proof, HTTP DTO negative tests and old-vector compatibility.

**Implementation and runtime configuration**
- Backend `AiController` exposes `POST /ai/embed` protected by `JwtAuthGuard`.
- `AiService` calls ML `POST /api/embed`, sends `X-ML-Service-API-Key`, forwards `X-Trace-Id` when available and uses a 35-second timeout.
- Python ML delegates to Embedded AI `POST /embed`; verified Python embedding consumers send the internal authentication header.
- Embedded AI protects embedding and similarity endpoints with `X-Internal-API-Key`; health remains public.
- Expected vector dimension is 384. Responses carry `model_name`, `model_version` and `dimension`.
- Runtime model: `/app/models/minilm-model`; runtime version: `minilm-local-v1`.
- Qdrant semantic payload and retrieval filters include model name, version and dimension.

**Live execution evidence — 2026-12-10**
- ML container → ML `/api/embed` → Embedded AI: HTTP 200; 384 finite numeric values; model and version metadata present. PASS.
- Backend unauthenticated `POST /ai/embed`: HTTP 401. JWT guard rejection PASS.
- Backend authenticated `POST /ai/embed`: HTTP 201 using a short-lived synthetic JWT signed with development `JWT_SECRET`; response contract validated successfully. No account or database record was created.
- Authenticated Backend response: exactly 384 finite numeric values; `dimension=384`; nonempty model name and version; model `/app/models/minilm-model`; version `minilm-local-v1`. PASS.
- Trace request with `X-Trace-Id: ai002-live-synthetic-002` returned the same response header. PASS.
- Runtime key-presence verification: 7/7 PASS; secret values were not printed.
- HTTP 201 is NestJS's successful POST status, not a failure. An earlier shell summary incorrectly required 200; the actual request and response validation passed.

**Automated evidence already executed**
- Backend AI service, trace, controller, feature-store and vector-search Jest suites: 5 suites / 19 tests PASS.
- Backend TypeScript build check: PASS.
- `git diff --check`: PASS at the recorded execution point and after matrix registration.
- Python ML embedding client contract tests: 10/10 PASS.
- Embedded AI internal-auth tests: 8/8 PASS.
- AI moderation embedding-auth tests: 7/7 PASS.
- AI assistant embedding-auth test: 1/1 PASS.
- AI backlink embedding-auth test: 1/1 PASS.

**Security and data boundaries**
- Internal API keys are required by the relevant services; missing server-side key configuration fails closed.
- JWT test was short-lived and synthetic; no real user identity was asserted.
- No real user data, production DB writes, migrations, Qdrant re-index, Mobile/Admin builds or production deployment were used.
- No automatic deletion or rewrite of existing vectors occurred.

**Remaining findings**
1. Actual Matching/vector consumer invocation of `SemanticEmbeddingService` is not yet established.
2. DTO decorators and global ValidationPipe are present, but invalid-input HTTP cases remain to be tested.
3. Existing Qdrant points without model/version metadata may be excluded by new retrieval filters. A controlled re-embedding and compatibility policy must be defined and tested before changing model versions or dimensions.
4. Production configuration and rollout must be verified before any production release.

**Non-rerun instruction:** preserve the existing passing Jest, Python, TypeScript, diff, live Backend chain, unauthenticated rejection and trace evidence. Do not repeat unchanged tests. Execute only missing acceptance gates unless a relevant source/configuration/model change invalidates earlier evidence.

**Next action:** verify the real Matching consumer callsite, add request-level DTO negative tests, then document/test the old-vector compatibility and re-embedding policy. AI-001 remains separate.

### AI-002 — Bounded acceptance closure addendum — 2026-12-10

**Disposition: PASS — bounded implementation and QA acceptance.** This addendum supersedes the earlier AI-002 PARTIAL disposition for the defined development acceptance scope only. The historical static audit and prior execution record above remain unchanged.

**Matching consumer and semantic retrieval**
- Verified Backend consumer: `VectorSearchService.findSemanticUsers()` calls `SemanticEmbeddingService.embedTextWithMetadata()` before querying the semantic Qdrant collection.
- Retrieval filter requires exact `model_name`, `model_version` and `dimension`, and excludes the requesting user. The focused retrieval test asserts this query contract.
- Semantic collection is 384D/Cosine. Existing incompatible collection configuration is not automatically deleted or recreated.
- Semantic upsert uses stable `userId` as point ID and records current model/version/dimension metadata.

**Legacy-vector and refresh policy**
- Legacy points without required metadata are excluded from semantic retrieval; they are not automatically deleted or migrated.
- A successful per-user refresh can replace that user's semantic point with the current-version vector.
- Scheduled refresh runs every 35 minutes, selects at most 1,000 active users with `lastActive` within seven days, and is not a guaranteed full backfill.
- If canonical Metrics are unavailable, `refreshSingle` preserves existing snapshot/vector state and skips repository, structured Qdrant and semantic embedding writes.
- If semantic embedding fails after structured state is persisted, the error is logged and the structured snapshot/vector remain available.
- New test: `src/feature-store/feature-store.refresh-skip.ai-002.spec.ts` — 1 suite / 1 test PASS; confirms no save or vector writes when Metrics are unavailable.

**HTTP and security acceptance**
- Backend HTTP DTO negative tests: 11/11 PASS for authentication, empty/whitespace input, invalid value types, maximum length and unknown properties.
- Feature Store `POST /feature-store/refresh` is protected by `AdminApiGuard`; the HTTP acceptance suite verifies missing server key configuration, missing header and incorrect key are rejected, while the configured key is accepted. The test mocks the service and does not execute a real refresh.
- Backend focused Jest evidence: 9 suites / 45 tests PASS, plus the separate refresh-safety suite 1/1 PASS.
- Previously recorded live service-chain, Python, TypeScript and Trace ID evidence remains as documented in the earlier AI-002 entry. TypeScript was not rerun after adding the final standalone refresh-safety test.

**Scope and limitations**
- No all-user backfill, Qdrant migration/re-index, legacy-point deletion, production DB write, real-user-data test or production deployment was performed.
- Matching consumer/query contract is verified at the Backend service/test boundary; end-to-end recommendation ranking quality and Mobile presentation are not part of AI-002.
- Production configuration, monitoring and rollout remain separate release gates.
- AI-001 Recommendation/Ranking remains separate and open.

**Non-rerun instruction:** preserve the passing evidence. Do not rerun unchanged suites or live checks. Re-test only if relevant source, configuration, model, contract or environment changes invalidate the recorded result.


### QA-02 / COM-015 — MySQL report-action transaction evidence — 2026-12-13

**Repository:** `yarsalam/backend`  
**Test file:** `src/report-block/report-block.mysql.integration.spec.ts`  
**Command:**
`MYSQL_INTEGRATION_URL=<isolated-test-database-url> npm test -- --runInBand src/report-block/report-block.mysql.integration.spec.ts`

**Result:** PASS — 1 suite, 6/6 tests.

| Scenario | Result |
|---|---|
| Confirm report status + receipt + Event + Outbox in one transaction | PASS |
| Three distinct confirmed reporters trigger a three-day system Admin Block | PASS |
| Concurrent same-`operationId` replay creates no duplicate effects | PASS |
| Same `operationId` with different payload is rejected | PASS |
| Event insertion failure rolls back report status and receipt | PASS |
| Reject report status + receipt + Event + Outbox atomically | PASS |

**TypeScript:** Backend build typecheck PASS.

**Cleanup:** After the suite, all synthetic fixture counts were zero: users, reports, receipts, events, outbox, admin blocks, and block actions.

**Database boundary:** Dedicated isolated MySQL database `yarsalam_report_test_20261213` only. No production database or data was modified; migration `20261213_create_admin_report_actions.sql` was not executed.

**What this enables:** The backend report-action service now has real-MySQL test evidence for durable action receipts, atomic audit/outbox writes, safe retry behavior, payload-conflict rejection, rollback, and the approved three-day automatic-block behavior. This supports reliable report moderation without duplicate administrative effects.

**Not verified:** Deployed HTTP/Passport authorization, live Admin Panel-to-Backend flow, production migration/schema, production runtime and credentials.

**Disposition:** COM-015 remains PARTIAL pending HTTP/deployed integration evidence. This record supplements the existing QA-02 evidence and does not change the recorded QA-02 closure decision.

<!-- AI-004 PACKAGE 1 — CONSENT EPOCH — 2026-12-15 -->
## AI-004 — Package 1: Text-analysis consent epoch and OCEAN — 2026-12-15

- **Repository:** `yarsalam/mobApp`
- **Branch:** `ai-004/personality-matching`
- **Commit:** `9d70d6c4ead05fb63829bf5b815fb7372862c2fd`
- **Commit message:** `fix(ai): enforce personality consent epochs`
- **Changed files:**
  - `src/personality/personality.service.ts`
  - `src/personality/personality.service.spec.ts`

**Implementation recorded**
- OCEAN text assessments carry the `consentGrantedAt` epoch associated with their analysis.
- `saveTextAssessment` validates the expected epoch under the user-row lock before persisting.
- A previous latest assessment is appended to assessment history when replaced; historical records are retained.
- An assessment from an earlier consent epoch is not exposed as the current text estimate and is not accepted as a current text-source Matching input.
- Re-grant after revocation creates a distinct monotonically increasing consent epoch.
- Tests cover revocation while analysis is in flight and revocation followed by re-grant before the analysis completes.

**Executed checks**
- `npx jest src/personality/personality.service.spec.ts --runInBand` — **PASS**, 1 suite, 17/17 tests.
- `npx tsc -p tsconfig.build.json --noEmit --incremental false --tsBuildInfoFile /tmp/ai004-package1-tsbuildinfo` — **PASS**.
- `git diff --check` — **PASS**.
- Commit and push completed. Local HEAD and remote branch SHA were both `9d70d6c4ead05fb63829bf5b815fb7372862c2fd`.

**What this enables:** A user who revokes text-analysis consent cannot have an in-flight assessment silently persisted into a later consent period. Re-grant does not reactivate an assessment from the earlier period as current. Replaced assessments remain preserved as history.

**Not verified:** Cache/Redis/Qdrant invalidation and stale vector behavior; sentiment/emotion read-path privacy; account resignation/suspension access; deployed HTTP/JWT or mobile behavior; production database/runtime behavior; complete AI-004 acceptance.

**Disposition:** Package 1 implementation and bounded checks recorded. **AI-004 remains OPEN.** This entry does not claim full Matching correctness, production readiness, or release approval.

<!-- AI-004-PACKAGE-2-ACCOUNT-ACCESS-2026-12-15 -->
## 2026-12-15 — AI-004 Package 2: Account Access

**Implementation commits**
- `7e537f2d73316edd9fe6d3b0927d2abb5f80fcb0` — `fix(ai): enforce account access eligibility`
- `75766a8dd5154658607265f9f56ac61f6a39e7d6` — `fix(account): enforce completed profile filtering`
- `ea1c1dfc6d49f4c87f9f78bebad66fa4336483e4` — `fix(account): enforce strict registration state`

**Latest commit verification:** local HEAD and `origin/ai-004/personality-matching` both reported `ea1c1dfc6d49f4c87f9f78bebad66fa4336483e4`.

**Latest registration test**
- File: `src/auth/services/auth-registration.account-access.qa-01.spec.ts`
- Result: 1 suite passed; 18 tests passed.
- Coverage includes invalid/null/undefined completion states, non-null and unknown account statuses, HTTP 409 for already-completed registration, and rejection before temporary-token issuance for invalid verification state.

**Other recorded Package 2 verification**
- Earlier focused/bundled run: 6 suites / 59 tests passed.
- After completed-profile filtering: 7 suites / 67 tests passed.
- TypeScript build check: PASS.
- `git diff --check`: PASS.

**Limitations / outstanding acceptance**
All above Jest results are Unit/Mock evidence. No real HTTP acceptance run or MySQL integration run is recorded for Package 2. Temporary-token HTTP route isolation, DB persistence and atomic completion transition remain open. No claim of full Package 2 closure or AI-004 closure is made.


<!-- AI-004-PACKAGE-2-HTTP-MYSQL-2026-12-15 -->
## 2026-12-15 — AI-004 Package 2: HTTP and MySQL acceptance evidence

**Repository:** `yarsalam/mobApp`
**Branch:** `ai-004/personality-matching`
**Test commit:** `87fb339` — `test(account): add HTTP and MySQL acceptance coverage`

### HTTP acceptance
- File: `src/auth/account-access.http.qa-01.acceptance.spec.ts`
- Result: **PASS — 1 suite, 12/12 tests.**
- Verified ordinary active/completed account access.
- Temporary registration token is rejected on ordinary endpoints.
- Ordinary token is rejected on the registration-completion endpoint.
- Ordinary token is rejected after the DB-backed test subject changes to suspended, resigned, admin-blocked, unknown, null-status, or incomplete state.
- Null-status/incomplete account is accepted only through the temporary registration completion flow.
- No-token and invalid token/route combinations are rejected.
- Successful POST registration completion returns HTTP 201, the expected NestJS default.

### Isolated MySQL integration
- File: `src/users/crud/user-crud.account-access.mysql.qa-01.integration.spec.ts`
- Database: disposable MySQL **8.0.46**, database `ai004_account_access`, host port `33317`.
- Result: **PASS — 1 suite, 4/4 tests.**
- Valid null-status/incomplete account transitions to active/completed.
- Invalid states are rejected and remain unchanged in the database.
- Caller-supplied protected fields cannot override server-owned state.
- Two concurrent completion attempts result in exactly one successful activation.

### Additional checks
- Backend TypeScript build check: **PASS**.
- `git diff --check`: **PASS**.
- Test files committed and pushed in `87fb339`.

### Evidence boundary
The HTTP suite uses a NestJS/Supertest test module with mocked repository/service dependencies; it is not deployed HTTP or production DB end-to-end evidence. The MySQL suite invokes the production service against real isolated MySQL but uses a limited `EntitySchema` projection, not the complete production User entity, relations, or migration chain. No production database or real user data was accessed.

**Disposition:** Package 2 now has bounded Unit/Mock, HTTP, and real-MySQL integration evidence. It does not prove full production-schema behavior, deployment configuration, or production runtime. **AI-004 remains OPEN** pending its other scoped packages and acceptance criteria. No release approval is implied.

<!-- AI-004-PERSONALITY-UNIT-24-2026-12-15 -->
## AI-004 — Personality service bounded verification — 2026-12-15

**Code/test reference:** `yarsalam/mobApp`, work branch `ai-004/text-evidence-engine`, test-fix commit `7272f20`.

**Developer-reported execution result:**
- `src/personality/personality.service.spec.ts` — PASS.
- `src/personality/questionnaire/bfi29-fa.config.spec.ts` — PASS.
- `src/feature-store/feature-store.service.spec.ts` — PASS.
- Jest aggregate: **3 suites passed, 24 tests passed, 0 failed**.
- `npm run build` (`nest build`) — PASS.

**Correction:** The invalid-evidence test fixture now returns source-indexed evidence objects containing `sourceIndex` and `quote`. The production quote-substring/source-index verification was preserved; no relaxation of consent checks or Tier-C requirements was made.

**Acceptance boundary:** Unit/Mock coverage and compilation only. No live HTTP/E2E, full production-schema DB, Redis, Qdrant migration/backfill, scientific validation dataset, independent psychometric assessment, or production Matching comparison is evidenced by this run. BFI-29 remains provisional and `matchingEligible: false` pending independent Tier-C validation. AI-004 remains OPEN; this ledger entry is not release approval.

<!-- AI-004-STRICT-ANALYSIS-CONSENT-REFRESH-2026-12-17 -->
## 2026-12-17 — AI-004: Strict Personality Analysis and Consent Refresh

**Repository:** `yarsalam/mobApp`
**Branch:** `ai-004/group4-matching-source-tests`
**Commit pushed:** `7b67e37c95f7efb2b7d2ddaa0214741a6f07e9ff`
**Commit message:** `fix(ai): enforce strict personality analysis and consent refresh`

### Implementation recorded

- Text evidence collection is bounded to at most 30 eligible user messages and 30 assistant prompts.
- Personality text analysis uses a strict LLM call path. Missing providers and provider failures return an unavailable-service error rather than silently using a rule-based fallback.
- Questionnaire consent revocation disables dependent Matching consent when its source depends on questionnaire evidence.
- Consent changes emit the Matching refresh event after persistence.
- A failed refresh does not restore revoked consent.
- Sentiment and emotion POST controller routes have `JwtAuthGuard`.
- Sentiment and emotion service paths validate account eligibility, text-analysis consent, message ownership and moderation state, and re-check the consent epoch after AI processing.
- Consent-scoped cache keys separate different consent epochs. This is not evidence that historical Redis entries are physically deleted.
- The implementation commit changed the OpenRouter client, its tests, PersonalityService, its tests, and PersonalityEvidenceService.

### Executed verification

- Focused Jest run: **6 suites passed, 59/59 tests passed**.
- `npx tsc --noEmit --incremental false` — **PASS**.
- `git diff --check` — **PASS**.
- Local HEAD and upstream branch HEAD matched at `7b67e37c95f7efb2b7d2ddaa0214741a6f07e9ff`.

### Corrections to earlier audit findings

The earlier statement that sentiment/emotion routes lacked visible JWT guards is stale: both POST routes currently use `JwtAuthGuard`. Their service paths also enforce text-analysis consent and re-check its epoch.

Revocation does not physically delete retained text assessment history. Older assessments are excluded from current valid exposure/use when their consent epoch no longer matches. Cache scope separation must not be described as physical cache deletion.

### Evidence boundary

These are bounded source-level and Unit/Mock checks. They do not prove deployed HTTP acceptance for every personality route, real Redis/Qdrant invalidation, prevention of every possible stale-vector re-upsert, pairwise Matching correctness, production database behavior, or production readiness.

BFI-29 remains provisional and is not independently Tier-C validated. No calibrated or Matching-eligible claim is made for it.

**Disposition:** This implementation and its bounded verification are recorded. **AI-004 remains OPEN.** No release approval is implied.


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

## 2026-12-17 — AI-004: Matching-consent revocation and Qdrant vector safety

**Repository:** `yarsalam/mobApp`
**Branch:** `fix/auth-device-verification-order-20261130`
**Base commit:** `c384045`

### Implementation recorded

- Matching-consent revocation emits a FeatureStore event after consent persistence.
- FeatureStore serializes revocation and the relevant refresh/preference vector writes using a per-user Redis lock.
- Revocation preserves the existing `user_vectors` Qdrant point and clears only the five personality dimensions, retaining the non-personality dimensions and payload.
- Preference updates re-check Matching eligibility under the same lock and use a zero personality vector when eligibility is false or cannot be established.

### Executed verification

- `src/feature-store/feature-store.personality-consent-revocation.ai-004.spec.ts`: **1 suite, 5/5 tests PASS**.
- `npx nest build`: **PASS**.
- `git diff --check`: **PASS**.
- `npx tsc --noEmit --incremental false`: not clean due to errors in `admin-actor.guard.spec.ts` (Jest globals) and `moderation-preview.spec.ts` (constructor argument count). These errors were not reported in the changed AI-004 source or focused test files.

### Evidence boundary

The focused Jest tests use mocks and do not establish live Redis/Qdrant operation, distributed lock behavior under real concurrency, deployed HTTP acceptance, or production stale-vector protection. No production database or user-data change is claimed.

**Disposition:** This entry records bounded implementation and test evidence only. **AI-004 remains OPEN.** No release approval is implied.

<!-- PACKAGE-1-MATCHING-EXECUTION-2026-12-17 -->
## 2026-12-17 — Package 1 Matching and Suggestions bounded execution evidence

**Repository:** `yarsalam/mobApp`
**Local branch / HEAD reported:** `fix/auth-device-verification-order-20261130` / `aca99a804e94a7c94843f9edf2076358f1bce9c1`

### Executed commands and results

1. `npm test -- --runInBand src/suggestion/retrieval/vector-search.service.spec.ts src/suggestion/scoring/revenue-scorer.service.spec.ts src/suggestion/optimization/diversity-optimizer.service.spec.ts`
   - **PASS — 3 suites, 12/12 tests.**
2. `npm test -- --runInBand src/feed/suggestions.services.qa-01.integration.spec.ts`
   - **PASS — 1 suite, 4/4 tests.**

**Aggregate:** **4 suites, 16/16 tests PASS.** The missing/invalid primary feature snapshot warning was expected by a test that asserts scoring is skipped.

### What these tests establish
- Semantic retrieval query contract at the mocked service boundary.
- RevenueScorer bounded behavior, including skipping scoring when the primary feature snapshot is missing.
- MMR pairwise personality behavior when both users have valid personality vectors and safe behavior when personality is unavailable.
- Feed/Suggestions service orchestration: blocked/duplicate/wrong-city/moderated filtering; MMR order preservation; only valid Scorer candidates reaching MMR/enrichment; invalid user ID returns an empty result without external calls.

### Source findings and open gates
- Active product path: `GET /suggestions` → SuggestionService → retrieval → RevenueScorer → MMR → enrichment/filtering → Mobile `SuggestionsList`.
- The QA-01 file uses mocked dependencies; despite its `integration.spec.ts` filename, it is not deployed HTTP, real DB, Redis or Qdrant integration.
- RevenueScorer fallback probabilities 0.2/0.3/0.1, neutral 0.5 defaults for missing vectors and default trust value remain a missing-data policy concern. The existing LTV-separation test varies `avgLTV`; it does not independently vary `purchaseProbability`.
- FeatureStore eligibility is checked before personality is used, but the Scorer/MMR tests mock FeatureStore. Live DB/Redis/Qdrant wiring and stale-vector behavior remain unverified.
- BFI-29 card is mounted in Mobile Settings and calls questionnaire GET/PATCH/POST hooks. The inspected Backend Personality controller/module did not expose matching questionnaire routes or a persistence writer; the whole-repository grep did not complete. BFI-29 remains provisional and `matchingEligible=false`. Gate the active card from Release-1 until the Backend contract and HTTP acceptance exist.

**Disposition:** This entry records bounded Package 1 test evidence only. AI-001 remains OPEN, AI-035 remains PARTIAL, AI-004 remains OPEN. No production, Full Acceptance or Release-1 approval is implied.


<!-- PACKAGE-1-MATCHING-SOURCE-AUDIT-2026-12-18 -->
## Package 1 — Source audit checkpoint — 2026-12-18

**Repository snapshot:** `yarsalam/mobApp`, branch `fix/auth-device-verification-order-20261130`, base HEAD `26405286d865e93491b839e3ed4910c2120983ac`.
**Local scoped status:** developer-reported `git status` and unstaged/cached diffs were empty for the six scoped Suggestion source/spec files. This is not a full-worktree cleanliness claim.

### New source findings (no code change/test run in this checkpoint)
- The active SuggestionService order is retrieval → RevenueScorer → MMR → enrichment. Active status and target gender are checked during retrieval, but block, moderation and optional city constraints are applied in enrichment after scoring/MMR. This is a Package 1 ordering gap.
- QA-01's 4 passing mocked orchestration tests assert final filtering and order; they do not assert that hard-ineligible candidates never reach RevenueScorer/MMR.
- RevenueScorer fallback probabilities remain 0.2/0.3/0.1. The entity defaults probability fields to zero, and metrics can yield zero with no denominator; no observation-count/provenance field was established in the inspected entity.
- Missing behavior/geo inputs can contribute neutral 0.5; missing trust can default to 50; preference can fall back to profile. Active weight normalization currently excludes personality only.
- MMR zero-fills optional base-vector segments and uses 0.5 for unavailable base comparisons. Pairwise personality use remains gated on both users having valid non-zero five-axis vectors; its unit tests use mocked FeatureStore.

### Previously executed evidence (carried forward; not rerun)
- VectorSearch + RevenueScorer + MMR: 3 suites / 12 tests PASS.
- Feed/Suggestions QA-01 orchestration: 1 suite / 4 tests PASS.
- Aggregate: **4 suites / 16 tests PASS**, Unit/Mock and mocked service orchestration only.

### Required next actions within Package 1
1. Apply block/moderation/city hard constraints before Scorer and MMR, preserving eligible-candidate order.
2. Establish explicit missing/observed semantics for probabilities and optional features; normalize weights over actual evidence only.
3. Add tests for pre-ranking exclusions, absent feature dimensions, observed-zero vs unavailable probability, and purchase-probability/LTV ranking separation.
4. Rerun only the affected focused suites, then record exact output before updating status.

**Disposition:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No new PASS, no code implementation claimed, no Release-1 approval.

<!-- PACKAGE-1-HARD-CONSTRAINT-PREFILTER-2026-12-18 -->
## Package 1 — Hard-constraint pre-ranking implementation evidence — 2026-12-18

**Repository:** Backend `yarsalam/mobApp`
**Base HEAD:** `2f235e212a9babb17497c50103ca52f8ef0d5315`
**Implementation files:** `suggestion.service.ts` and `suggestions.services.qa-01.integration.spec.ts` (local changes; not yet committed).

### Change recorded
Suggestion candidate eligibility is now evaluated before `RevenueScorer.scoreBatch()` and MMR. The prefilter checks safe candidate IDs, duplicate/self IDs, user existence and active status, target gender, optional city, blocked relation and `canAppearInFeed()`. Retrieval order is retained. Eligibility lookup exceptions fail closed. Enrichment keeps final checks to guard against eligibility changes after prefiltering.

### Verification evidence
- Focused test command covering QA-01, VectorSearch, RevenueScorer and MMR: **4 suites / 16 tests PASS**.
- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS.
- Prettier check for both implementation/spec files: PASS.
- `git diff --check`: PASS.

QA-01 now asserts that blocked, wrong-gender and non-feed-eligible candidates do not reach Scorer/MMR. This is mocked service-orchestration evidence, not live integration evidence.

### Outstanding gates
1. Add a dedicated wrong-city pre-ranking regression test.
2. Add explicit fail-closed lookup-error coverage.
3. Resolve missing/invalid probability and optional-feature evidence semantics.
4. Normalize score weights over actually available feature evidence.
5. Test purchase-probability/LTV isolation from compatibility and decision ranking.
6. Verify real HTTP, MySQL, Redis and Qdrant behavior before claiming infrastructure acceptance.

**Ledger disposition:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No identifier promotion, Release-1 approval or Full Acceptance.

<!-- PACKAGE-1-HARD-CONSTRAINTS-EXECUTION-2026-12-18 -->
## 2026-12-18 — Package 1: hard constraints before ranking

**Repository:** `yarsalam/mobApp`
**Branch:** `fix/auth-device-verification-order-20261130`

### Implementation
`SuggestionService` now performs candidate eligibility checks before RevenueScorer and MMR. The checks cover active status, requested target gender, optional city, effective block relation and moderation eligibility through `canAppearInFeed()`. Candidate IDs are sanitized/deduplicated and eligible order is retained.

An incomplete relation batch, user lookup failure or relation lookup failure fails closed before scoring. Final enrichment rejects a candidate if its relation record is missing or blocked.

### Executed commands and results
Focused Jest run:
- `src/feed/suggestions.services.qa-01.integration.spec.ts`
- `src/suggestion/retrieval/vector-search.service.spec.ts`
- `src/suggestion/scoring/revenue-scorer.service.spec.ts`
- `src/suggestion/optimization/diversity-optimizer.service.spec.ts`

**Result: 4 suites / 20 tests PASS.**

Additional QA-01 cases cover:
- Incomplete pre-ranking relation batch.
- Pre-ranking user lookup failure.
- Pre-ranking relation lookup failure.
- Incomplete final relation batch.

Other checks:
- Prettier on the two changed files: completed.
- `npx tsc --noEmit --incremental false -p tsconfig.build.json`: **TSC_EXIT=0**.
- `git diff --check`: **DIFF_CHECK_EXIT=0**.

### Evidence boundary
QA-01 uses mocked dependencies and is not live HTTP/DB integration. No live Redis/Qdrant, Mobile runtime, deployed server, production ranking quality or Release-1 acceptance is claimed. No production database or user-data mutation is claimed.

### Remaining Package 1 work
Missing probability provenance and no-observation semantics, available-feature-only weight normalization, purchase probability/LTV isolation, MMR missing-segment invariants, live Redis/Qdrant tests and HTTP-to-Mobile acceptance remain open.

**Disposition:** AI-001 OPEN; AI-035 PARTIAL; AI-004 OPEN. No Full Acceptance or Release-1 approval.

## Package 1 — Execution ledger update (2026-12-18)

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
**Result: PASS for the listed local test and static-check scope only. Package acceptance remains OPEN.**

Evidence:
- Jest: 6 suites passed, 38 tests passed.
- TypeScript: `npx tsc --noEmit --incremental false -p tsconfig.build.json` completed without errors.
- Diff hygiene: `git diff --check` completed without errors.

Implementation evidence:
- Preference data is no longer synthesized from profile vectors.
- Historical combined preference vectors are preserved without assigning them a positive/negative meaning.
- Ambiguous legacy-only preference data blocks new learning pending a reviewed manual migration.
- Compatibility ranking uses available evidence and does not fabricate missing component scores.
- Commercial/revenue evidence is conservatively unavailable until stored values have trustworthy observation provenance.

No database migration or destructive data operation was performed by this patch.

Not verified by this ledger entry: live HTTP, real DB, Redis, Qdrant, or Mobile acceptance. Do not treat these 38 tests as proof of those integrations. Package 1 remains IN PROGRESS.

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
## 2026-12-18 — Package 1: HTTP boundary and Mobile loading/error-state checkpoint

### Executed evidence
- Backend command: `npm test -- --runInBand src/feed/suggestions.controllers.qa-01.http.acceptance.spec.ts`
  - **1 suite passed; 11 tests passed.**
  - The two `relation lookup failed` Nest exception logs are deliberate failure-path fixtures; their corresponding assertions passed by requiring HTTP 500 rather than a successful response.
- Backend command: `npx tsc --noEmit --incremental false -p tsconfig.build.json`: PASS.
- Backend `git diff --check`: PASS.
- Mobile command: `npx jest --runInBand src/components/LoadingWrapper.test.tsx`
  - **1 suite passed; 4 tests passed.**
  - Verified skeleton while initially loading, error instead of empty state after failure, empty state after successful empty response, and retention of existing data when refresh fails.
- Mobile `npx tsc --noEmit`: PASS.
- Mobile `git diff --check`: PASS.

### Acceptance boundary and disposition
- Backend HTTP tests use a synthetic QA guard and mocked service dependencies. They verify controller boundary behavior, not real JWT or live service integration.
- Mobile tests cover LoadingWrapper behavior only. Retry wiring in SuggestionsList and FeedSlider has not been independently tested in this checkpoint; no device/runtime acceptance is claimed.
- No live MySQL, Redis, Qdrant, deployed API, or HTTP-to-Mobile end-to-end acceptance is claimed.
- No database deletion or schema migration is part of this checkpoint.
- **Package 1 remains IN PROGRESS.** No AI identifier promotion, Release-1 approval, or Full Acceptance is authorized.

### HTTP invalid-limit input coverage clarification
- Explicit cases: `limit=abc`, `limit=`, and `limit=%20%20` (whitespace-only). All pass `undefined` to the service, preserving the service-owned default and clamp.

<!-- PACKAGE-1-MOBILE-RETRY-WIRING-2026-12-18 -->
## 2026-12-18 — Package 1: Mobile Feed and Suggestions retry-wiring checkpoint

### Executed evidence
- Mobile command:
  `npx jest --runInBand src/components/LoadingWrapper.test.tsx src/components/user/FeedRetry.acceptance.test.tsx`
  - **2 suites passed; 8 tests passed.**
  - `LoadingWrapper.test.tsx`: 4 tests covering initial skeleton, request error, successful empty state, and preservation of existing data after refresh failure.
  - `FeedRetry.acceptance.test.tsx`: 4 tests covering Feed `refreshFeed`, Suggestions `refetch`, and loading presentation while each retry is fetching.
- Mobile `npx tsc --noEmit`: PASS.
- Mobile `git diff --check`: PASS.

### Acceptance boundary and disposition
- Retry tests use mocked hooks and React test renderer. They establish local component wiring, not real network or backend behavior.
- No physical-device/runtime, deployed API, live JWT, MySQL, Redis, Qdrant, or HTTP-to-Mobile end-to-end acceptance is claimed.
- No backend implementation, database deletion, or schema migration is part of this checkpoint.
- **Package 1 remains IN PROGRESS.** No AI identifier promotion, Release-1 approval, or Full Acceptance is authorized.

<!-- PACKAGE-1-MOBILE-BACKEND-RUNTIME-2026-12-18 -->
### Package 1 — Mobile-test Backend runtime acceptance record (2026-12-18)

Commands/evidence:
- `npx jest --runInBand src/report-block/report-block.qa-02.acceptance.spec.ts` — 1 suite / 33 tests PASS.
- `npx tsc --noEmit --incremental false -p tsconfig.build.json` — PASS.
- `git diff --check` — PASS.
- `docker compose -f docker-compose.mobile-test.yml restart mobile-test-backend` — container remained running; NestJS logged successful startup.
- `GET /ops/health` — HTTP 200, aggregate `critical`; MySQL and Redis healthy, Qdrant down.
- Unauthenticated `GET /feed` and `GET /suggestions?limit=10` — HTTP 401 each.

Defects / limitations:
- Qdrant container was exited; FeatureStore initialization failed with `fetch failed`.
- Mobile-test database lacks `admin_user_blocks`; expiry job logged table-not-found errors. No DB mutation or migration was performed.
- Authenticated API calls and actual emulator/mobile acceptance have not been performed.
- Local `Report.confirmedBy` metadata fix is not yet committed to GitHub.

Disposition: Package 1 IN PROGRESS. These checks do not constitute release approval.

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
## Package 1 — Main database schema recovery and Mobile smoke acceptance — 2026-12-18

### Change and safety evidence
- Target database was explicitly verified as `yarsalam`, used by the main Backend on port 5001.
- A full database backup was created before DDL execution and passed `gzip -t`.
- Reviewed DDL: `database/manual-migrations/20261218_create_admin_user_blocks.sql`.
- The migration created `admin_user_blocks` and `admin_user_block_actions`.
- Both tables were verified with their expected primary/unique keys and foreign keys; both foreign keys use `ON DELETE RESTRICT`.
- Both tables had zero rows at verification time. No existing application/user rows were deleted or modified by this table creation.
- `DB_SYNC=false` remained unchanged; no automatic TypeORM synchronization was enabled.

### Runtime evidence
- Main Backend `/ops/health` returned HTTP 200 with `overall: healthy`.
- The Android emulator is configured to reach `http://10.0.2.2:5001`, which routes to the main Backend and database `yarsalam`.
- User-reported manual acceptance: profile access succeeded; logout followed by login succeeded.
- A filtered Backend log review found no matching AdminUserBlock missing-table or expiry-job errors in the checked interval.

### Evidence classification and remaining work
- Schema/health checks are bounded infrastructure evidence.
- Profile and logout/login results are user-reported manual smoke acceptance, not automated end-to-end tests.
- Authenticated Feed/Suggestions, remaining product flows, and full Package 1 exit criteria remain OPEN.
- This checkpoint supersedes earlier statements that the active emulator path was using `yarsalam_mobile_test`; those statements remain historical records of the earlier isolated test setup.
- AI-001 remains OPEN; AI-035 remains PARTIAL; AI-004 remains OPEN.
- **Package 1 remains IN PROGRESS. No transition to Package 2 or Release approval is implied.**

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
## Package 1 — Git publication ledger entry (2026-12-19)

**Result: PASS — Git publication only**

The local backend branch `fix/auth-device-verification-order-20261130` was successfully pushed to its matching origin branch. Remote advanced from `97521f9` to `b6fc07e` through a fast-forward update. The published range contains 163 commits and its committed diff reports 59 files changed, 6609 insertions and 786 deletions. The committed diff passed `git diff --check`.

**Acceptance boundary:** This entry records successful publication, not full Package 1 completion. Outstanding runtime, infrastructure, authenticated API and real mobile-device evidence must not be marked PASS without separate verification. Package 1 remains **IN PROGRESS**.

<!-- LOCAL-BOUNDED-VERIFICATION-2026-12-24 -->
## 2026-12-24 — Local bounded Backend verification ledger

### Batch P1 — Suggestions and Feature Store

**Result: PASS — bounded unit/mock and service orchestration**

Executed suites:

- `src/suggestion/retrieval/vector-search.service.spec.ts`
- `src/suggestion/scoring/revenue-scorer.service.spec.ts`
- `src/feed/suggestions.services.qa-01.integration.spec.ts`
- `src/feature-store/feature-store.service.spec.ts`

Result: **4 suites passed; 42 tests passed; 0 failed.**

This batch provides regression evidence for the Suggestions retrieval/scoring path, Feed orchestration, and Feature Store service behavior. Mocked dependency failures exercised by the tests are not evidence of live infrastructure acceptance.

### Batch AI-004 — Tier-C Matching and consent routing

**Result: PASS — bounded Backend regression tests**

Executed suites:

- `src/personality/personality-independent-matching-consents.qa-05.spec.ts`
- `src/personality/personality-matching-source-routing.qa-04.spec.ts`
- `src/personality/ai004-group5-shared-matching-and-auxiliary.qa-04.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.matching.qa-05.spec.ts`
- `src/suggestion/suggestion.personality-tier-c.http.qa-06.spec.ts`

Result: **5 suites passed; 31 tests passed; 0 failed.**

The Tier-C QA-05 and QA-06 fixture metadata was corrected from `personalityMatchingConsent` to the canonical `personalityMatchingQuestionnaireConsent` property read by `PersonalityService`.

The QA-06 suite exercises the Nest HTTP controller in a test application with a synthetic QA identity override. It is not a deployed authenticated API or real-user JWT acceptance test.

### Static checks

- Production TypeScript configuration:
  `npx tsc --noEmit --incremental false -p tsconfig.build.json` — PASS, exit 0.
- `git diff --check` — PASS.

### Evidence limitations and disposition

The P1 and AI-004 batches are distinct executions; their counts are not presented as a deduplicated aggregate.

Not established by these batches:
- Live MySQL integration for the complete product flow.
- Live Redis and Qdrant behavior under the accepted Matching path.
- Deployed authenticated HTTP acceptance.
- Real Mobile/emulator end-to-end acceptance.
- Race-condition and production concurrency acceptance.

AI-001 remains OPEN; AI-004 remains OPEN; AI-035 remains PARTIAL. Package 1 remains IN PROGRESS. No Release-1 or Full Acceptance approval is implied.

<!-- PHONE-SERVICE-REGISTRATION-ACCEPTANCE-2026-12-24 -->
## AUTH / Phone Service implementation record — 2026-12-24

- Commit: `edbc2db9c205eb0e029f6674af12b6ff701dbcf9`
- Scope: `src/user-phones/user-phones.service.ts`.
- Change: separated `markAsRegistrationAccepted` from `markAsActived`; registration acceptance now sets `isVerified`, `isActive`, and `verifiedAt`; profile completion activation only sets `isActive`.
- Evidence: `npx jest src/user-phones/user-phones.service.spec.ts --runInBand` — PASS, 1 suite / 1 test; `npx tsc --noEmit --incremental false -p tsconfig.build.json` — completed successfully.
- Evidence limitation: the passing unit test is for `verifyCode` ownership and does not directly exercise `markAsRegistrationAccepted`. No dedicated HTTP/DB acceptance result is recorded here.
- Acceptance status: implementation/typecheck evidence only; registration acceptance remains unverified at HTTP/DB level.


<!-- QA-EXECUTION-UPDATE-2026-12-24 -->
## QA execution update — 2026-12-24

### Mobile regression verification
- Result: PASS.
- Jest suites: 26 passed.
- Tests: 102 passed.
- Mobile commit: `91c34a64c6dbec02e6e01d5a2374565138afd2a9`.
- Branch: `fix/mobile-login-button-suggestion-reason-20261221`.
- Remote synchronization: local HEAD and upstream were reported equal.
- Scope: executed Mobile Jest regression suite. This does not establish full emulator, deployed API, or cross-service end-to-end acceptance.
- Exact shell invocation was not retained in the supplied execution record; no command is inferred here.

### Backend AI Assistant regression verification
- Command: `npx jest --runInBand src/ai-assistant`
- Result: PASS.
- Suites: 4 passed.
- Tests: 37 passed.
- Scope: Backend AI Assistant Jest tests. This does not establish deployed authenticated API, cross-user conversation denial, live provider availability, or full Mobile E2E acceptance.

### Backend static verification
- Command: `npx tsc --noEmit --incremental false -p tsconfig.build.json`
- Result: PASS.
- Command: `git diff --check`
- Result: PASS.

### Acceptance boundary
- These results are independent bounded verification batches; their test counts must not be added as a unique-test total without deduplication.
- Mobile regression success does not close Package 3.
- AI Assistant tests do not close Package 6.
- Package 1 remains IN PROGRESS.
- Package 6 remains IN PROGRESS.
- No Release-1 or Full Acceptance approval is implied.
- No database migration, production mutation, or deployment is established by these tests.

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
## Package 6 execution ledger — 2026-12-26

### Published commits and integration
- Backend feature head before merge: `9e3013705c66c7d3772d6ea1aaf0f7f598d73415`; PR #48 merged into `main` as `0e1f1259d4cf225b8239a0fb7d8da58e1745ce53`.
- Backend Moderation fix head: `8528b8d07d6c2f589ee6e4ff117e90674fff2ad9`; PR #47 merged into the Backend feature branch as `7673c5537ea2c79a5816200205d21f11330bc27d`, then included in PR #48.
- Mobile feature head: `98cca992f2d7ec26dc97714b36ccc552a8c136eb`; PR #30 merged into Mobile `main` as `d1e3fc6e7916feb0a2a322cf712d1e1f2e105fcc`.

### Test evidence
| Area | Result | Evidence boundary |
|---|---:|---|
| Python moderation | 11/11 PASS | Python unit tests; not deployed HTTP acceptance |
| Backend moderation service | 22/22 PASS | Jest unit/service tests; not full send/edit E2E |
| Feed scoring | 4/4 PASS | Jest scoring tests; deterministic score behavior, not measurable live-feed impact |
| Backend TypeScript | PASS | `npx tsc --noEmit --incremental false -p tsconfig.build.json` |
| Diff validation | PASS | `git diff --check` on reviewed changes before publication |

### Limitations / status decision
- Actual post-change moderation allow/block outcomes through the deployed app are not established by the evidence above. HTTP 200 alone is not a moderation acceptance assertion.
- No successful CI/APK workflow run is recorded here; no APK packaging or device E2E PASS is claimed.
- AI-005 remains SOURCE GAP; AI-006 remains PARTIAL; AI-023 remains OPEN; AI-028 remains PARTIAL because the chat rewrite consumer exists but the Moderation correction consumer and its independent tests are not established.
- Package 6 remains **IN PROGRESS**. The merged commits and bounded tests do not close the package or authorize Release-1/full acceptance. Existing PASS evidence is not to be repeated without a relevant change.

## Package 7 — AI-008 implementation and CI closeout — 2026-12-28

<!-- PACKAGE-7-AI008-CI-CLOSEOUT-2026-12-28 -->

**Source integration**
- Repository: `yarsalam/mobApp`
- PR: #50 — merged and closed.
- Merge commit: `02da2fa501d05dfd09bd37f44bb3b3601071b5c0`
- PR head: `0d5fd3161cece13608ed9ee523d98dfb1e660c58`
- Changed files: 9; 14 commits squashed into the merge commit.

**Test evidence**
- `src/ai-image/ai-image.processor.spec.ts` and `ai-image.service.spec.ts`: 2 suites / 8 tests PASS.
- `python-ai/tests/test_ai_image_safety_contract.py`: 8/8 PASS.
- `python-ai/tests/test_ai_verification_contract.py`: 5/5 PASS.
- Targeted Python compile: PASS.
- Backend TypeScript check: PASS.
- Production Compose validation: PASS.
- `git diff --check`: PASS.
- PR-head GitHub Actions: Compose configuration validation, Python Image and Verification Contracts, Backend Safety and Package 7 Contracts, Backend runtime image — all completed with SUCCESS.
- No end-user consent field/gate was introduced; mandatory internal service authentication remains required.

**Disposition and limits**
- Package 7 implementation/CI delivery: **COMPLETE for this batch**.
- Full Package 7 acceptance: **OPEN**. AI-008 still requires evidence for the complete upload→queue→Python→persistence→authorized-display path and actual worker-level NSFW/EXIF integration. AI-009 remains PARTIAL; AI-010 remains PARTIAL.
- This is not Release-1 or Full Acceptance approval. Existing open criteria remain in force.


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


## Package 8 — Feedback and Model Learning — Implementation checkpoint (2026-12-28; not final acceptance)

**Scope:** AI-007, AI-032, AI-033; packs ai_feedback, ai_uplift, ml_service; Mobile and Admin AI Ops.

**Product decision:** Consent is not required to submit feedback or use these feedback records for training. This supersedes earlier consent-gate wording for AI-007/AI-033. No consent field or consent filter is introduced.

**Implemented on feature branches:**
- Backend feedback creation derives userId from JWT, stores outputId and the exact selected provider/modelVersion, and uses a unique output/user/feature key so retries update the same record.
- The AI feedback processor sends single feedback at the top level and sends train_conversion arrays to /feedback/train_batch; image feedback uses the same top-level contract.
- Python persists direct feedback events to a file-backed stream idempotently, merges them with the NestJS training batch, trains a feedback-label classifier from explicit user ratings, creates immutable candidates, records provenance/evaluation, reports feedback-score drift, and supports explicit promotion/rollback.
- Python ai_uplift creates versioned candidates and supports promotion/rollback. ml_service reports only configured model/embedding versions.
- Admin AI Ops exposes registry, drift, promotion and rollback; lifecycle mutations are Superadmin-only.
- Mobile FeedbackWidget submits outputId and the exact provider/modelVersion only for personalized model-generated advice.

**CI evidence:**
- Backend yarsalam/mobApp branch feat/package-8-feedback-model-learning-20261228, tested code commit 1712e7c9eeee85a359f20d6f41ce1194a3150e32; subsequent commits on this branch only update QA documentation: workflow run 52248398872 succeeded; 4 Jest suites/27 tests, 6 Python lifecycle/API tests, and tsc --noEmit --incremental false -p tsconfig.build.json passed.
- Mobile yarsalam/mobile branch feat/package-8-feedback-model-learning-20261228, head 26ea3fe92e8f16ac370d2a3e63cc322e9a7288ef: workflow run 52247052516 succeeded; npx tsc --noEmit passed.
- Admin yarsalam/admin-panel branch feat/package-8-feedback-model-learning-20261228, head 2561cdfd671d1a2d00ceb09e777578501463c058: workflow run 52247841979 succeeded; server build and web typecheck passed.

**Not yet proven:**
- The manual migration database/manual-migrations/20261228_package8_feedback_provenance.sql has not been applied to a live database.
- Live Mobile → NestJS → BullMQ → Python → persistent model artifact execution has not been run against the deployed stack.
- Persistence of registry/artifact directories across container recreation has not been verified.
- A deployed Superadmin rollback rehearsal has not been performed.

**Disposition:** AI-007, AI-032 and AI-033 remain PARTIAL. Do not mark Package 8 COMPLETE until the outstanding runtime evidence is collected.


## Package 8 — Feedback and Model Learning — bounded live closure (2026-12-28)

**Disposition:** Package 8 delivery milestone CLOSED for the bounded operational scope demonstrated below. This entry does not grant model-quality approval or overall release approval. AI-033 is PASS limited to the Mobile feedback widget and traceable ingestion flow; AI-007 and AI-032 remain PARTIAL because evaluation data is insufficient and remaining lifecycle scope is not fully proven.

**CI evidence**
- Backend run `52325350539`: `backend-feedback-contract` and `python-feedback-and-uplift-lifecycle` SUCCESS.
- Mobile run `52247052516`: `mobile-typecheck` SUCCESS.
- Admin run `52298212900`: `admin-server-build` SUCCESS; Admin web typecheck had also passed locally.

**Live deployment and data evidence**
- Applied migration `20261228_package8_feedback_provenance.sql`; schema includes nullable `outputId`, `modelVersion`, and unique index `uq_ai_feedback_output_user_feature`.
- Before rebuilding `ai_feedback`, backed up named volume `backend_feedback_models` to `.qa-backups/package8-live-deploy-14051007-201957/feedback-models-before-deploy.tar.gz`; SHA-256 `8172919e029a3a34cc06e35a476ba37b425a8bfbf843f07451c58f8d508bc7e0`.
- Rebuilt/recreated only `ai_feedback` with `--no-deps`; health returned HTTP 200. Host and running-container `conversion_trainer.py` SHA-256 both equaled `dba1db92806503d6a5d79f8b7ca3ec8c3053fc6bb11d85b85935b175f266cfb1`. Runtime thresholds: minimum training samples 10, minimum evaluation total 50, minimum holdout 10. Active model remained `feedback-20261228115300-67752ef0`.
- Live admin query returned 16 rows: 10 with both `outputId` and `modelVersion`, 6 legacy rows without complete provenance.
- Live training request returned HTTP 201, job `feedback-batch-1798479883412`, submitted 16 records (IDs 4–19). Backend audit: IDs 10–19 `included_in_candidate`; IDs 4–9 `excluded_missing_provenance`.
- Candidate `feedback-20261228174443-487911c1`: `trainingSamples=10`, `provenanceSamples=10`, `submittedSamples=16`, `conversionEvaluationStatus=insufficient_evaluation_samples`, `feedbackEvaluationStatus=insufficient_labeled_samples`, `promotionEligible=false`. Active model was not changed and candidate was not promoted.
- Registry retains deployed rollback event from `feedback-20261228145418-f5c0dc53` to `feedback-20261228115300-67752ef0` at `2026-12-28T15:15:15.213655+00:00`.

**Remaining limitation**
The current trainer requires at least 50 provenance-complete records and 10 holdout samples for evaluation. Only 10 complete records are currently available. Continue collecting real feedback; rerun evaluation only after the threshold is met. Do not promote the current candidate. The verified rollback covers the AI Feedback model only; full Campaign Uplift and ml_service model lifecycle/persistence are not claimed as PASS. The 2026-12-28 product decision remains: no consent gate is required for feedback collection/training.


## Package 8 — final disposition (2026-12-28)

**Status: PARTIAL.** The live dataset has 10 provenance-complete feedback records, below the required 50-record evaluation threshold. Therefore the candidate evaluation remains insufficient and model promotion is blocked. Keep Package 8 recorded as PARTIAL for this sample-count reason; do not claim model-quality PASS or promote the candidate. Proceed to Package 9 with this limitation documented.

## Package 9–15 continuation — 2026-12-29 — bounded implementation evidence

**Branch:** `feat/package-9-15-minimum-acceptance-20261229`

### Package 9 — SEO/AEO
- **Changed:** AEO provider failures now return `status: error` and `mentioned: null`; mention-rate calculation excludes failed provider calls and reports unavailable when every check fails.
- **Changed:** AEO API now returns `data_available`, `checked_count`, `failed_count`, and nullable `mention_rate`.
- **Tests added:** provider failure classification, exclusion of failed checks from mention-rate, and all-failed unavailable behavior.
- **Not verified:** Python test execution, live provider behavior, Redis persistence/history, Admin consumption, recommender training/callsite, backlink data/callsite, and SEO forecast runtime.

### Package 10 — Support Intelligence
- **Changed:** removed the fixed `0.85` ticket confidence. Confidence is now derived from observed category, priority, and sentiment evidence; the response identifies the calculation method and sentiment source.
- **Tests added:** evidence-sensitive confidence, bounded confidence, and transformer confidence propagation.
- **Not verified:** Python test execution, real model availability/calibration, human approval flow, Admin ticket analytics, and deployed behavior.

### Package 11 — Revenue/Monetization
- **Preserved:** existing RevenueScorer separation and tests that prevent LTV/purchase/trust values from changing compatibility ranking. No duplicate scoring implementation was introduced.
- **Open:** refund/chargeback reconciliation, acquisition-source missingness, actual purchase cohort reconciliation, and experiment runtime evidence. No PASS status is claimed.

### Package 12 — AI Ops/Configuration
- **Changed:** default health registry URLs for AEO Tracker, Backlink Quality, and AI Support now match the current Compose service names/internal ports.
- **Tests added:** health registry endpoint contract coverage in `system-health.qa-05.spec.ts`.
- **Not verified:** Jest execution, deployed container health, secret isolation, rollback, and full AI Pack Control Center authorization.

### Package 10 — removal of unused fabricated output
- **Removed:** the unconsumed `/api/seo-insights` endpoint and its hardcoded sample metrics from AI Support, plus the unused NestJS proxy and its HTTP-module dependency. Repository search found no other in-repository consumer of this method/endpoint.
- **Not verified:** external consumers, Python tests, and Backend TypeScript/Jest execution.

### Package 13 — Audience foundations
- **Removed:** the unused `UserEventService.getUserStats()` compatibility stub that returned hardcoded zero metrics. Repository search found no in-repository callsite; canonical user-level metrics remain in `UserMetricsService`.
- **Not implemented:** Admin aggregate audience/funnel/cohort consumer, minimum cohort enforcement, event reconciliation, and privacy acceptance. No AUD identifier is marked PASS.

### Package 14 — Advanced product features
- **Existing source/test evidence:** AI-024 public-profile explanation, AI-025 approved-message conversation summary, and AI-026 visible-field compatibility explanation are implemented in `AiProductFeaturesService`; targeted tests already exist in `ai-product-features.service.spec.ts`.
- **Existing endpoint evidence:** AI-028 rewrite-message endpoint is present and documented as returning a draft, never sending it.
- **Open:** AI-022 ranking-grounded reasons, AI-023 own-profile analysis, AI-027 profile completion guidance, Mobile consumption, and execution of the existing targeted tests. No overall AI-022..028 PASS is claimed.

### Package 15 — Full Acceptance
- **Open:** complete release gate across AI-001..AI-036, AUD-001..AUD-005, and all 17 Packs. Existing historical PASS evidence remains unchanged.

**Evidence boundary:** Source changes and test cases were committed to the branch through GitHub. No Python/Jest/TypeScript command or deployed HTTP test was run in this environment. These additions are implementation/test artifacts only; they do not establish PASS. Existing historical PASS evidence remains unchanged.


## Package 9–15 execution record — 2026-12-29

### Changes recorded
- AI-011: Forecast requires at least 14 daily observations, validates the requested horizon, times out the Python call, returns an explicit unavailable error, and records whether the series is the registration proxy or operator-supplied. Admin displays provenance.
- AI-013: AEO history is exposed through NestJS and shown in Admin SEO Studio. SEO metric collection reads the latest persisted snapshot instead of generating generic provider calls during every dashboard refresh.
- AI-015: Topic similarity and combined backlink scoring distinguish missing/provider-failed data from a valid zero. Admin health is not presented as a backlink quality score.
- AI-029: AI-generated ticket reply is retained as `aiSuggestions.autoResponse`; the worker no longer inserts an AI message or sets `firstResponseAt`. Admin can place the draft in the composer, after which an operator must review and send it.
- AI-030: Rule-evidence confidence and sentiment method/confidence are stored and labelled as non-calibrated evidence, not model probability.
- AI-031: Aggregate support ticket counts and average resolution time are exposed; absent resolution history is null, not zero.
- Revenue attribution: absent source becomes `unknown`; unused source-weight reads were removed from LTV aggregation. CAC and payback remain null.
- Audience intelligence: aggregate event and payment metrics are exposed with minimum cohort size 20 and explicit limitations. No user-level records are returned.
- AI-022: Public suggestion response now returns allowlisted evidence-presence flags and personality signal type only; ranking, trust, phase, probability, and commercial components remain server-side. Mobile explanation shows at most three reasons.
- AI-023: Added explicit-consent own-profile analysis with source-allowlisted evidence and optional suggestions; mobile consumer added.
- AI-027: Added optional guidance based only on non-sensitive profile fields; mobile consumer added.
- Existing AI-024/025/026/028 mobile consumers and backend implementations were retained; they were not replaced with static output.

### Tests authored or extended (not executed)
- `python-ai/services/ai_aeo_tracker/test_aeo_tracker.py`
- `python-ai/services/ai_support/test_ticket_analyzer.py`
- `src/admin-api/controllers/system-health.qa-05.spec.ts`
- `src/seo/services/seo-score-engine.service.spec.ts`
- `src/seo/services/seo-collector.service.spec.ts`
- `src/suggestion/suggestion-reason.mapper.spec.ts`
- `src/ai-support/processors/ai-support.processor.spec.ts`
- `src/ai-assistant/ai-product-features.service.spec.ts` (AI-023 and AI-027 cases added)
- Mobile `src/utils/suggestionReason.test.ts` (public contract/max-three case added)

### Remaining blockers / no false PASS
- AI-012: no provenance-backed SEO content interaction dataset, training trigger/completion contract, or verified persistent model volume.
- AI-015: no verified backlink graph, trusted-seed provenance, or live source collector.
- Revenue: PaymentStatus does not represent refund/chargeback; no net revenue reconciliation is possible from current entity contract.
- Audience: only binary `isCompleted` exists; per-step profile funnel events are absent. Event counts are per-step distinct-user counts, not sequential conversion rates.
- AI Ops: full authorized configuration management, secret isolation, audit, and rollback remain open.
- Package 15 remains OPEN; all tests above are authored only and have not been run. No deployment, migration, PR, merge, or live provider/Redis/database/Admin/mobile QA was performed.


### Additional SEO/revenue cleanup — 2026-12-29
- Removed mock fallbacks from `ExternalSEOToolsService` for Search Console, GA4, PageSpeed, SERP, and DataForSEO; cache keys were versioned so older cached mock payloads are not reused.
- `TechnicalSEOService` now returns null when there is no measured provider data and only exposes a measured Lighthouse SEO-category score as its SEO score.
- `UserSEOSignalsService` no longer returns hardcoded geographic/engagement/content metrics; it remains unavailable until a verified event source is connected.
- `CampaignSEOService` no longer injects default keyword difficulty, content length, conversion days, hardcoded domain, or unverified AI predictions. Financial totals/ROI are withheld because the SEO activity schema has no currency field.
- `CompetitorSEOService` no longer creates mock competitors or reuses snapshots without source provenance; Admin shows the source gap.
- Legacy SEO dashboard fixed growth/peak-season/server-load and hardcoded recommendation/learning claims were removed.
- Revenue source fallback in both attribution services is `unknown`; LTV/paid purchase totals stay per currency and raw stored units; revenue forecast without history returns null growth and declares its non-calibrated heuristic range.

### Additional tests authored (not executed)
- `src/seo/services/external-seo-tools.service.spec.ts`
- `src/seo/services/user-seo-signals.service.spec.ts`
- `src/seo/services/campaign-seo.service.spec.ts`
- `src/seo/services/competitor-seo.service.spec.ts`
- `src/revenue/revenue-intelligence.service.spec.ts`

These additions remain implementation evidence only; no local TypeScript/Jest/Python run or CI check is recorded.


### Final source-boundary corrections — 2026-12-29
- AEO history transport failures now remain unavailable rather than being presented as an empty successful history; the collector records a separate `aeo_history_unavailable` reason.
- SERP feature detection no longer creates a Featured Snippet recommendation when the provider is unavailable; unreturned SERP feature fields remain null. Default `default keyword` and hardcoded domain fallbacks were removed.
- Backlink embedding failures and PageRank non-convergence now raise provider errors rather than returning similarity `0` or uniform synthetic TrustFlow scores. Backlink health checks the embedding dependency and old zero-score cache entries are bypassed.
- Organic funnel counts now use only the explicit `organic` acquisition source; ambiguous `google` referrers are not classified as organic. Paid buyers are counted from successful payments, and revenue remains separated by currency and stored units.
- Revenue forecast now requires at least 14 daily observations and a positive baseline; insufficient history returns an empty forecast and null growth instead of zero growth.
- The unused private CAC calculation and unused source-weight lookup in LTV reporting were removed; CAC/payback remain unavailable until currency-aware cost evidence exists.

Additional tests authored (not executed): `src/seo/services/serp-feature-hunter.service.spec.ts` and `python-ai/services/ai_backlink_quality/test_backlink_quality.py`.


## Package 9 — Search Console and provider-state checkpoint (2026-12-29)

- Live authenticated request to `GET /admin-api/seo/keywords-ranking` returned HTTP 200 with an empty array while Backend logs recorded Google Search Console HTTP 403. This was a false-success contract: provider failure was indistinguishable from a successful empty result.
- The product owner confirmed the website had been removed from the previous server and DNS transferred. This environmental context is recorded; it does not prove that historical Search Console data was deleted or that DNS movement alone caused the 403.
- Backend correction on `fix/package9-seo-backend-contract-20261229`: a null/invalid Search Console provider response now raises ServiceUnavailableException (HTTP 503); only a successful response with zero rows returns an empty list.
- Admin correction on `fix/package9-seo-admin-consolidation-20261229`: keyword-ranking query failures render as Provider unavailable, while a successful empty response renders as No data; affected KPI values are not represented as measured zeros.
- Additional SEO Studio provider failures no longer become empty successful arrays; request validation and focused tests were added.
- **Verification boundary:** the Admin BFF suite passed 5/5 locally. On code-equivalent Backend commit `2576b5b` (subsequent commits only changed QA documentation), GitHub Actions passed 3 NestJS suites / 18 tests, 9 AEO Python tests, and the Backend TypeScript check. Admin runtime-image validation for the latest currency-safe UI commit passed server build, web build/typecheck, runtime server/login route, image-content checks, and CRITICAL/HIGH image scan. The separate isolated Admin production-stack smoke failed because the Admin backend container did not become healthy; full-stack runtime acceptance remains open.
- **Disposition:** Package 9 remains IN PROGRESS. No AI-011/012/013/015 PASS is implied by these code changes or this checkpoint.

Execution plan: `docs/qa/PACKAGE_9_EXECUTION_PLAN_2026-12-29.md`.


### Backend runtime-image security scan follow-up (2026-12-29)

- Backend runtime image compilation succeeded, but Trivy failed with 12 HIGH findings (six CVEs duplicated across `imagemagick-6-common` and `libmagickcore-6.q16-6`); no CRITICAL findings were reported.
- Installed Debian package version was `deb12u16`; Trivy identified `deb12u17` as the fixed version.
- Root cause in the CI build path: the runner-stage `apt-get update/upgrade` layer was reused from BuildKit cache, so the latest Debian security package update was not fetched.
- The Dockerfile now uses a per-run `DEBIAN_SECURITY_REFRESH` build argument to invalidate that runner-stage apt layer. The workflow supplies `github.run_id`.
- After adding the per-run cache invalidation, the Backend runtime image rebuilt successfully and the Trivy CRITICAL/HIGH scan passed. The scanned pull-request image candidate artifact was uploaded; registry publish steps were skipped and no deployment occurred.
