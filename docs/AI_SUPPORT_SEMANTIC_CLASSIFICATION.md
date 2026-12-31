# Package10 — semantic ticket classification

## Classification ownership

- The Python AI service returns sentiment evidence, extracted keywords, and SEO signals only.
- It does not assign a ticket category or priority and does not generate a canned or static support reply.
- NestJS uses the shared `OpenRouterClientService` to classify the complete ticket semantically.
- The accepted category values are `technical`, `billing`, `account`, `feature_request`, `report`, and `other`.
- The accepted priority values are `low`, `medium`, `high`, and `urgent`.
- The LLM response is parsed and validated before it can update a ticket.

## Safety and unavailable providers

- Payment, refund, bank, complaint, abuse, threat, account-security, and credential-related tickets bypass automatic replies and are routed to human review.
- Billing/report tickets are never automatically replied to.
- If the LLM is unavailable or returns an invalid schema, category, priority, and confidence remain unavailable; the worker does not substitute keyword matching or a canned reply.
- The previous ticket category and priority are preserved when semantic classification is unavailable.
- Confidence is stored as `null` because the provider response is not a calibrated probability.

## Reply lifecycle

- A generated reply is stored only in `aiSuggestions.autoResponse`, with `autoResponseSource=llm`.
- The analysis worker does not create a `TicketMessage` and does not set `firstResponseAt`.
- `firstResponseAt` remains reserved for an actual support-agent response through the ticket message flow.
- Human-review cases are escalated and record the reason in the AI suggestion metadata.

## Validation

- Python unit tests cover the no-fabrication contract, missing sentiment evidence, and null-safe urgency calculation.
- Jest tests cover semantic LLM classification, sensitive-ticket escalation, unavailable-provider behavior, reply storage without message insertion, and BullMQ error propagation.
