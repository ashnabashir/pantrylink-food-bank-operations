# Data model

## Aggregate overview

### FoodItem

The catalog identity shared by inventory lots and distribution lines. It stores category, count unit, storage requirements, allergen labels, and the low-stock threshold. Quantities remain on lots so traceability is never lost.

### InventoryLot

A received batch tied to an item, donor, and donation. It records received/expiry dates, received and available quantities, location, disposition status, optional temperature, and operational notes. A production schema should include a numeric concurrency version and disposal/recall event tables.

Invariants:

- received quantity is positive;
- available quantity is between zero and received quantity;
- expiry does not precede receipt;
- only `available`, unexpired lots participate in FEFO;
- a lot cannot be over-allocated.

### Donor and Donation

A donor is an organization-oriented relationship record. A donation is one expected, received, or cancelled receipt. Lots point to donations for traceability. Denormalized lifetime pounds are updated for received donations in the demo; production should derive or transactionally maintain that value.

### Household and HouseholdMember

The household is the eligibility and service aggregate. This demo intentionally stores an alias, masked phone, and coarse age bands. Members hold dietary needs but no names or birth dates. Current eligibility is computed from income, limit, and certification expiry rather than trusting a stale status label.

### Appointment

A visit reservation associated with a household. Exact timestamp equality defines a slot in this demonstration. Production should normalize slots against pantry timezone and configured duration, with a unique/capacity constraint handled transactionally.

### Distribution and DistributionLine

An immutable-style service record containing the household size at service time, total pounds, and lot-specific lines. Capturing household size on the event preserves historical reporting if the profile later changes. Distribution creation and lot decrement must be one transaction in production.

### Volunteer, Shift, and VolunteerHours

Volunteers contain contact placeholders, skill tags, and optional weekly availability windows with date-specific exceptions. Shifts track time, capacity, required skills, assignments, an ordered waitlist, per-volunteer attendance, and optional recurring-series position metadata. Shift signup checks active status, skills, availability, and overlapping assignments. Hours may reference a shift but can also describe unscheduled service; attendance-generated shift hours remain unapproved until a reviewer approves them.

### AuditEvent and Settings

Audit events capture timestamp, actor label, action, entity reference, and human-readable summary. Settings hold operational guardrails. The browser demo allows reset; a production audit log must be append-only and access-controlled.

## Relationships

- FoodItem 1—many InventoryLot
- Donor 1—many Donation
- Donation 1—many InventoryLot
- Household 1—many HouseholdMember
- Household 1—many Appointment
- Household 1—many Distribution
- Distribution 1—many DistributionLine
- InventoryLot 1—many DistributionLine
- Volunteer many—many Shift
- Volunteer 1—many optional weekly availability windows and unavailable dates
- Shift 1—many waitlisted volunteer references, held in queue order
- Shift 1—many attendance states, one per assigned volunteer
- Recurring Shift series 1—many independently rostered Shift occurrences
- Volunteer 1—many VolunteerHours
- Shift 0/1—many VolunteerHours

## Storage and migration

The local state is wrapped in `PantryState.version`. Version `1` is loaded only when its collections, record fields, and settings pass validation; malformed local data falls back to the fictional seed. The Settings workspace exports a versioned JSON backup and applies the same validation before restoring it; restoring intentionally replaces the browser's current data. Backups are unencrypted and must be kept private. A real migration system would transform every prior version through ordered, tested migrations and retain a backup until the transformed state passes schema validation.

Dates use `YYYY-MM-DD` for policy/calendar facts and ISO timestamps for instants. Date-only calculations are normalized to UTC midnight to avoid daylight-saving shifts. UI display uses the browser locale; production should consistently use the pantry-configured timezone.

## Privacy classification

Seed data is fictional. If adapted for real use:

- case identifiers and contact data are confidential;
- income and eligibility are highly sensitive;
- dietary needs may reveal health information;
- volunteer contact details are personal information;
- donation organizations and aggregate inventory are generally operational but still access-controlled.

The minimum viable production controls include least-privilege roles, field-level redaction, encryption in transit and at rest, audit access monitoring, retention/deletion policy, secure backups, breach response procedures, and prohibited free-text guidance.
