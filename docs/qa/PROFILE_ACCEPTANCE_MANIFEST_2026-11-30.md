# Yarsalam — Profile Acceptance Manifest & Test Ledger

Created: 2026-11-30
Last reconciled: 2026-12-01
Source audit expanded: 2026-12-01
Module: Profile / Users / User Images / Profile Visitors
Environment: Local laptop, isolated test environment only
Current phase: Runtime acceptance in progress
Rule: Never rerun PASS tests unless relevant code, configuration, database, or environment changes.

## 1. Current acceptance status

**Overall status: NOT ACCEPTED — runtime acceptance in progress.**

Source inspection is not runtime evidence. Source findings are tracked separately from executed tests. A source-level remediation does not itself close a runtime test.

| Package | Description | Current result | Acceptance scope |
|---|---|---|---|
| PROFILE-CONTRACT | DTOs, validation, input/output contracts | FAIL | DTO + HTTP validation |
| PROFILE-CRUD | Profile create, read, update | NOT RUN | Service + HTTP + DB |
| PROFILE-PRIVACY | Sensitive field exposure | PARTIAL — 1/8 current PASS; earlier FAIL preserved| HTTP response inspection |
| PROFILE-AUTHZ | JWT, ownership, cross-user access | PARTIAL — 1/9 tests | HTTP authorization |
| PROFILE-ACCOUNT | Suspend, resign, status transitions | NOT RUN | Service + HTTP + DB |
| PROFILE-IMAGES | Upload, delete, main image, moderation | NOT RUN | File + HTTP + DB |
| PROFILE-DISCOVERY | Explore, filter, count, similarity | NOT RUN | Query + HTTP + DB |
| PROFILE-VISITORS | Visitor creation, listing, read state | NOT RUN | HTTP + DB |
| PROFILE-INTEGRATION | Complete Profile user journeys | NOT RUN | API + DB + mobile |

## 2. Source audit findings — not runtime test results

The following items were identified by source inspection. They must be verified with controlled tests before being classified as confirmed runtime vulnerabilities or accepted behavior.

| Finding | Initial status | Evidence from source inspection | Required verification |
|---|---|---|---|
| PROFILE-F-001 | RESOLVED — SOURCE REVIEW; RUNTIME SCOPE LIMITED | Current controller returns an explicit public-field allowlist; findFullProfile loads userImages only. The earlier source description is historical. | PROFILE-PRIVACY-001 passed only at isolated controller level; full AppModule/DB/deployed response remains unverified. |
| PROFILE-F-002 | RESOLVED — SOURCE REVIEW FOR PROFILE ROUTE ONLY | Current profile route does not load or return Device relation. Other endpoints remain in scope. | Continue privacy checks on /auth/me, discovery, visitors and image endpoints. |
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
| PROFILE-F-014 | RESOLVED — HTTP VERIFIED | Legacy POST /users handler removed; PROFILE-AUTHZ-009 verified HTTP 404 and no UsersService.create call. | Before deployment, inspect API access logs for external consumers. |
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


## 2A. Source-audit reconciliation — 2026-12-01

This section reconciles earlier source findings with the later inspected local code. Historical test results remain immutable.

| Area | Current source conclusion | Evidence class | Runtime status / next action |
|---|---|---|---|
| GET /users/profile/:id | Controller returns an explicit allowlist and maps images to {url,isMain}; findFullProfile loads userImages only, not devices. | Source review | PROFILE-PRIVACY-001 PASS only at isolated controller level. Full AppModule/DB/deployed response remains unverified. |
| GET /auth/me | Inspected handler removes password but otherwise returns the user object; additional private fields may remain. | Source review | OPEN — verify exact HTTP response. |
| Users all/filter/explore | Some paths return entity-shaped results or relations instead of a uniform public DTO. | Source review | OPEN — verify each endpoint independently. |
| Visitor listing | Response includes full visitor image entities and relation data; relation lookup failure can leave an empty map and fail open during block filtering. | Source review | OPEN — verify projection and fail-closed behavior. |
| User image listing | Response includes url, isMain, filename and id; controller does not visibly enforce approved/moderation status. | Source review | OPEN — confirm intended policy and HTTP behavior. |
| Upload pipeline | Filesystem, AI, event and database operations are not atomic. | Source review | OPEN — failure-injection tests required. |
| Account lifecycle | Suspend/resign logs events before saving status; inspected JWT strategy does not re-check account status on each request. | Source review | OPEN — lifecycle consistency and post-transition access tests required. |
| DTO validation | CreateUserDto has undecorated properties; UpdateUserDto inherits it via PartialType. CompleteUserDto usage and filter DTO boundaries need verification. | Source review | CONTRACT-001 FAIL remains; CONTRACT-002..006 are not yet accepted. |
| Pagination | Some numeric query values lack the same explicit parsing/bounds as routes using ParseIntPipe. | Source review | OPEN — boundary tests required. |
| Relation batch aliases | Raw TypeORM key assumptions may be driver-dependent. | Hypothesis | OPEN — not a confirmed defect until raw results are observed. |

