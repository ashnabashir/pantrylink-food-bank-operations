# Architecture

## Goals and boundaries

PantryLink demonstrates how a food-bank operations product can keep safety-critical rules understandable without introducing an unnecessary backend for a portfolio review. The browser is the deployment boundary. The design favors deterministic domain functions, typed records, explicit mutation methods, and visible operational states.

The application separates four concerns:

1. **Domain:** entity types, validation, date math, eligibility, FEFO, capacity, conflict, and reporting rules.
2. **Data/application service:** seed construction, persistence, IDs, audited commands, and state updates.
3. **Presentation:** routed feature pages and reusable accessible UI primitives.
4. **Delivery assurance:** tests, TypeScript, linting, repository checks, safety scanning, LOC reporting, and archive creation.

## Runtime flow

`main.tsx` mounts `App`, which composes `PantryProvider`, `BrowserRouter`, the shared `Layout`, and feature routes. `PantryProvider` loads a versioned state envelope from localStorage. Invalid JSON or an unsupported envelope falls back to fresh fictional data instead of preventing startup.

Pages read state and invoke named actions. Actions validate where relevant, use immutable state replacement, append an audit event, and trigger persistence. This command-shaped interface prevents pages from directly rewriting repository state and provides a clean seam for replacing local storage with HTTP later.

## Business-rule decisions

### FEFO

Usable lots must be available, have positive quantity, match the requested item, and not be expired as of the distribution date. Candidates sort by expiry, then receipt date, then ID for deterministic ties. Allocation can span lots and reports any unfilled quantity. Applying a plan rechecks lot capacity and marks a zero-balance lot depleted.

### Eligibility

Eligibility is derived from monthly income, configured income limit, and certification expiry. Distribution permission additionally enforces the pantry's visit interval and returns a concrete next-eligible date. The UI presents the reason instead of silently disabling service.

### Appointments and volunteers

Appointment capacity excludes cancelled and no-show records and supports excluding an edited record. Shift overlap uses half-open time ranges so adjacent shifts do not conflict. Logged hours must be positive, no greater than 24 in a day, and explicitly approved before reports count them.

### Reporting

Reports accept inclusive date boundaries and expose only aggregates. Unique household counts use internal fictional IDs. Volunteer totals include approved hours only. These choices are documented in the UI to avoid misleading impact claims.

## Reliability and accessibility

- Strict TypeScript entities constrain status and category values.
- Pure rules have boundary-focused tests.
- Forms use native labels, required constraints, numeric limits, date limits, and action-level validation.
- Tables are wrapped for small screens; mobile navigation has an explicit scrim and close action.
- Focus indicators, a skip link, semantic headings, dialog roles, status/alert regions, text labels, and reduced-motion behavior are included.
- Empty states distinguish an empty result from a loading or application error.
- Seed dates are relative, preserving meaningful expiry and scheduling examples.

## Production evolution

A production architecture should preserve the domain package but replace the context repository with an authenticated API. PostgreSQL transactions should lock inventory balances during allocation. Server-generated IDs, optimistic concurrency versions, authorization at every command, append-only audit storage, and idempotency keys should prevent duplicate distributions. Personally identifiable information should be minimized, encrypted, retained only by policy, and separated from analytics.

Recommended service boundaries are inventory/donations, client eligibility, scheduling/distribution, volunteer management, and reporting. Start as a modular monolith; splitting services prematurely would increase consistency risk around distribution transactions.

## Failure model

The current repository catches unreadable persistence during startup and returns to a safe demo state. Command errors are surfaced near the responsible form. In production, validation errors should use structured field codes, transient network errors should support retry, and conflict responses should show the operator the newly changed record. Failed audit writes must fail the parent command transaction rather than silently proceeding.
