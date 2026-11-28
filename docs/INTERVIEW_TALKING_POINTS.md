# Interview talking points

## Product framing

- Food-bank operations are a coordination problem with safety and dignity constraints, not just CRUD. I centered the design on lot traceability, FEFO, eligibility explanations, appointment flow, and privacy-preserving reports.
- The dashboard answers the morning questions: what expires, who is arriving, whether shifts are covered, and what impact has occurred.
- Household records intentionally use aliases, coarse age bands, and masked contact data. The demo makes data minimization visible instead of hiding it in documentation.

## Technical decisions

- Pure TypeScript rules keep policy separate from React. I can test FEFO, eligibility, capacity, shift overlap, and report boundaries without rendering a page.
- `PantryContext` acts as an application service and mock repository. Pages call named commands; they do not mutate arrays. A backend adapter can preserve the page contract while adding transactions and authorization.
- Seed dates are relative to today. This avoids a common portfolio bug where all expiry alerts become stale months after submission.
- FEFO sorting has deterministic tie-breakers. Applying an allocation rechecks capacity, preventing a plan from silently producing negative stock.
- Reports capture household size on the distribution event, avoiding retroactive history changes when a household profile changes.

## Quality and safety

- Strict union types constrain domain states.
- Forms have native constraints plus domain validation and visible errors.
- Tests cover happy paths and refusal paths, including held/expired lots, over-allocation, visit intervals, cancelled appointment capacity, and time overlap.
- Repository scripts scan for common secrets/PII, verify Git identity/remotes/ignored artifacts, count substantive first-party LOC, and create a reproducible archive with history.
- The UI includes a skip link, focus styles, semantic tables/headings, responsive layouts, text-backed status, reduced motion, and explicit empty/error states.

## Tradeoffs to discuss honestly

- localStorage is appropriate for a no-key demonstration, not production sensitive data. It has no authorization, encryption, shared consistency, or backup.
- The current distribution planner commits lot balances but does not create an editable new distribution record. Existing records demonstrate the target immutable shape. Production would submit both in one server transaction.
- Exact appointment timestamps define capacity. A production scheduler would normalize to configured slots in the pantry timezone.
- Audit records are tamper-evident only by convention here. Production requires append-only server storage and role-controlled access.
- The UI uses a single repository state for clarity. For larger datasets, queries, pagination, normalized caching, and server-side reports would replace in-memory filtering.

## Follow-up roadmap

1. Add authenticated staff roles and a secured PostgreSQL API.
2. Make distribution plus inventory decrement atomic and idempotent.
3. Add barcode intake, recall workflows, disposal reasons, and temperature exception policies.
4. Add configurable eligibility programs and document-verification metadata without storing unnecessary documents.
5. Add waitlists, recurring donor pickups, reminder consent/audit, and calendar views.
6. Add offline mutation queues only after conflict and privacy behavior are formally designed.
7. Run usability sessions with pantry coordinators and accessibility testing with keyboard and screen-reader users.

## Demonstration path

Start at the dashboard, open the urgent apple lot, explain why the earlier expiry appears first, and show status controls. Open a distribution for an eligible household and create a FEFO plan spanning lots. Contrast it with a blocked expired or interval-limited household. Schedule an appointment and show capacity remaining. Approve volunteer hours, then demonstrate that report totals change only after approval. Finish with settings/audit and the local-data warning.