### Historical privacy test interpretation

- The first PROFILE-PRIVACY-001 run failed against the earlier controller projection.
- The subsequent run passed after the allowlist remediation, at isolated HTTP-controller level, with mocked service and overridden guard.
- The PASS does not erase the historical FAIL and does not prove full application, database, deployed API or other Profile endpoints are safe.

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

This table indexes the original source findings PROFILE-F-001 through PROFILE-F-025 from Section 2. Additional findings PROFILE-F-026 through PROFILE-F-055 are documented in Section 9.4. Finding IDs are unique and must not be reassigned. Source findings are not runtime test results.

| ID | Finding | Status | Next action |
|---|---|---|---|
| PROFILE-F-001 | Full profile response may include password and internal relations | RESOLVED — SOURCE REVIEW; RUNTIME SCOPE LIMITED | PROFILE-PRIVACY-001 passed at isolated controller projection level; full AppModule/DB/deployed response remains unverified |
| PROFILE-F-002 | Device relation may expose device/network metadata | RESOLVED — SOURCE REVIEW FOR PROFILE ROUTE ONLY | Current profile route does not load or return Device relation; other endpoints remain in scope |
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
| PROFILE-F-014 | Legacy POST /users was not JWT guarded | RESOLVED — HTTP VERIFIED | PROFILE-AUTHZ-009 proves HTTP 404 and no create call; check external API consumers before deployment |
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

Additional source findings from the 2026-12-01 archive review (source findings, not runtime test results):
- /auth/me may return more than the intended public/private projection after removing only password.
- Discovery/filter/similarity paths need endpoint-by-endpoint response projection checks.
- Visitor responses include full image entities and relation metadata.
- Visitor relation-service failure may fail open for blocked-user filtering.
- User-image listing returns filename and id; moderation filtering is not visible in the controller path.
- Upload filesystem/AI/event/database steps are not atomic.
- Account lifecycle events precede persistence; JWT strategy does not re-check account status on every request in the inspected flow.
- DTO, pagination and raw TypeORM alias concerns remain source-level risks or hypotheses until focused evidence exists.

Next actions, in order:

1. Continue with the first genuinely unverified Profile acceptance test; do not repeat PROFILE-AUTHZ-009.
2. Establish and positively identify a disposable, isolated test database before state-changing DB tests.
3. Verify remaining JWT, ownership and cross-user authorization cases.
4. Before deployment, inspect API access logs for external consumers of the removed POST /users route.
5. Record each result and evidence before proceeding.

Profile runtime acceptance has started. PROFILE-AUTHZ-009 passed at the isolated HTTP-controller layer; this does not constitute full Profile acceptance.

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



### PROFILE-AUTHZ-009 — PASS

- Timestamp: 2026-12-01T05:55:57+03:30
- Environment: local laptop; NestJS testing module; Express HTTP adapter; Jest; Supertest
- Layer: isolated HTTP route acceptance; UsersController
- Database/Redis/external services: NOT USED
- Command: `npx jest --runInBand --no-cache --runTestsByPath src/users/users.controller.routes.acceptance.spec.ts`
- Assertions:
  - `POST /users` returned HTTP 404: PASS
  - `UsersService.create` was not called: PASS
- Result: **PASS**
- Scope limitation: isolated controller application, not full AppModule or deployed API.
- Evidence: `docs/qa/evidence/profile/PROFILE-AUTHZ-009_20261201_055557_+0330.log`
- Test source: `src/users/users.controller.routes.acceptance.spec.ts`
- Next pending test: first genuinely unverified Profile test.

Checklist: [x] `PROFILE-AUTHZ-009` — **PASS**


### PROFILE-PRIVACY-001 — FAIL

