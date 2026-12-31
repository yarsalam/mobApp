#!/usr/bin/env bash
# Package10 consolidated QA runner.
# Required: Node.js 22, npm dependencies installed, Python 3.11.
# Optional live assertions are read-only and require P10_LIVE_QA=1.

set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

LOG="${P10_QA_LOG:-/tmp/package10-qa-$(date +%Y%m%d-%H%M%S).log}"
mkdir -p "$(dirname "$LOG")"
exec > >(tee "$LOG") 2>&1

FAILURES=0
echo "PACKAGE10_QA_START=$(date -Is)"
echo "REPOSITORY=$ROOT"
echo "LOG=$LOG"

run_step() {
  local name="$1"
  shift
  echo
  echo "===== $name ====="
  if "$@"; then
    echo "RESULT[$name]=PASS"
  else
    local code=$?
    echo "RESULT[$name]=FAIL (exit=$code)"
    FAILURES=$((FAILURES + 1))
  fi
}

run_step "TYPESCRIPT_BUILD_CHECK" npx tsc --noEmit --incremental false -p tsconfig.build.json
run_step "PACKAGE10_JEST" npx jest \
  src/ai-support/processors/ai-support.processor.spec.ts \
  src/ai-assistant/llm/openrouter-client.service.spec.ts \
  --runInBand --no-coverage

if command -v python3 >/dev/null 2>&1; then
  run_step "PYTHON_COMPILE" python3 -m compileall -q python-ai/services/ai_support
  run_step "PYTHON_UNIT_TESTS_CLASSIFIER_CONTRACT" env PYTHONPATH=python-ai \
    python3 python-ai/services/ai_support/tests/test_ticket_classifier_contract.py
  run_step "PYTHON_UNIT_TESTS_SENTIMENT" env PYTHONPATH=python-ai \
    python3 python-ai/services/ai_support/tests/test_ticket_sentiment.py
else
  echo "RESULT[PYTHON]=FAIL (python3 not found)"
  FAILURES=$((FAILURES + 1))
fi

if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  run_step "GIT_WORKTREE_DIFF_CHECK" git diff --check
  if [[ "${GITHUB_EVENT_NAME:-}" == "pull_request" ]]; then
    QA_BRANCH_HEAD="$(git rev-parse HEAD^2)"
  else
    QA_BRANCH_HEAD="HEAD"
  fi
  run_step "GIT_QA_PATCH_PREVIOUS_COMMIT_CHECK" git show --check --oneline "${QA_BRANCH_HEAD}^"
  run_step "GIT_QA_PATCH_HEAD_COMMIT_CHECK" git show --check --oneline "${QA_BRANCH_HEAD}"
else
  echo "RESULT[GIT_CHECKS]=SKIP (not a Git worktree)"
fi

if [[ "${P10_BUILD_RUNTIME_IMAGE:-0}" == "1" ]]; then
  run_step "BACKEND_RUNTIME_IMAGE" docker build \
    -f Dockerfile \
    -t "${P10_RUNTIME_IMAGE_TAG:-yarsalam-package10-qa:latest}" .
else
  echo "RESULT[BACKEND_RUNTIME_IMAGE]=SKIP (set P10_BUILD_RUNTIME_IMAGE=1 to enable)"
fi

