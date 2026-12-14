#!/usr/bin/env bash

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT" || exit 1

echo "===== PROFILE PRIVACY BATCH: 002-008 ====="

IDS=(
  PROFILE-PRIVACY-002
  PROFILE-PRIVACY-003
  PROFILE-PRIVACY-004
  PROFILE-PRIVACY-005
  PROFILE-PRIVACY-006
  PROFILE-PRIVACY-007
  PROFILE-PRIVACY-008
)

declare -A FOUND
for ID in "${IDS[@]}"; do
  FOUND["$ID"]=0
done

mapfile -t SPECS < <(
  grep -rlE 'PROFILE-PRIVACY-00[2-8]' src \
    --include='*.spec.ts' \
    --include='*.acceptance.spec.ts' \
    | sort -u
)

echo
echo "===== TEST ID INVENTORY ====="

for FILE in "${SPECS[@]}"; do
  for ID in "${IDS[@]}"; do
    if grep -q "$ID" "$FILE"; then
      FOUND["$ID"]=1
      echo "FOUND: $ID -> $FILE"
    fi
  done
done

echo
echo "===== MISSING TEST IDS ====="

MISSING=0
for ID in "${IDS[@]}"; do
  if [[ "${FOUND[$ID]}" -eq 0 ]]; then
    echo "MISSING: $ID"
    MISSING=1
  fi
done

if [[ "$MISSING" -eq 1 ]]; then
  echo
  echo "STOPPED: Not all seven privacy tests exist."
  echo "No Jest tests were executed."
  exit 2
fi

echo
echo "===== EXECUTING ALL PRIVACY TESTS IN ONE JEST RUN ====="

npx jest \
  --runInBand \
  --no-cache \
  --coverage=false \
  --verbose \
  --runTestsByPath "${SPECS[@]}"

TEST_EXIT=$?

echo
echo "===== PRIVACY BATCH RESULT ====="
echo "EXIT CODE: $TEST_EXIT"

exit "$TEST_EXIT"