- Timestamp: 2026-12-01T06:04:54.363480+03:30
- Environment: local laptop; NestJS testing module; Express HTTP adapter; Jest; Supertest
- Layer: isolated HTTP controller test
- Database/Redis/external services: NOT USED
- HTTP GET /users/profile/123 returned 200: PASS
- Sensitive-field exclusion assertion: FAIL
- Exposed fields: User.password, User.phone, User.metadata; Device.ipAddress, Device.deviceId, Device.timezone; Image.path, Image.filename, Image.moderationStatus, Image.faceCount, Image.smileScore.
- Result: **FAIL — 11 fields present in response**
- Limitation: mocked service data and overridden Guard; not full AppModule, real DB Entity, or deployed API.
- Evidence: `docs/qa/evidence/profile/PROFILE-PRIVACY-001_20261201_060454.log`
- Test source: `src/users/users.controller.routes.acceptance.spec.ts`

Checklist: [ ] `PROFILE-PRIVACY-001` — **FAIL**

### PROFILE-PRIVACY-001 — PASS

- Timestamp: 2026-12-01; exact time not supplied with the terminal output
- Environment: local laptop; Jest; isolated NestJS HTTP controller test
- Layer: HTTP controller response projection; mocked UsersService and overridden JwtAuthGuard
- Database: NOT USED / NOT PROVEN
- Command: `npx jest --runInBand --no-cache --runTestsByPath src/users/users.controller.routes.acceptance.spec.ts --testNamePattern='PROFILE-PRIVACY-001'`
- Assertions:
  - HTTP profile route returned 200: PASS
  - Exact approved top-level public profile field allowlist: PASS
  - Image response limited to `url` and `isMain`: PASS
  - Sensitive User, Device and Image fields excluded: PASS
- Jest output: `Test Suites: 1 passed, 1 total; Tests: 1 skipped, 1 passed, 2 total`
- Result: **PASS — isolated HTTP controller projection only**
- Evidence: terminal output supplied by user; no saved log path provided
- Supersedes: the earlier PROFILE-PRIVACY-001 FAIL remains in the historical record and is not deleted.
- Limitation: does not prove real database behavior, deployed API behavior, or image static-serving policy.


## 9. Comprehensive source audit — 2026-12-01

### 9.1 Scope actually inspected

The uploaded laptop archive was read directly. The source audit covered:

- `src/users/**`: controller, module, entity, CRUD, filter, discovery, similarity, account and query services; all included DTOs and controller/DTO acceptance specs.
- `src/user_images/**`: controller, service, entity, DTOs, module and photo-ranking service.
- `src/profile-visitors/**`: controller, service, entity, DTOs and module.
- `src/relation-status/**`: controller, service, DTO and module.
- `src/report-block/**`: controller, service, entities, DTOs and module.
- `src/auth/**`: auth controller/service, registration/login/profile services, DTOs, JWT strategy/guards, token revocation, included tests and modules.
- `src/helpers/resizeImage.ts`, `src/helpers/user-query.helper.ts`, `src/helpers/RequestHelper.ts`.
- This manifest and the acceptance test source files present in the archive.

**Not present in the uploaded archive:** `main.ts` and its current ValidationPipe configuration, `app.module.ts`/static-serving configuration, AI-image implementation, device entity/service implementation, feature-store implementation, interaction entity/module, user-event implementation, database schema/migrations, mobile application source, and the original evidence `.log` files. Where the manifest or prior terminal evidence describes these, that is retained as prior context; it was not independently re-read from this archive. This audit therefore does not claim to be a byte-for-byte review of the entire repository.

No application code was changed. No tests were run during this source audit. The source findings below are not runtime PASS/FAIL results.

### 9.2 Route and data-flow inventory

