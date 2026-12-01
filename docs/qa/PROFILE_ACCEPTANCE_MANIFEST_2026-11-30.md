# Yarsalam — Profile Acceptance Manifest & Test Ledger

Created: 2026-11-30
Last reconciled: 2026-12-01
Module: Profile / Users / User Images / Profile Visitors
Environment: Local laptop, isolated test environment only
Current phase: Source audit completed; runtime acceptance not started
Rule: Never rerun PASS tests unless relevant code, configuration, database, or environment changes.

## 1. Current acceptance status

**Overall status: NOT ACCEPTED — runtime testing has not started.**

Source inspection is not runtime evidence. No Profile test is marked PASS until its exact assertions have been executed and recorded.

| Package | Description | Current result | Acceptance scope |
|---|---|---|---|
| PROFILE-CONTRACT | DTOs, validation, input/output contracts | FAIL | DTO + HTTP validation |
| PROFILE-CRUD | Profile create, read, update | NOT RUN | Service + HTTP + DB |
| PROFILE-PRIVACY | Sensitive field exposure | OPEN — source findings | HTTP response inspection |
| PROFILE-AUTHZ | JWT, ownership, cross-user access | NOT RUN | HTTP authorization |
| PROFILE-ACCOUNT | Suspend, resign, status transitions | NOT RUN | Service + HTTP + DB |
| PROFILE-IMAGES | Upload, delete, main image, moderation | NOT RUN | File + HTTP + DB |
| PROFILE-DISCOVERY | Explore, filter, count, similarity | NOT RUN | Query + HTTP + DB |
| PROFILE-VISITORS | Visitor creation, listing, read state | NOT RUN | HTTP + DB |
| PROFILE-INTEGRATION | Complete Profile user journeys | NOT RUN | API + DB + mobile |

## 2. Source audit findings — not runtime test results

The following items were identified by source inspection. They must be verified with controlled tests before being classified as confirmed runtime vulnerabilities or accepted behavior.

