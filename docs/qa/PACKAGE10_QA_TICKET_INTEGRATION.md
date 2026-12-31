# Package10 QA ticket API integration

## Backend contract

The admin ticket API is exposed under `/admin-api/safety/tickets` and is protected by `AdminApiGuard`.

The admin-panel QA client must send the `x-api-key` header. The value must match the backend process environment variable `INTERNAL_API_KEY`.

Supported read routes:

- `GET /admin-api/safety/tickets`
- `GET /admin-api/safety/tickets/stats`
- `GET /admin-api/safety/tickets/:id`
- `GET /admin-api/safety/tickets/:id/ai-analysis`

Supported mutation routes:

- `POST /admin-api/safety/tickets/:id/resolve`
- `POST /admin-api/safety/tickets/:id/messages`
- `POST /admin-api/safety/tickets/:id/re-analyze`

## QA environment

Configure the QA backend with its own `INTERNAL_API_KEY`. Configure the admin-panel with:

- `QA_TICKET_API_BASE_URL`: internal URL of the QA backend, for example `http://yarsalam-p10-qa-backend:5000`.
- `QA_TICKET_API_KEY`: the same secret as the QA backend's `INTERNAL_API_KEY`.

Keep these values in the local, access-restricted secret file referenced by Docker Compose. Do not commit real keys, tokens, or populated secret files.

The general `USER_API_BASE_URL` and `USER_API_KEY` remain reserved for the existing user API integration and are not replaced by the QA ticket client.

## Database safety

The QA database is MySQL. Ticket-resolution statistics use MySQL `TIMESTAMPDIFF`; when no resolved tickets are available, `avgResolutionHours` remains `null`.

Keep `DB_SYNC=false`. This integration does not require schema changes or database synchronization.