| Area | Route / entry point | Guard / identity source | DTO / input | Implementation path | Source-audit note |
|---|---|---|---|---|---|
| Users | `GET /users/all` | JWT; `req.user.sub` | None | `UsersController` → `UsersService.findAllUsersExceptMe` → `UserFilterService.findAllUsersExceptMe` | Returns full User entities and joined image entities; no pagination, active-status filter or response allowlist is visible. |
| Users | `PATCH /users/:id` | JWT; URL ID must equal validated JWT subject | `UpdateUserDto`; `ParseIntPipe` | `UsersService.update` → `UserCrudService.update` | Cross-user update is rejected in controller source; DTO whitelist coverage is incomplete and needs isolated validation evidence. |
| Users | `POST /users/filter` | JWT; current user from `req.user.sub` | `FilterUsersDto`; page/limit query strings | `UserFilterService.filterUsers` | Page/limit are coerced with unary `+`, without visible bounds; response spreads full User and joined main-image entity. Raw request body and DTO are logged. |
| Users | `POST /users/filter/count` | JWT | `FilterUsersDto` | `UserFilterService.countFilteredUsers` | Count query shares most filters but truthy checks differ from list query's `!== undefined` checks for numeric ranges. |
| Users | `GET /users/explore` | JWT | Required `page`, `limit` with `ParseIntPipe` | `UserDiscoveryService.exploreUsers` | Integer parsing exists; min/max bounds do not. Full User and image entities are selected; no block filtering is visible. |
| Users | `GET /users/recent-similar` | JWT; user from `req.user.sub` | `limit`, `daysAgo` query values | `UserSimilarityService.findRecentSimilarUsers` | No explicit ParseIntPipe or bounds; query fetches all recent candidates before slicing; joined image entities and relation DTO are included in returned objects. |
| Users | `GET /users/profile/:id` | JWT; `ParseIntPipe` | ID | `findFullProfile` then explicit controller projection | Current controller allowlists 18 User fields and image `{url,isMain}` only. This matches the isolated `PROFILE-PRIVACY-001` PASS scope; DB/static delivery remain unproven. |
| Users | `PATCH /users/me/suspend`, `/me/resign` | JWT subject | None | `UserAccountService` | Actor ID is derived from JWT; event is logged before DB save. |
| Users | `PATCH /users/:id/suspend`, `/:id/resign` | JWT; URL ID must match JWT subject | `ParseIntPipe` | `UserAccountService` | Cross-user action is rejected in controller source. |
| Auth | `POST /auth/register/completeProfile` | `TemporaryOnlyGuard` (JWT strategy plus `temporary === true`) | `CompleteProfileDto` | `AuthRegistrationService.completeProfile` → `UsersService.update` | This, not `CompleteUserDto`, is the DTO used by the profile-completion route. |
| Auth | `GET /auth/me` | JWT | Current JWT payload | `AuthProfileService.getProfile` | Copies the User entity and deletes only `password`; other private/internal User fields remain in the returned object. |
| Images | `POST /user-image/upload` | Controller-level JWT; user lookup uses JWT `phone` claim | Multipart file, `isMain` via `ParseBoolPipe` | `UserImageService.createUserImage` → resize helper, AI upload, event, DB save | Multer limits one file/5 MiB and checks MIME; Sharp checks actual decoded format/dimensions. Side effects are not atomic. |
| Images | `DELETE /user-image/:filename` | JWT subject; DB lookup scopes filename to owner | filename; unvalidated body `newMainImageId` | `deleteImage` / `deleteMainImageAndSetNew` | Owner-scoped lookup exists; replacement ID has no DTO/pipe validation. |
| Images | `POST /user-image/set-main` | Controller-level JWT; user lookup uses JWT `phone` claim | Raw `imageUrl` body field | `setMainImage` | URL input has no DTO validation; target lookup is owner-scoped. |
| Images | `GET /user-image/:userId` | Controller-level JWT | `ParseIntPipe` ID | `getImagesByUserId` | Any authenticated caller can request another user's images; response includes `url`, `isMain`, `filename`, `id`; no approval/moderation filter. |
| Visitors | `POST /profile-visitors` | JWT subject is visitor ID | `CreateProfileVisitorDto.profileId` | `createVisitor` | `profileId` is transformed to number and checked with `IsInt`; no positive minimum; no block check is visible before recording/emitting. |
| Visitors | `GET /profile-visitors` | JWT subject is profile owner | None | `getProfileVisitors` | Own-list identity is derived from JWT; raw visitor image entities are returned; relation lookup failure is fail-open in source. |
| Visitors | `PATCH /profile-visitors/mark-read/:visitorId` | JWT subject is profile owner | `ParseIntPipe` visitor ID | `markAsRead` | Update scopes both owner and visitor, but affected-row count/result is not checked or returned. |
| Relations | `GET /relation-status/:targetId` | JWT subject | `targetId` has no explicit ParseIntPipe | `getEffectiveRelation` | Raw TypeORM alias assumptions and mutual-like ordering need targeted confirmation. |
| Report/block | `POST /report-block/report`, `/block`, `/unblock`, `GET /blocked` | Controller-level JWT; actor derived from JWT | `CreateReportDto` or `targetId` with ParseIntPipe | `ReportBlockService` | Report actor is overwritten from JWT; block target has no positive-minimum/self-block validation visible. |