| Finding | Initial status | Evidence from source inspection | Required verification |
|---|---|---|---|
| PROFILE-F-001 | HIGH PRIORITY — VERIFY | GET /users/profile/:id calls findFullProfile; the query returns User with userImages and devices. User.password is a normal selected column, not marked select:false. | Inspect exact HTTP JSON for password, device identifiers, IP/location, tokens and internal fields using synthetic accounts. |
| PROFILE-F-002 | HIGH PRIORITY — VERIFY | UserDevice contains deviceId, ipAddress, country, city, timezone, browser, OS and device metadata. | Verify whether these fields are serialized by profile response and other endpoints. |
| PROFILE-F-003 | HIGH PRIORITY — VERIFY | Profile visitor service loads visitor.userImages and maps raw image entities into its response. | Verify returned image fields, moderation state and whether rejected/pending images are exposed. |
| PROFILE-F-004 | HIGH PRIORITY — VERIFY | Visitor listing catches relation lookup errors and continues with an empty relation map. | Simulate relation lookup failure and verify blocked visitors are not returned. |
| PROFILE-F-005 | REVIEW | UserFilterService uses createUserWithMainImageQuery; findAllUsersExceptMe joins all userImages. | Inspect helper query and actual JSON projections for all discovery/filter endpoints. |
| PROFILE-F-006 | REVIEW | UserDiscoveryService exploreUsers and findSeedProfiles use entity queries; findCandidates returns User entities. | Identify every caller and verify sensitive fields are not serialized. |
| PROFILE-F-007 | REVIEW | UserSimilarityService selects a subset of User fields but joins userImages and adds relation data. | Verify image moderation, relation serialization and exact response fields. |
| PROFILE-F-008 | REVIEW | UserImageController is JWT guarded, but image records expose URL/path/filename and moderation-related fields. | Verify ownership rules and whether pending/rejected images are returned to other users. |
| PROFILE-F-009 | REVIEW | ServeStaticModule serves /app/public at /. | Verify intended public image access and ensure private or unapproved files cannot be fetched through static URLs. |
| PROFILE-F-010 | REVIEW | UserCrudService.update calculates changedFields before removing platform and recaptchaToken from the DTO object. | Verify audit-log accuracy and ensure ignored fields cannot be persisted. |
| PROFILE-F-011 | REVIEW | UserAccountService logs account events before saving status changes. | Simulate persistence failure and inspect event/database consistency. |
| PROFILE-F-012 | REVIEW | Profile visitor relation filtering depends on RelationStatusService batch lookup. | Verify block, report, match and mutual relation behavior for visitor listing. |
| PROFILE-F-013 | REVIEW | Some endpoints coerce pagination and numeric query parameters without evident bounds at controller level. | Verify validation, negative values, excessive limits and malformed numbers. |
| PROFILE-F-014 | REVIEW | POST /users is not JWT guarded; internal Auth services also create users. | Verify whether this legacy endpoint is intentionally public and whether it bypasses registration/verification controls. |
| PROFILE-F-015 | REVIEW | UserImage upload and AI image upload use different file handling paths and validation rules. | Verify actual storage, MIME/content validation, file limits, ownership and cleanup behavior. |
| PROFILE-F-016 | REVIEW | Profile update DTO and CompleteUserDto have incomplete or unclear usage/validation coverage. | Trace all route DTOs and global ValidationPipe behavior; test accepted and rejected fields. |
| PROFILE-F-017 | OPEN — SOURCE | Image retrieval paths do not filter records by approved status. | Verify pending/unapproved image visibility through authenticated APIs and profile responses. |
| PROFILE-F-018 | OPEN — SOURCE | Image retrieval paths do not enforce moderationStatus filtering. | Verify pending, flagged and rejected image visibility across API and static delivery. |
| PROFILE-F-019 | OPEN — SOURCE | AI image lookup returns full entities, including internal path, filename and scoring fields. | Inspect exact HTTP response and determine intended public projection. |
| PROFILE-F-020 | OPEN — SOURCE | ServeStaticModule exposes the public directory at the application root. | Verify actual unauthenticated access and intended public/private storage policy. |
| PROFILE-F-021 | REVIEW | Image upload spans filesystem, AI upload, event and database operations without an evident transaction or complete rollback. | Inject controlled failures and inspect DB rows, files and event consistency. |
| PROFILE-F-022 | REVIEW | AI image processing catches and logs errors; no durable processing state or retry behavior was identified in inspected code. | Verify failure observability, retry behavior and resulting image state. |
| PROFILE-F-023 | REVIEW | Mobile profiles of other users consume userImages included in the profile response. | Verify that backend response projection and moderation rules protect the mobile display. |
| PROFILE-F-024 | REVIEW | Mobile recordVisit error handling only logs to the console. | Verify user-visible behavior and retry/observability expectations after visit-recording failure. |
| PROFILE-F-025 | OPEN — SOURCE — HYPOTHESIS | Relation batch lookup may read raw query properties using aliases that differ from TypeORM raw result keys. | Inspect actual raw query output or use an isolated mocked test before classifying as a defect. |

Source audit findings are not proof of exploitable behavior. Record runtime evidence before changing severity or status.

## 3. Package definitions and execution order

### Package 1 — PROFILE-CONTRACT

Goal: Establish exact request and response contracts before testing business behavior.

Coverage:
- CreateUserDto, UpdateUserDto, CompleteUserDto and FilterUsersDto.
- Global ValidationPipe: whitelist, transform and forbidNonWhitelisted.
- Required, optional, nullable, numeric, array and enum fields.
- Empty, malformed, oversized and unexpected properties.
- Pagination and query parameter parsing.
- Response shape and stable field types.

Suggested test IDs:
- PROFILE-CONTRACT-001: Create DTO valid/invalid fields.
- PROFILE-CONTRACT-002: Update DTO allowed fields.
- PROFILE-CONTRACT-003: Unknown/non-whitelisted property rejection.
- PROFILE-CONTRACT-004: Numeric and pagination boundaries.
- PROFILE-CONTRACT-005: Filter DTO arrays and range boundaries.
- PROFILE-CONTRACT-006: Response contract and nullability.

Exit criteria:
- Every Profile route has a documented DTO and validation behavior.
- Invalid inputs return expected 4xx responses.
- Unexpected properties cannot silently alter persisted fields.
- No unbounded pagination input is accepted.

### Package 2 — PROFILE-CRUD

Goal: Verify user profile persistence and read/update behavior.

Coverage:
- User creation through intended entry points.
- Read own profile.
- Read another user's public profile.
- Update allowed profile fields.
- Attempt to update immutable or server-controlled fields.
- Persistence after reload.
- Missing user and invalid ID handling.
- Concurrent or repeated updates where relevant.

