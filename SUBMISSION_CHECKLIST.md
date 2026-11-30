# Security and submission checklist

## Functionality

- [ ] Dashboard loads and navigation reaches every route.
- [ ] Inventory search/filter/status update and receiving form work.
- [ ] FEFO uses the earliest safe lot, spans lots, and reports shortages.
- [ ] Ineligible, expired, and visit-interval households are blocked with a reason.
- [ ] Appointment capacity excludes cancelled/no-show records and prevents overbooking.
- [ ] Volunteer hours require valid values and approval before reports count them.
- [ ] Shift scheduling blocks skill and time conflicts, caps roster size, and promotes an eligible waitlisted volunteer when a seat opens.
- [ ] Attendance cannot be recorded before the shift starts; completed attendance creates pending, not automatically approved, volunteer hours.
- [ ] Recurring shifts are bounded to 2–12 dated weekly/biweekly occurrences and remain independently rostered.
- [ ] Configured weekly volunteer availability and date exceptions affect recommendations, signups, and waitlist promotions; legacy volunteers without availability retain the previous behavior.
- [ ] Staffing-readiness recommendations exclude inactive, already-rostered, unavailable, under-skilled, and overlapping volunteers.
- [ ] Date-range reports and CSV export work.
- [ ] Settings persist after refresh and reset restores fictional seed data.
- [ ] Unknown routes show a recovery link.
- [ ] Empty and validation states are understandable.

## Accessibility and responsive review

- [ ] Complete primary workflows with keyboard only.
- [ ] Confirm focus is visible and the skip link works.
- [ ] Confirm form controls have labels and errors are announced.
- [ ] Confirm status is not communicated by color alone.
- [ ] Inspect desktop, tablet, and narrow-phone layouts.
- [ ] Test reduced-motion preference and 200% zoom.
- [ ] Run an automated accessibility check and manually inspect dialogs/tables.

## Engineering verification

- [ ] `npm install`
- [ ] `npm run lint`
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm run loc`
- [ ] Review test boundaries and production build warnings.
- [ ] Confirm generated output is excluded from Git.

## Privacy and security

- [ ] `npm run scan`
- [ ] Manually inspect names, emails, phones, notes, screenshots, and Git history.
- [ ] Confirm no `.env`, credentials, private keys, tokens, cookies, or service URLs exist.
- [ ] Confirm all people and organizations are clearly fictional.
- [ ] Confirm no real eligibility, health, income, or contact records exist.
- [ ] Confirm limitations in `SECURITY.md` and `README.md` are accurate.

## Repository

- [ ] Git commit author matches the candidate GitHub account and uses its privacy-preserving noreply address.
- [ ] Several meaningful commits describe coherent milestones.
- [ ] Confirm `origin` points to the candidate-owned repository and contains no embedded credentials.
- [ ] `git status --short` is clean before packaging.
- [ ] `npm run verify`
- [ ] Review tracked files with `git ls-files`.

## Archive

- [ ] `npm run zip`
- [ ] Open the archive and confirm project files plus `.git` are present.
- [ ] Confirm `node_modules`, `dist`, coverage, logs, local environment files, and older archives are absent.
- [ ] Extract to a temporary directory and confirm Git history is readable.
- [ ] Record the final exact substantive LOC from `npm run loc`.
- [ ] Complete the ownership declaration accurately.