### 9.3 DTO and validation findings

1. `CreateUserDto` has class-validator decorators only on `acquisitionSource` and `acquisitionKeyword`. `phone`, `gender`, `isCompleted` and `metadata` have no validation decorators. The archived `PROFILE-CONTRACT-001` test explicitly records that a nominal `{phone, gender}` payload is rejected by its configured whitelist pipe while an unknown property is rejected. Preserve its existing FAIL; do not rerun without a relevant code/configuration change.

2. `UpdateUserDto` extends `PartialType(CreateUserDto)`. Its additional profile fields have `IsOptional` plus type validators, but the inherited `CreateUserDto` properties without validation metadata are not demonstrated as accepted whitelist properties. `acquisitionSource` is decorated in both parent and child; `acquisitionKeyword` is inherited. Exact whitelist behavior for every field remains unproven. This is the next DTO contract target, not a PASS.

3. `src/users/dto/complete-user.dto.ts` defines `CompleteUserDto` with no validation decorators. No usage of this class was found in the uploaded source tree. The actual completion route uses `src/auth/dto/complete-profile.dto.ts` and `CompleteProfileDto`.

4. `CompleteProfileDto` has validators on most scalar fields and nested `BirthDateDto`, but:
   - birth day/month/year are checked as non-empty strings only; numeric/calendar validity remains untested;
   - array fields have array/min/max checks but no `IsString({ each: true })`; the boundary suite confirmed that number, object and null elements are accepted in all four arrays;
   - `nickname` has no enforced minimum 3 / maximum 7 characters;
   - `aboutme` and `partner_about` have no enforced maximum of 10 characters;
   - the whole `birthDate` object is not required by the current validation metadata;
   - password is optional and only checked as a string, with no DTO-level length/strength rule in this class.
   The `AUTH-015` array-maximum suite was executed separately: 4/4 PASS. The new boundary suite is recorded below with 13 PASS / 17 FAIL. These are isolated DTO validation results, not full route or persistence evidence.

5. `FilterUsersDto` validates arrays as arrays of strings and numeric filters as number strings. Its boolean transform maps only `true`/`'true'` to true and every other supplied value to false. Consequently malformed supplied values such as `'yes'` are normalized to false rather than necessarily rejected as malformed input. Range consistency and realistic numeric bounds are not encoded in this DTO.

### 9.4 Confirmed source-level risks requiring runtime verification