Suggested test IDs:
- PROFILE-CRUD-001: Create synthetic profile.
- PROFILE-CRUD-002: Read own profile.
- PROFILE-CRUD-003: Read public profile of another synthetic user.
- PROFILE-CRUD-004: Update permitted fields.
- PROFILE-CRUD-005: Attempt protected-field modification.
- PROFILE-CRUD-006: Unknown user response.
- PROFILE-CRUD-007: Persistence after independent DB read.

Exit criteria:
- Persisted values match permitted request fields.
- Protected fields cannot be modified by clients.
- Read responses follow documented public/private projections.
- No production or real-user records are modified.

### Package 3 — PROFILE-PRIVACY

Goal: Prove sensitive data is not exposed by Profile-related APIs.

Sensitive fields to inspect:
- User.password.
- Device ID and device metadata.
- IP address, country, city and timezone.
- Internal account status, restriction and moderation metadata.
- Internal trust/verification fields where not intended for public display.
- Raw image filesystem path and filename.
- Internal relations, wallet, payment and message-related properties.
- Visitor and relation metadata.

Suggested test IDs:
- PROFILE-PRIVACY-001: GET /users/profile/:id response audit.
- PROFILE-PRIVACY-002: GET /users/all response audit.
- PROFILE-PRIVACY-003: Explore/filter response audit.
- PROFILE-PRIVACY-004: Similar-user response audit.
- PROFILE-PRIVACY-005: Profile visitor response audit.
- PROFILE-PRIVACY-006: User image response audit.
- PROFILE-PRIVACY-007: AI image response audit.
- PROFILE-PRIVACY-008: Static file access and moderation boundary.

Exit criteria:
- Password and authentication secrets are absent from all Profile responses.
- Private device and network metadata are not disclosed to other users.
- Public image projections do not disclose internal storage paths or moderation internals.
- Any intentionally public fields are explicitly documented.

### Package 4 — PROFILE-AUTHZ

Goal: Verify authentication and object-level authorization.

Coverage:
- Missing, malformed, expired and revoked JWT.
- Own profile versus another user's profile.
- Update/delete operations against another user's ID.
- Image ownership.
- Visitor listing and mark-read ownership.
- Legacy suspend/resign routes.
- Public versus authenticated routes.
- Role/guard behavior where applicable.

Suggested test IDs:
- PROFILE-AUTHZ-001: Unauthenticated profile read.
- PROFILE-AUTHZ-002: Authenticated own profile access.
- PROFILE-AUTHZ-003: Cross-user profile update rejection.
- PROFILE-AUTHZ-004: Cross-user image deletion rejection.
- PROFILE-AUTHZ-005: Cross-user main-image change rejection.
- PROFILE-AUTHZ-006: Cross-user visitor listing rejection.
- PROFILE-AUTHZ-007: Cross-user mark-read rejection.
- PROFILE-AUTHZ-008: Legacy account action ownership.
- PROFILE-AUTHZ-009: Public POST /users registration boundary.

Exit criteria:
- Every protected route rejects unauthenticated access.
- User-controlled operations derive actor identity from JWT, not request body.
- Cross-user mutation is rejected.
- Public routes cannot bypass required registration or verification policy.

### Package 5 — PROFILE-ACCOUNT

Goal: Verify account lifecycle and state consistency.

Coverage:
- Suspend own account.
- Resign/deactivation request.
- Repeated requests and idempotency.
- Event creation and DB persistence.
- Login/access behavior after status transition.
- Discovery exclusion for inactive/suspended/resigned accounts.
- Restore/reactivation behavior if supported.

Suggested test IDs:
- PROFILE-ACCOUNT-001: Suspend account.
- PROFILE-ACCOUNT-002: Resign account.
- PROFILE-ACCOUNT-003: Repeated lifecycle request.
- PROFILE-ACCOUNT-004: Event and DB consistency.
- PROFILE-ACCOUNT-005: Login after status transition.
- PROFILE-ACCOUNT-006: Discovery behavior after status transition.

Exit criteria:
- Account state and events are consistent.
- Inactive accounts cannot access features contrary to policy.
- Repeated operations have deterministic behavior.
- No event claims success when the corresponding state change failed.

### Package 6 — PROFILE-IMAGES

Goal: Verify the complete image lifecycle.

