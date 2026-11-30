# PantryLink

PantryLink is a polished, local-first operations workspace for a fictional community food bank. It connects inventory traceability, FEFO allocation, donation intake, household eligibility, pickup appointments, volunteer hours, reports, settings, and audit history in one responsive TypeScript application.

All included people and organizations are fictional. The app has no authentication secrets, external data service, paid API, analytics, or production client data.

## Highlights

- Lot-level inventory with storage zones, temperatures, holds, recalls, expiry alerts, low-stock thresholds, and deterministic first-expire-first-out allocation.
- Donor directory, donation receipts, acknowledgment state, expected deliveries, and lifetime pound totals.
- Household aliases, masked contact data, income/expiry eligibility calculation, dietary needs, and visit-interval safeguards.
- Capacity-aware appointments with check-in, completion, cancellation, and no-show states.
- Volunteer shift scheduling with skill and availability matching, candidate-readiness insights and CSV reports, overlap checks, roster capacity, waitlists, weekly/biweekly series, attendance, and hours approval.
- Distribution history and a safe FEFO planning flow that refuses ineligible or too-recent visits.
- Volunteer skills, shift coverage, hour logging, approval, and conflict-capable domain rules.
- Inclusive date-range reports, privacy-preserving aggregate outcomes, and CSV export.
- Versioned local backup download and validated restore, plus a local audit trail, configurable guardrails, deterministic demo reset, empty/error/loading patterns, responsive navigation, keyboard focus, and reduced-motion support.

## Quick start

Requirements: Node.js 20+ and npm 10+.

```bash
npm install
npm run dev
```

Open the URL Vite prints. Data persists to browser `localStorage` under `pantrylink.state.v1`. Use **Settings & audit** to download a versioned JSON backup, restore a trusted backup, or reset the fictional seed. Backup files contain all browser records and are not encrypted; store them privately.

## Quality commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run loc
npm run scan
npm run verify
npm run zip
```

`npm run zip` creates `pantrylink-submission.zip`, includes repository history (`.git`), and excludes dependencies, build output, coverage, and previous archives.

## Architecture

The app is deliberately dependency-light:

- React and React Router provide UI composition and routing.
- `PantryContext` is the application service/repository boundary and owns local persistence plus audited mutations.
- `src/domain/rules.ts` and `src/domain/shiftScheduling.ts` contain pure business logic. FEFO, eligibility, appointment capacity, volunteer skills, shift conflicts, waitlist promotion, attendance, validation, and report aggregation are independently testable.
- Pages consume typed state and actions; shared primitives keep accessibility and visuals coherent.
- The seed factory creates date-relative fictional records so expiry and appointment demonstrations remain meaningful.

See [architecture](docs/ARCHITECTURE.md), [data model](docs/DATA_MODEL.md), and [interview talking points](docs/INTERVIEW_TALKING_POINTS.md).

## Important limitations

This is a portfolio/demo application, not a production case-management system. Browser storage is not encrypted, multi-user, backed up, or access-controlled. Do not enter real names, contact details, eligibility documents, protected health information, or other sensitive records. Production use would require a secured backend, authentication and roles, encryption, retention controls, server-side audit immutability, disaster recovery, observability, and a formal privacy/security review.

## Repository safety

- The GitHub `origin` points to the candidate-owned PantryLink repository and contains no embedded credentials.
- Commits use the candidate's GitHub username and privacy-preserving noreply address.
- `node_modules`, `dist`, coverage, archives, logs, and local environment files are ignored.
- The safety scanner detects common credential formats, private keys, SSN-like values, and non-fictional emails.
- Submission checks are documented in [SUBMISSION_CHECKLIST.md](SUBMISSION_CHECKLIST.md).

## License and ownership

This repository is prepared as an original portfolio submission. Complete and sign the provided [ownership declaration template](docs/OWNERSHIP_DECLARATION.md) before submission. Third-party dependencies retain their respective licenses.
# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `tsrs` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