| Finding ID | Status | Source evidence / observation | Required next verification |
|---|---|---|---|
| PROFILE-F-026 | OPEN — SOURCE | `CompleteUserDto` has no decorators and no usage was found in the uploaded source tree. | Confirm no external/dynamic use; remove or document only with explicit code-change approval. |
| PROFILE-F-027 | OPEN — SOURCE + DTO TEST FAIL | Isolated DTO boundary suite: 17 FAIL / 30 (12 array-element type cases, missing `birthDate`, nickname min/max, and about-text max limits); 13 PASS. The whole `birthDate` object is accepted when missing. Calendar validity remains untested. | After explicit approval, add DTO decorators and rerun only the affected boundary suite; later verify actual route/ValidationPipe behavior. |
| PROFILE-F-028 | OPEN — SOURCE | `UpdateUserDto`/`CreateUserDto` whitelist metadata is incomplete; only two CreateUserDto fields carry decorators. | Field-by-field ValidationPipe acceptance/rejection matrix; keep `PROFILE-CONTRACT-001` historical FAIL. |
| PROFILE-F-029 | OPEN — SOURCE | `FilterUsersDto` boolean transforms turn any non-true input into false. | Verify malformed boolean inputs and decide whether they should be 400 or false. |
| PROFILE-F-030 | OPEN — SOURCE | `/users/filter` and `/users/recent-similar` coerce query values without explicit bounds; `/users/explore` parses integers but has no min/max bounds. | Boundary tests for missing, malformed, zero, negative and very large values; inspect DB behavior and resource impact. |
| PROFILE-F-031 | HIGH PRIORITY — OPEN — SOURCE | `GET /users/all` returns full User entities with joined userImages, excludes only the current user, and has no pagination/status filter/projection. | Isolated HTTP response audit using synthetic records; test private fields and inactive users. |
| PROFILE-F-032 | HIGH PRIORITY — OPEN — SOURCE | Filter results spread complete User entities and joined main-image entities; no explicit public response DTO is used. | HTTP response audit for password, phone, metadata, account internals and image storage/moderation fields. |
| PROFILE-F-033 | HIGH PRIORITY — OPEN — SOURCE | Explore results return complete User entities with joined userImages; no explicit projection or block exclusion is visible. | HTTP response audit plus blocked/inactive candidate fixtures. |
| PROFILE-F-034 | OPEN — SOURCE | Similar-user query selects a subset of User columns but loads userImages relations and returns their full entities; it retrieves all recent candidates before applying `slice(0, limit)`. | Verify JSON field projection, moderation filtering, relation behavior and query bounds. |
| PROFILE-F-035 | HIGH PRIORITY — OPEN — SOURCE | `GET /auth/me` uses `{...user}` and deletes only `password`; `findById` loads userImages. Other User columns (including phone and metadata) and image entities remain in the object. | Isolated HTTP response audit with synthetic private fields. This is separate from the corrected `/users/profile/:id` route. |
| PROFILE-F-036 | HIGH PRIORITY — OPEN — SOURCE | `GET /user-image/:userId` is JWT-protected but accepts any user's ID and returns `url`, `isMain`, `filename`, and `id` for every image; no approved/moderation filter is applied in the service. | Verify intended cross-user read policy and pending/flagged/rejected image visibility. |
| PROFILE-F-037 | HIGH PRIORITY — OPEN — SOURCE | `getProfileVisitors` loads `visitor.userImages` and returns full UserImage entities. If batch relation lookup throws, it catches the error and continues with an empty map; `!undefined?.isBlocked` evaluates true, so visitors are not filtered by block status in that failure path. | Controlled HTTP/service test with blocked visitor and relation service failure; assert fail-closed behavior and exact image projection. |
| PROFILE-F-038 | OPEN — SOURCE | `VIEW_DUPLICATE_WINDOW` is declared but unused. Existing visitor pair is updated and `visitCount` incremented on every repeat; `getRepeatVisitors` groups rows by visitor and requires `COUNT(*) > 1`, although the entity has a unique `(visitorId, profileId)` index. | Targeted tests for repeat visits, repeat visitor insights and expected one-hour policy. |
| PROFILE-F-039 | HIGH PRIORITY — OPEN — SOURCE | `createVisitor` validates active accounts and self-view, but no block check is visible before row creation, event logging or `user.visited` emission. | Test both-direction block cases and verify no visitor row/event/notification is produced if policy requires block exclusion. |
| PROFILE-F-040 | OPEN — SOURCE | Image creation writes resized files, updates main-image flags, calls AI upload, logs event, then saves the DB row; no transaction/compensating cleanup is visible across these systems. | Inject failures at each boundary and inspect DB rows, files, AI state and events. |
| PROFILE-F-041 | OPEN — SOURCE | Main-image changes are multiple independent updates; entity has no visible unique constraint enforcing one main image per user. Concurrent set-main/upload/ranking operations can race. | Concurrent synthetic tests and DB constraint inspection. |
| PROFILE-F-042 | REVIEW — SOURCE | Upload and set-main identify the user through `req.user.phone`; delete uses `req.user.sub`. | Verify all issued JWT variants contain the expected phone claim and behavior for missing/stale phone claims. |
| PROFILE-F-043 | OPEN — SOURCE | Main-image deletion updates main flags before synchronous file deletion and DB deletion; an unlink exception can interrupt later DB deletion. Non-main deletion logs and ignores unlink errors, then deletes the DB row. | Controlled filesystem failure tests and DB/filesystem reconciliation. |
| PROFILE-F-044 | OPEN — SOURCE | `PhotoRankingService.updatePhotoScore` increments `views` regardless of `eventType`; it can also auto-switch the main photo based on engagement score. | Trace all callers/event types and test whether only view events increment views and whether automatic main switching is intended product policy. |
| PROFILE-F-045 | HIGH PRIORITY — OPEN — SOURCE | Suspend/resign logs an event before saving the status. JWT strategy checks token revocation but does not reload account status. Login rejects `admin_blocked` only; no explicit rejection of `suspended` or `resigned` is visible in the inspected login service. | Controlled account-state tests: event/save failure ordering, login after suspend/resign, and existing JWT access after status transition. |
| PROFILE-F-046 | OPEN — SOURCE — HYPOTHESIS | `RelationStatusService` selects aliased raw columns but reads some values as unprefixed (`senderId`, `userId`, `targetUserId`) while other reads use TypeORM-style prefixed aliases (`i_senderId`, `r_reportedUserId`). | Inspect exact driver `getRawMany()` keys or run an isolated query/mock test before declaring the defect confirmed. |
| PROFILE-F-047 | OPEN — SOURCE | `getEffectiveRelation` checks mutual-like state before iterating through fetched interactions, so the DTO's like flags are still false at that point. No second mutual-like calculation is visible after the loop. | Unit test mutual like/superlike combinations and compare single vs batch relation results. |
| PROFILE-F-048 | OPEN — SOURCE | `GET /relation-status/:targetId` does not use `ParseIntPipe` or a DTO for the target ID. | HTTP tests for non-numeric, zero, negative and very large target IDs. |
| PROFILE-F-049 | REVIEW — SOURCE | `markAsRead` performs a scoped update but does not inspect affected rows or return a result. | HTTP tests for existing visitor, nonexistent visitor and wrong-owner visitor; define response contract. |
| PROFILE-F-050 | REVIEW — SOURCE | `getInsights` is implemented in ProfileVisitorsService but no route invoking it appears in the archived ProfileVisitorsController. Cleanup deletes records older than 30 days and `saveAggregatedStats` is TODO. | Confirm intended product/API behavior, retention policy and whether an insights endpoint is required. |
| PROFILE-F-051 | REVIEW — SOURCE | `UserCrudService.update` calculates `changedFields` before deleting `platform` and `recaptchaToken` from the supplied DTO object; those ignored keys can be included in the event's field list. The method also mutates the caller's DTO object. | Unit test event metadata and DTO mutation; verify ignored fields are never persisted. |
| PROFILE-F-052 | REVIEW — NO DEFECT CONFIRMED | List and count methods use different source expressions (`!== undefined` versus truthiness), but valid `FilterUsersDto` numeric filters are non-empty strings (`IsNumberString`), so `'0'` remains truthy. No concrete valid-input mismatch is established from this source alone. | Keep count/list parity in discovery tests; reopen only if transformation or DTO contract changes. |
| PROFILE-F-053 | REVIEW — SOURCE | `/users/filter` logs the raw request body and DTO to console. | Review production logging configuration and verify sensitive filter/profile values are not retained in logs. |
| PROFILE-F-054 | REVIEW — SOURCE | `UserAccountService` does not visibly enforce idempotent suspend/resign transitions or reject repeated state changes. | Test repeated suspend/resign semantics and event duplication. |
| PROFILE-F-055 | REVIEW — SOURCE | Report/block controller validates actor identity from JWT, but block/unblock target ID only uses `ParseIntPipe`; no positive-minimum or self-block guard is visible. Block limit check/message differ (code checks 10 while message says 5). | Verify intended policy, self-block behavior, invalid IDs and rate-limit threshold. |

