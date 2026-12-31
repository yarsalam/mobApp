# Package 11 — Ticket Confidence & Provenance

**Branch:** `feat/package-11-ticket-confidence-provenance-20261231`  
**Roadmap item:** AI-030  
**Status:** Source audit / implementation plan

## Scope

Make ticket confidence and classification provenance explicit and honest. Package 10 deliberately leaves `aiConfidenceScore` null when no calibrated confidence evidence exists and records a `confidenceMethod`; Package 11 must preserve that fail-honest behavior while completing the provenance contract.

In scope:
- Distinguish semantic classification, safety-rule escalation, and unavailable/insufficient evidence.
- Persist the classification provider/model version independently from reply provider/model version.
- Record the method/version and evidence coverage needed to interpret a score.
- Keep confidence null when the model does not provide a validated score or when evidence is insufficient.
- Permit a numeric score only when its method and semantics are explicitly defined and validated; do not relabel an LLM-generated category or arbitrary scalar as calibrated confidence.
- Preserve existing ticket API compatibility and nullable database semantics.

Out of scope:
- Ticket analytics dashboards and aggregate metrics (AI-031).
- Changes to ticket reply eligibility, message insertion, `firstResponseAt`, or ticket resolution.
- New model training or calibration claims without a labeled evaluation set.
- WhatsApp, Docker Compose, backups, or Interactions.

## Source baseline

Package 10 backend currently:
- Stores nullable `aiConfidenceScore`.
- Uses `confidenceMethod` values including `llm_semantic_v1`, `safety_rules_v1`, and `llm_unavailable`.
- Persists reply provider/model metadata in `aiSuggestions`.
- Keeps missing sentiment evidence null rather than fabricating a score.
- Has passing Package 10 tests and isolated live technical/billing assertions.

## Acceptance criteria

- [ ] Classification provenance is persisted separately from reply-generation provenance.
- [ ] Every non-null confidence score has a documented method, version, range, and interpretation.
- [ ] Missing/insufficient evidence remains null and has an explicit reason.
- [ ] Safety-rule escalation is not represented as model confidence.
- [ ] Provider outage/invalid output cannot fabricate category, priority, or confidence.
- [ ] Legacy ticket records and Admin API responses remain backward compatible.
- [ ] Backend TypeScript, focused Jest, Python contract tests, and read-only DB assertions pass.
- [ ] Admin displays method/source/insufficient-evidence state without implying calibration.

## Required evidence before claiming calibration

A calibrated score requires a labeled, provenance-complete evaluation set, a defined target event, held-out evaluation, calibration metrics, and versioned evaluation artifacts. Until those exist, numeric confidence remains null; method/provenance metadata is still useful and must not be presented as probability.
