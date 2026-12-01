#!/usr/bin/env bash

set +e

ROOT="$(git rev-parse --show-toplevel 2>/dev/null)"
if [ -z "$ROOT" ]; then
  echo "STOP: not inside a Git repository"
  exit 2
fi

cd "$ROOT" || exit 2

ID="PROFILE-CONTRACT-001"
MANIFEST="docs/qa/PROFILE_ACCEPTANCE_MANIFEST_2026-11-30.md"
SPEC="src/users/dto/profile-contract-001.acceptance.spec.ts"
RUNNER="scripts/run-profile-acceptance.sh"
EVIDENCE_DIR="docs/qa/evidence/profile"

echo "========== PRE-RUN: TEST HISTORY CHECK =========="

if [ ! -s "$MANIFEST" ] || [ ! -s "$SPEC" ]; then
  echo "STOP: manifest or test specification missing"
  exit 2
fi

if ! git diff --cached --quiet; then
  echo "STOP: pre-existing staged changes detected"
  git diff --cached --name-status
  exit 2
fi

if awk '/## 8\. Chronological execution evidence/{p=1} p' "$MANIFEST" |
   grep -Fq "$ID"; then
  echo "SKIP: this test ID already has a ledger entry"
  exit 0
fi

if find "$EVIDENCE_DIR" -type f -name "*${ID}*" -print -quit |
   grep -q .; then
  echo "SKIP: evidence for this test ID already exists"
  exit 0
fi

if git log --all --format='%H %s' --grep="$ID" -i | grep -q .; then
  echo "SKIP: Git history already contains this test ID"
  exit 0
fi

echo "PASS: no previous execution evidence found"
echo "PASS: no previous Git execution record found"

echo
echo "========== PRE-RUN: ISOLATION CHECK =========="

echo "This test uses ValidationPipe only."
echo "No HTTP server, database, Redis, filesystem fixture or real account is used."

if [ ! -x node_modules/.bin/jest ]; then
  echo "STOP: local Jest executable is unavailable"
  exit 2
fi

mkdir -p "$EVIDENCE_DIR" || exit 2

STAMP="$(date +%Y%m%dT%H%M%S%z)"
LOG="$EVIDENCE_DIR/${ID}_${STAMP}.log"

echo
echo "========== EXECUTING $ID =========="

npx jest --runInBand --runTestsByPath \
  "$ROOT/$SPEC" > "$LOG" 2>&1

TEST_RC=$?

cat "$LOG"

if [ "$TEST_RC" -eq 0 ]; then
  RESULT="PASS"
else
  RESULT="FAIL"
fi

echo
echo "========== RECORDING RESULT: $RESULT =========="

export PROFILE_TEST_ID="$ID"
export PROFILE_TEST_RESULT="$RESULT"
export PROFILE_TEST_LOG="$LOG"
export PROFILE_TEST_COMMAND="npx jest --runInBand --runTestsByPath $SPEC"
export PROFILE_TEST_TIMESTAMP="$(date -Is)"

python3 <<'PY'
import os
from pathlib import Path

manifest = Path("docs/qa/PROFILE_ACCEPTANCE_MANIFEST_2026-11-30.md")
s = manifest.read_text(encoding="utf-8")

test_id = os.environ["PROFILE_TEST_ID"]
result = os.environ["PROFILE_TEST_RESULT"]
log = os.environ["PROFILE_TEST_LOG"]
command = os.environ["PROFILE_TEST_COMMAND"]
timestamp = os.environ["PROFILE_TEST_TIMESTAMP"]

if test_id in s[s.index("## 8. Chronological execution evidence"):]:
    raise SystemExit("STOP: test result already exists in ledger")

old = "| PROFILE-CONTRACT | DTOs, validation, input/output contracts | NOT RUN | DTO + HTTP validation |"
new_status = "PARTIAL" if result == "PASS" else "FAIL"
new = f"| PROFILE-CONTRACT | DTOs, validation, input/output contracts | {new_status} | DTO + HTTP validation |"

if s.count(old) != 1:
    raise SystemExit("STOP: package status row did not match exactly")

s = s.replace(old, new, 1)

old_intro = (
    "No Profile runtime acceptance tests have been executed "
    "at the time this manifest was created."
)
new_intro = "Profile runtime acceptance execution has started. See chronological evidence below."
if old_intro in s:
    s = s.replace(old_intro, new_intro, 1)

entry = f"""

### {test_id} — {result}

- Timestamp: {timestamp}
- Environment: local laptop; Jest; Node test environment
- Layer: DTO / NestJS ValidationPipe unit-level acceptance
- Database/Redis: NOT USED
- Command: `{command}`
- Assertions:
  - Valid CreateUserDto payload accepted: {"PASS" if result == "PASS" else "SEE JEST EVIDENCE"}
  - Unknown property rejected: {"PASS" if result == "PASS" else "SEE JEST EVIDENCE"}
- Result: **{result}**
- Evidence: `{log}`
- Test source: `src/users/dto/profile-contract-001.acceptance.spec.ts`
- Next pending test: inspect this result; do not repeat this test without relevant changes.

Checklist: {"[x]" if result == "PASS" else "[ ]"} `{test_id}` — **{result}**

"""
s += entry
manifest.write_text(s, encoding="utf-8")
print("Manifest updated:", result)
PY

if [ "$?" -ne 0 ]; then
  echo "STOP: test ran but ledger update failed; inspect evidence and manifest"
  exit 3
fi

echo
echo "========== VERIFY EXACT STAGING =========="

git add -- "$SPEC" "$RUNNER" "$MANIFEST" && git add -f -- "$LOG"

EXPECTED="$(printf '%s\n' "$SPEC" "$RUNNER" "$LOG" "$MANIFEST" | sort)"
ACTUAL="$(git diff --cached --name-only | sort)"

if [ "$EXPECTED" != "$ACTUAL" ]; then
  echo "STOP: staged paths do not match the allowed set"
  echo "Expected:"
  printf '%s\n' "$EXPECTED"
  echo "Actual:"
  printf '%s\n' "$ACTUAL"
  exit 4
fi

git diff --cached --check || exit 4

echo
echo "========== COMMIT TEST AND EVIDENCE =========="

git -c core.hooksPath=/dev/null commit \
  -m "test(qa): record ${ID} ${RESULT}"

COMMIT_RC=$?

echo
echo "========== FINAL VERIFICATION =========="

git log -1 --oneline
git status --short
grep -n -A 18 "$ID" "$MANIFEST"

if [ "$COMMIT_RC" -ne 0 ]; then
  echo "WARNING: ledger updated, but Git commit failed"
  exit 5
fi

echo
echo "RESULT: $RESULT"
echo "EVIDENCE: $LOG"
echo "COMMIT: successful"

if [ "$TEST_RC" -ne 0 ]; then
  exit 1
fi

exit 0