### 9.5 Existing source evidence and test ledger reconciliation

- `PROFILE-CONTRACT-001`: preserve **FAIL** as already recorded. The test source in the archive confirms it tests CreateUserDto with `{phone, gender}` and an unknown property under a locally constructed ValidationPipe. No new run occurred during this audit.
- `PROFILE-AUTHZ-009`: preserve **PASS** at isolated UsersController HTTP layer only. The archived route spec contains the POST `/users` 404/no-create assertion. No new run occurred.
- `PROFILE-PRIVACY-001`: preserve the historical **FAIL** and later **PASS** exactly as recorded in Section 8. The current archived UsersController still has the explicit public profile allowlist. The PASS remains isolated controller projection evidence, not a real DB/deployed API result.
- `AUTH-015` (`src/auth/dto/complete-profile.dto.acceptance.spec.ts`): executed 2026-12-01; 4/4 array-maximum tests PASS. Evidence: `docs/qa/evidence/profile/PROFILE-F-027_20261201T082247Z.log`. This is isolated DTO evidence only.
- `PROFILE-F-027` boundary suite (`src/auth/dto/profile-f-027-boundaries.acceptance.spec.ts`): executed 2026-12-01; 30 tests, 13 PASS / 17 FAIL, Jest exit code 1. Evidence: `docs/qa/evidence/profile/PROFILE-F-027-boundaries_14050910T111827Z.log`. Failures confirm missing per-element string checks on four arrays, missing whole `birthDate` requirement, nickname min/max and `aboutme` / `partner_about` max length. PASS cases cover individual date-part required/type checks and accepted length boundaries. No numeric/calendar date rule was asserted. `PROFILE-F-027` remains OPEN; neither suite proves the actual route, database persistence or deployed API.
- Other archived unit/spec files were inspected as source only. Their presence does not establish that they were executed successfully.