Coverage:
- Valid image upload.
- Missing, oversized and unsupported files.
- MIME spoofing/content validation.
- Per-user image ownership.
- Set main image.
- Delete non-main image.
- Delete main image with/without replacement.
- Pending, approved, flagged and rejected moderation states.
- Public URL/static serving.
- Cleanup after failed processing.

Suggested test IDs:
- PROFILE-IMAGES-001: Valid JPEG/PNG/WebP upload.
- PROFILE-IMAGES-002: Missing file rejection.
- PROFILE-IMAGES-003: Oversized file rejection.
- PROFILE-IMAGES-004: Unsupported MIME/content rejection.
- PROFILE-IMAGES-005: Cross-user image access.
- PROFILE-IMAGES-006: Set main image.
- PROFILE-IMAGES-007: Delete non-main image.
- PROFILE-IMAGES-008: Delete main image with replacement.
- PROFILE-IMAGES-009: Pending/rejected image visibility.
- PROFILE-IMAGES-010: Static URL access policy.
- PROFILE-IMAGES-011: DB/file consistency after failure.

Exit criteria:
- Only the owner can mutate their images.
- Invalid content is rejected safely.
- Main-image invariants are preserved.
- Moderation state is enforced consistently by API and static delivery.
- No orphaned or unintended public files remain.

### Package 7 — PROFILE-DISCOVERY

Goal: Verify candidate selection, filters and similarity behavior.

Coverage:
- Explore users.
- Filter and count consistency.
- Gender targeting.
- Active/completed status.
- Age boundaries.
- Height/weight boundaries.
- Array filters.
- Photo and verification filters.
- Pagination and sorting.
- Exclusion of self, blocked and otherwise ineligible users.
- Similarity ordering and fallback behavior.

Suggested test IDs:
- PROFILE-DISCOVERY-001: Explore eligible synthetic users.
- PROFILE-DISCOVERY-002: Exclude inactive/incomplete users.
- PROFILE-DISCOVERY-003: Gender targeting.
- PROFILE-DISCOVERY-004: Filter array conditions.
- PROFILE-DISCOVERY-005: Age boundary conditions.
- PROFILE-DISCOVERY-006: Height/weight ranges.
- PROFILE-DISCOVERY-007: hasPhoto and verifiedOnly.
- PROFILE-DISCOVERY-008: Filter count equals matching result count.
- PROFILE-DISCOVERY-009: Pagination boundaries.
- PROFILE-DISCOVERY-010: Exclude blocked users.
- PROFILE-DISCOVERY-011: Similarity result projection and ordering.
- PROFILE-DISCOVERY-012: Relation service failure behavior.

Exit criteria:
- Results obey eligibility and filter rules.
- Count and paginated results are consistent for the same query.
- Blocked users are not returned.
- Results expose only approved public profile fields.
- Limits and query cost are bounded.

### Package 8 — PROFILE-VISITORS

Goal: Verify visitor recording, listing and privacy.

Coverage:
- Create visitor from authenticated identity.
- Reject self-visits if required by product policy.
- Duplicate visit behavior and one-hour window.
- Reverse/mutual visitor updates.
- Visitor list ownership.
- Block/report filtering.
- Mark-read ownership and state.
- Failure behavior when RelationStatus is unavailable.
- Cleanup and retention behavior.

Suggested test IDs:
- PROFILE-VISITORS-001: Authenticated visit creation.
- PROFILE-VISITORS-002: Visitor ID derived from JWT.
- PROFILE-VISITORS-003: Duplicate visit window.
- PROFILE-VISITORS-004: Mutual visit behavior.
- PROFILE-VISITORS-005: Own visitor list.
- PROFILE-VISITORS-006: Cross-user visitor list isolation.
- PROFILE-VISITORS-007: Mark visitor as read.
- PROFILE-VISITORS-008: Blocked visitor filtering.
- PROFILE-VISITORS-009: Relation lookup failure privacy behavior.
- PROFILE-VISITORS-010: Retention/cleanup boundary.

Exit criteria:
- Visitor identity cannot be forged through request payload.
- Users can only view and update their own visitor data.
- Blocked-user privacy is preserved even when relation lookup fails.
- Duplicate and mutual-visit semantics match documented policy.

### Package 9 — PROFILE-INTEGRATION

Goal: Verify the user-visible Profile journey across API, DB and mobile client.

