# Security policy

## Demonstration scope

PantryLink is a local portfolio demonstration. It is not approved for real client, donor, volunteer, or employee information. Browser localStorage is readable by scripts running on the same origin and is not an appropriate system of record for sensitive food-bank case data.

## Safe handling rules

- Use only fictional aliases and organizations.
- Use reserved `.example` or `.example.invalid` email domains and fictional 555 numbers.
- Never add passwords, tokens, private keys, API keys, session cookies, production URLs, environment secrets, eligibility documents, or real contact data.
- Do not deploy the demo to a shared public origin with real records.
- Review free-text notes because technical validation cannot reliably detect every kind of sensitive information.

## Automated checks

`npm run scan` searches first-party text files for common private-key headers, credential assignments, provider token formats, AWS key formats, SSN-like values, and emails outside reserved fictional domains. Pattern scanning is a backstop, not proof of safety. It can miss encoded, split, novel, or contextual secrets and can produce false positives.

`npm run verify` checks required documentation, ignore rules, Git identity, tracked dependency/build artifacts, and the absence of a remote.

## Production threat model highlights

The most important threats are unauthorized household access, privilege escalation, bulk export, sensitive note entry, inventory race conditions, audit tampering, reminder-consent violations, compromised staff sessions, and backup exposure. Production controls should include phishing-resistant staff authentication, short sessions, least-privilege roles, per-command authorization, encryption, structured sensitive fields, export controls, append-only auditing, anomaly alerts, dependency monitoring, rate limits, secure headers, CSRF defenses, and tested recovery procedures.

Inventory allocation and distribution creation must execute transactionally with row/version locks. Idempotency keys should prevent a retry from decrementing lots twice. Audit persistence must be part of the same transaction.

## Reporting a vulnerability

For an evaluated submission, report concerns privately to the designated reviewer rather than opening a public issue. Include the affected workflow, impact, reproducible steps using fictional data, and a suggested mitigation. Never include a live secret or real person's information in a report.