- `PROFILE-CONTRACT-002`: corrected isolated DTO field-matrix evidence is recorded as **LIMITED PASS**: 23 allowed-field cases and 4 rejected-field cases. This does not prove the actual PATCH route or database persistence.
- `PROFILE-CONTRACT-003`: **PASS — isolated HTTP boundary**. Executed `PATCH /users/123` with the application's global ValidationPipe settings (`whitelist`, `transform`, `forbidNonWhitelisted`); unknown field `unexpectedProfileField` returned HTTP 400, the response identified the field, and `UsersService.update` was not called. One Jest test passed. This does not prove full AppModule, real JWT authentication, database behavior or deployed API behavior.

### 9.6 Package status after this source audit

The source audit does not change any package's runtime result:

| Package | Runtime status remains | Source-audit consequence |
|---|---|---|
| PROFILE-CONTRACT | FAIL | `PROFILE-CONTRACT-001` remains historical FAIL; `PROFILE-CONTRACT-002` has corrected isolated DTO-matrix PASS evidence; `PROFILE-CONTRACT-003` has isolated HTTP PASS evidence. Package remains FAIL until the outstanding contract defects are resolved and verified. |
| PROFILE-CRUD | NOT RUN | CRUD/read/update paths inspected; persistence and full HTTP behavior still unproven. |
| PROFILE-PRIVACY | PARTIAL — 1/8 current PASS; earlier FAIL preserved | `/users/profile/:id` allowlist is covered by the isolated PASS; `/auth/me`, all/filter/explore/similar, visitors and image endpoints have new open source findings. |
| PROFILE-AUTHZ | PARTIAL — 1/9 | Route source inspected; only the prior 009 PASS remains. |
| PROFILE-ACCOUNT | NOT RUN | Lifecycle ordering and JWT status revalidation require tests. |
| PROFILE-IMAGES | NOT RUN | Source lifecycle inspected; no upload/delete/moderation runtime test was run. |
| PROFILE-DISCOVERY | NOT RUN | Projection, eligibility, block filtering, count parity and bounds require tests. |
| PROFILE-VISITORS | NOT RUN | Visitor privacy, block filtering, duplicate semantics and ownership require tests. |
| PROFILE-INTEGRATION | NOT RUN | No end-to-end or mobile source was included in this archive. |

### 9.7 Recommended next actions (no code changes authorized)

1. Do not rerun `PROFILE-CONTRACT-001`, `PROFILE-AUTHZ-009` or `PROFILE-PRIVACY-001` without a relevant change or evidence gap.
2. Preserve `PROFILE-CONTRACT-001` as FAIL. Keep `PROFILE-CONTRACT-002` as limited isolated DTO-matrix PASS and `PROFILE-CONTRACT-003` as isolated HTTP PASS. `PROFILE-F-027` now has executed isolated DTO evidence: AUTH-015 array maximums 4/4 PASS, and boundary suite 13 PASS / 17 FAIL. Keep F-027 OPEN. After explicit approval for production DTO changes, address array element validation, required `birthDate`, nickname 3–7 and `aboutme` / `partner_about` maximum 10; define date validity rules before adding calendar assertions. Then rerun only affected tests and separately verify route behavior.
3. Prioritize isolated privacy response checks for `/auth/me`, `/users/all`, `/users/filter`, `/users/explore`, `/users/recent-similar`, `/profile-visitors`, and `/user-image/:userId`.
4. Verify relation raw-result aliases before classifying `PROFILE-F-046` as a confirmed defect.
5. Keep all runtime tests on the laptop and isolated synthetic data. No GitHub branch, PR, Issue, or CI work is part of this plan.