Coverage:
- Registration/profile completion to profile read.
- Profile update and reload.
- Image upload, main-image selection and display.
- Explore/filter to profile detail.
- Visitor creation and visitor list.
- Account state transitions.
- Mobile request/response compatibility.
- Error handling and retry behavior.

Suggested test IDs:
- PROFILE-INTEGRATION-001: Create synthetic user and complete profile.
- PROFILE-INTEGRATION-002: Update profile and verify persisted response.
- PROFILE-INTEGRATION-003: Upload and display approved image.
- PROFILE-INTEGRATION-004: Explore, open profile and verify projection.
- PROFILE-INTEGRATION-005: Visit profile and read visitor record.
- PROFILE-INTEGRATION-006: Block relationship and verify privacy behavior.
- PROFILE-INTEGRATION-007: Account lifecycle and mobile behavior.

Exit criteria:
- The complete supported journey works with synthetic accounts.
- API, DB and mobile agree on field names and response types.
- No sensitive fields leak during the journey.
- Errors are deterministic and do not leave inconsistent records/files.

## 4. Test environment and safety requirements

1. Use local laptop execution and isolated Docker services.
2. Use synthetic test accounts only.
3. Confirm the test database identity before every state-changing test.
4. Never point destructive tests at production.
5. Never print or copy .env files, passwords, OTPs, JWTs, signing keys or other secrets.
6. Do not change application code during acceptance without explicit approval.
7. Do not delete, reset, truncate or overwrite existing user data.
8. Back up isolated test data before destructive lifecycle/image tests.
9. Keep any running Docker build or test process in its own terminal; do not interrupt it.
10. Use Android Emulator only for mobile UI/integration flows, not as a substitute for service/API tests.
11. If a test requires real WhatsApp/OTP connectivity, remind the operator to enable VPN immediately before that test.
12. Do not depend on paid hosted CI or GitHub Actions for acceptance evidence.

## 5. Evidence and result rules

Allowed results:
- PASS: Exact assertions passed at the stated test layer.
- FAIL: A reproducible assertion failed.
- PARTIAL: Some assertions passed, but the full intended behavior was not proven.
- BLOCKED: Test could not safely or technically run.
- NOT RUN: No execution evidence exists.
- OPEN — SOURCE: Risk identified by inspection; runtime behavior not yet tested.

Every test entry must record:
- Test ID and package.
- Date/time and environment.
- Synthetic actor/target identifiers only; no phone numbers or secrets.
- Exact command/script or API route and method.
- HTTP status, where applicable.
- Assertions and DB/file checks.
- Result and scope limitations.
- Evidence file path or concise reproducible output.
- Next pending test.

A unit test PASS does not prove HTTP behavior.
A controller test PASS does not prove DB persistence.
An HTTP status alone does not prove response correctness.
A successful upload response does not prove file safety or moderation enforcement.
A mobile UI result does not replace backend authorization evidence.

## 6. Execution workflow

1. Inspect this ledger and existing test evidence before proposing a test.
2. Select the first genuinely unverified test in package order.
3. Confirm the test environment and synthetic fixtures.
4. Execute only the selected test or a clearly bounded batch.
5. Capture exact evidence without secrets or personal data.
6. Immediately update this ledger with result and next pending test.
7. Never rerun PASS tests unless relevant code/environment changed or the previous evidence is insufficient.
8. Preserve historical failures and superseded findings; do not silently erase them.
9. Reconcile package status only from its underlying test records.
10. Do not mark a package accepted while any mandatory test remains FAIL, PARTIAL, BLOCKED or NOT RUN.

## 7. Current open findings and next actions

This table is an index of the source-audit findings in Section 2. The finding IDs are unique and must not be reassigned. Source findings are not runtime test results.