if [[ "${P10_LIVE_QA:-0}" == "1" ]]; then
  MYSQL_CONTAINER="${P10_MYSQL_CONTAINER:-user_mysql}"
  DB_NAME="${P10_DB_NAME:-yarsalam_p10_live_clean}"

  mysql_query() {
    docker exec "$MYSQL_CONTAINER" sh -c \
      'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot --default-character-set=utf8mb4 -N "$1" -e "$2"' \
      sh "$DB_NAME" "$1"
  }

  echo
  echo "===== LIVE READ-ONLY ASSERTIONS ====="
  if ! docker inspect "$MYSQL_CONTAINER" >/dev/null 2>&1; then
    echo "RESULT[LIVE_QA]=FAIL (MySQL container not found: $MYSQL_CONTAINER)"
    FAILURES=$((FAILURES + 1))
  else
    TECH_ID="$(mysql_query "SELECT id FROM support_tickets WHERE title LIKE 'P10-LIVE-SYNTH-%Login troubleshooting' ORDER BY id DESC LIMIT 1;")"
    BILLING_ID="$(mysql_query "SELECT id FROM support_tickets WHERE title LIKE 'P10-LIVE-SYNTH-BILLING-%Subscription payment issue' ORDER BY id DESC LIMIT 1;")"

    if [[ ! "$TECH_ID" =~ ^[0-9]+$ ]]; then
      echo "RESULT[LIVE_TECHNICAL]=FAIL (synthetic technical ticket not found)"
      FAILURES=$((FAILURES + 1))
    else
      SQL="SELECT IF(
        JSON_UNQUOTE(JSON_EXTRACT(aiSuggestions,'$.replyMode'))='auto'
        AND JSON_UNQUOTE(JSON_EXTRACT(aiSuggestions,'$.autoResponseSource'))='llm'
        AND JSON_UNQUOTE(JSON_EXTRACT(aiSuggestions,'$.replyProvider'))='Cloudflare Workers AI'
        AND CHAR_LENGTH(JSON_UNQUOTE(JSON_EXTRACT(aiSuggestions,'$.autoResponse'))) >= 10
        AND firstResponseAt IS NULL
        AND (SELECT COUNT(*) FROM ticket_messages WHERE ticketId=$TECH_ID)=1
        AND (SELECT COUNT(*) FROM ticket_messages WHERE ticketId=$TECH_ID AND type IN ('ai','support'))=0
        AND EXISTS (SELECT 1 FROM ticket_events WHERE ticketId=$TECH_ID AND type='ai_analyzed'),
        'PASS','FAIL')
        FROM support_tickets WHERE id=$TECH_ID;"
      RESULT="$(mysql_query "$SQL")"
      echo "RESULT[LIVE_TECHNICAL]=$RESULT (ticket=$TECH_ID)"
      [[ "$RESULT" == "PASS" ]] || FAILURES=$((FAILURES + 1))
    fi

    if [[ ! "$BILLING_ID" =~ ^[0-9]+$ ]]; then
      echo "RESULT[LIVE_BILLING]=FAIL (synthetic billing ticket not found)"
      FAILURES=$((FAILURES + 1))
    else
      SQL="SELECT IF(
        status='escalated'
        AND category='billing'
        AND priority='high'
        AND JSON_UNQUOTE(JSON_EXTRACT(aiSuggestions,'$.replyMode'))='human'
        AND JSON_UNQUOTE(JSON_EXTRACT(aiSuggestions,'$.replyReason'))='sensitive_or_human_review'
        AND JSON_TYPE(JSON_EXTRACT(aiSuggestions,'$.autoResponse'))='NULL'
        AND JSON_TYPE(JSON_EXTRACT(aiSuggestions,'$.replyProvider'))='NULL'
        AND firstResponseAt IS NULL
        AND (SELECT COUNT(*) FROM ticket_messages WHERE ticketId=$BILLING_ID)=1
        AND (SELECT COUNT(*) FROM ticket_messages WHERE ticketId=$BILLING_ID AND type IN ('ai','support'))=0
        AND EXISTS (SELECT 1 FROM ticket_events WHERE ticketId=$BILLING_ID AND type='escalated')
        AND EXISTS (SELECT 1 FROM ticket_events WHERE ticketId=$BILLING_ID AND type='ai_analyzed'),
        'PASS','FAIL')
        FROM support_tickets WHERE id=$BILLING_ID;"
      RESULT="$(mysql_query "$SQL")"
      echo "RESULT[LIVE_BILLING]=$RESULT (ticket=$BILLING_ID)"
      [[ "$RESULT" == "PASS" ]] || FAILURES=$((FAILURES + 1))
    fi
  fi
else
  echo "RESULT[LIVE_QA]=SKIP (set P10_LIVE_QA=1 for read-only live DB assertions)"
fi

echo
echo "PACKAGE10_QA_FAILURES=$FAILURES"
if [[ "$FAILURES" -eq 0 ]]; then
  echo "PACKAGE10_QA_RESULT=PASS"
  exit 0
fi

echo "PACKAGE10_QA_RESULT=FAIL"
exit 1
