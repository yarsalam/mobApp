# AI-004 — Personality eligibility for Matching

## Purpose and safety boundary

This document describes the software gate. It is not evidence that any questionnaire or text model has passed scientific validation. No source becomes Tier C merely because a metadata flag is present; validationId must refer to an independently reviewed validation record owned by the release/validation process.

Personality remains an optional feature in one shared recommendation engine. Text-only and questionnaire-based estimates may support auxiliary self-understanding. They must not affect Matching until the exact source/version has passed the required independent Tier-C evaluation.

## Server-controlled metadata contract

The user-facing profile create/update routes must not accept these metadata keys from clients:

- personalityAssessment
- personalityMatchingConsent
- personalityTextAnalysis
- personalityTextAnalysisConsent

Text-analysis consent is written only through the authenticated text-consent endpoint. Matching consent is written only through the authenticated Matching-consent endpoint. Validation records are server-controlled and are not user-editable.

A source is eligible only when its assessment contains:

- the exact source identifier;
- validation.tier = "C";
- validation.status = "validated";
- a non-empty validation.validationId and sourceVersion referencing the exact independent evidence package; Matching consent is bound to this validationId and becomes invalid when the validation record changes;
- per-dimension evidence references for reliability, independent benchmark agreement, calibration, fairness review, independent evaluation, and Matching impact (incremental recommendation-quality benefit and harm/bias review);
- all five OCEAN axes in validation.validatedDimensions;
- complete finite 0..1 values for all five axes;
- active text-analysis consent as well, when the source is text-derived.

Questionnaire values must also exist for all five dimensions in the Personality record. Legacy consentForMatching inside the assessment is ignored.

Supported source identifiers:

- validated_questionnaire
- self_authored_profile_and_messages

The current text-estimate implementation remains Tier A / uncalibrated. It does not contain a Tier-C validation record and therefore cannot be enabled for Matching.

## Independent consent API

- GET /personality/matching-consent returns the current state and eligible source identifiers.
- PATCH /personality/matching-consent accepts { enabled: true, source: "..." } only for an eligible source.
- PATCH /personality/matching-consent with { enabled: false } revokes Matching consent.
- Revoking text-analysis consent also revokes Matching consent if the selected Matching source is text-derived and removes the saved text estimate.

The eligibility check is pairwise: both the requesting user and the candidate must have current source-specific Tier-C eligibility and independent Matching consent. Consent changes and text-assessment writes use a user-row lock so a late model response cannot restore data after revocation.

## Retrieval and scoring

Structured Qdrant candidate retrieval no longer uses personality dimensions. A new collection, user_vectors_v2_no_personality, isolates retrieval from legacy indexed personality values. The previous collection is left untouched for rollback/audit.

The scheduled feature refresh backfills active users into the new collection in bounded batches of up to 1,000 users per 35-minute cycle, using a Redis cursor. Database/semantic fallback remains available while the new structured index is populated.

Personality is evaluated only in the pairwise scorer, after both users pass the current eligibility check. If either side is ineligible, the personality component is omitted. MMR diversity also excludes personality. The remaining evidence-backed components are normalized by their active weight total; unavailable profile, preference, behavior, geo, trust, probability, or phase components are also excluded rather than being treated as observed evidence. If MMR has no comparable representation, it uses relevance alone rather than manufacturing a 0.5 similarity.

## Validation requirements before enabling Tier C

The referenced independent evidence package must cover source/model version and each OCEAN dimension separately, including reliability, agreement with an independently validated benchmark, calibration, fairness, and independent evaluation. Matching-specific Tier C additionally requires evidence of incremental recommendation-quality benefit and no unjustified harm or bias.

The code gate consumes the Tier-C record; it does not calculate scientific validity or manufacture that record. Do not populate Tier C metadata until the validation package is approved.