| ID | Finding | Status | Next action |
|---|---|---|---|
| PROFILE-F-001 | Full profile response may include password and internal relations | OPEN — SOURCE | Verify exact profile HTTP JSON with synthetic users |
| PROFILE-F-002 | Device relation may expose device/network metadata | OPEN — SOURCE | Inspect profile HTTP response fields |
| PROFILE-F-003 | Visitor response may expose raw image moderation fields | OPEN — SOURCE | Verify visitor response projection |
| PROFILE-F-004 | Relation lookup failure may reveal blocked visitors | OPEN — SOURCE | Controlled relation-service failure test |
| PROFILE-F-005 | Discovery/filter entity projection may expose internal fields | REVIEW | Inspect helper query and endpoint JSON |
| PROFILE-F-006 | Discovery entity queries may expose unintended User fields | REVIEW | Trace callers and verify endpoint projections |
| PROFILE-F-007 | Similarity response may expose image/relation fields | REVIEW | Verify exact response fields and moderation |
| PROFILE-F-008 | User image API may expose internal image fields or permit unintended cross-user reads | REVIEW | Verify ownership policy and response projection |
| PROFILE-F-009 | Static file serving may bypass API authorization | REVIEW | Verify unauthenticated access and image policy |
| PROFILE-F-010 | changedFields is calculated before ignored DTO fields are removed | REVIEW | Verify persisted fields and audit-log accuracy |
| PROFILE-F-011 | Account events are recorded before status persistence | REVIEW | Controlled persistence-failure test |
| PROFILE-F-012 | Visitor privacy depends on relation batch lookup behavior | REVIEW | Verify block/report/match filtering |
| PROFILE-F-013 | Numeric query parameters may lack bounds | REVIEW | Contract and boundary tests |
| PROFILE-F-014 | Legacy POST /users is not JWT guarded | REVIEW | Trace callers and verify intended registration policy |
| PROFILE-F-015 | User image and AI image upload use different validation/storage paths | REVIEW | Verify validation, ownership and cleanup |
| PROFILE-F-016 | Profile DTO validation coverage is incomplete or unclear | REVIEW | Trace route DTOs and test whitelist behavior |
| PROFILE-F-017 | Unapproved images are not filtered in inspected retrieval paths | OPEN — SOURCE | Verify API and profile visibility |
| PROFILE-F-018 | moderationStatus is not enforced in inspected retrieval paths | OPEN — SOURCE | Verify pending/flagged/rejected image visibility |
| PROFILE-F-019 | AI image lookup returns full entities with internal fields | OPEN — SOURCE | Inspect exact HTTP response |
| PROFILE-F-020 | Static serving exposes the configured public directory | OPEN — SOURCE | Verify actual unauthenticated file access |
| PROFILE-F-021 | Image upload operations span multiple non-transactional systems | REVIEW | Controlled failure and consistency checks |
| PROFILE-F-022 | AI processing errors are logged without identified durable retry/state handling | REVIEW | Verify failure and retry behavior |
| PROFILE-F-023 | Other-user mobile profile consumes images from the profile response | REVIEW | Verify backend projection and moderation boundary |
| PROFILE-F-024 | Mobile visit-recording errors are only logged | REVIEW | Verify failure behavior and observability |
| PROFILE-F-025 | Raw TypeORM relation query aliases may be mismatched | OPEN — SOURCE — HYPOTHESIS | Confirm actual raw result keys before classifying |

Next actions, in order:

1. Finish any remaining read-only call-site and query tracing.
2. Review this reconciled source-audit index.
3. Establish and positively identify a disposable, isolated test database without exposing credentials.
4. Design and execute the first genuinely unverified PROFILE-CONTRACT test.
5. Record each result and evidence before proceeding to the next test.

No Profile runtime acceptance test has been executed. Do not start state-changing tests until database isolation is proven.

## 8. Chronological execution evidence

Profile runtime acceptance execution has started. See chronological evidence below.

Append new evidence below. Do not replace or delete earlier evidence.

---


### PROFILE-CONTRACT-001 — FAIL

- Timestamp: 2026-12-01T05:38:42+03:30
- Environment: local laptop; Jest; Node test environment
- Layer: DTO / NestJS ValidationPipe unit-level acceptance
- Database/Redis: NOT USED
- Command: `npx jest --runInBand --runTestsByPath src/users/dto/profile-contract-001.acceptance.spec.ts`
- Assertions:
  - Valid CreateUserDto payload accepted: FAIL — BadRequestException
  - Unknown property rejected: PASS — BadRequestException
- Result: **FAIL**
- Evidence: `docs/qa/evidence/profile/PROFILE-CONTRACT-001_14050910T053837+0330.log`
- Test source: `src/users/dto/profile-contract-001.acceptance.spec.ts`
- Next pending test: inspect this result; do not repeat this test without relevant changes.

Checklist: [ ] `PROFILE-CONTRACT-001` — **FAIL**

