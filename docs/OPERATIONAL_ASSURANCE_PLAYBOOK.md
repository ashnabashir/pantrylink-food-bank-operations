# PantryLink Operational Assurance Playbook

## Purpose and operating assumptions

This playbook explains how a fictional food bank can use PantryLink to make consistent, reviewable decisions.
PantryLink is a local demonstration application, not a hosted case-management or accounting system.
All people, organizations, addresses, identifiers, transactions, and incidents in the demo are fictional.
Operators should use aliases in notes and avoid entering direct identifiers into narrative fields.
Source documents containing personal data belong in an approved document system, not in this browser demo.
Document references in PantryLink should be metadata pointers, never credentials or file-system secrets.
The browser store is convenient for demonstrations but does not provide production-grade access isolation.
Refreshing or closing a tab does not intentionally delete records because state is stored in local storage.
Clearing browser data resets local records and must be treated as destructive.
The demo has no network synchronization, paid integrations, email delivery, or text-message delivery.
Actions described as notifications create workflow records; they do not contact real recipients.
Dates and times should be interpreted in the operating site's agreed timezone.
Teams should establish one timezone and avoid manually mixing local and UTC timestamps.
Financial totals are planning and control examples rather than a general ledger.
Inventory quantities are operational units and require a documented item unit of measure.
Food-safety decisions require an authorized food-safety lead outside the software.
Eligibility decisions require current program policy and trained staff judgment.
Automated recommendations never replace human review, especially for safety, equity, and client access.
Every exception should have an owner, deadline, reason, and evidence of resolution.
High-risk actions should be independently reviewed even when the demo permits a local operator to proceed.

## Shift opening procedure

Open the dashboard and confirm that the pantry name identifies the intended local demo.
Confirm the top bar reports that local operations are available.
Review inventory alerts before opening receiving or distribution work.
Review lots expiring soon and determine whether safe redistribution is feasible.
Review lots already expired and confirm they cannot be allocated.
Review active holds, quarantines, and recalls before preparing any pick list.
Review temperature alerts for coolers, freezers, receiving, and vehicles.
Review warehouse locations with open cycle-count discrepancies.
Review purchase orders due today and assign a receiver.
Review donation appointments due today and confirm scale and dock capacity.
Review client appointments, service capacity, and accessibility accommodations.
Review the queue for waitlisted or rescheduled households.
Review distribution plans still waiting for FEFO allocation.
Review substitutions that require dietary, allergen, or supervisor approval.
Review mobile routes for driver, vehicle, capacity, and cold-chain readiness.
Review partner orders that lack compliance approval or allocation.
Review volunteer shifts for minimum staffing and credential gaps.
Review safety incidents and complaints requiring immediate response.
Review corrective actions due or overdue.
Review grant deadlines and restricted-budget alerts due during the shift.
Review continuity notices that could change normal operating procedures.
Assign one shift lead with authority to pause receiving or distribution.
Assign a food-safety decision maker or record the escalation path.
Assign a privacy escalation contact for suspected disclosure.
Assign an accessibility coordinator or documented backup.
Confirm emergency exits and aisles are unobstructed.
Confirm handwashing and sanitation stations are stocked.
Confirm calibrated thermometers are available.
Confirm the receiving scale has passed the opening check.
Confirm cold storage displays are within validated limits.
Confirm backup cold storage capacity is known.
Confirm the route phone or communication device is charged.
Confirm offline pick lists and emergency contacts are accessible.
Record material opening exceptions in the relevant workspace.
Do not use a generic note when a structured hold, incident, or task exists.
Escalate any condition that could make food unsafe before continuing.

## Donation receiving and weighing

Match a scheduled donation to its appointment when one exists.
Create an unscheduled intake only after confirming dock capacity.
Use a fictional-safe donor profile in demonstrations.
Confirm the donor type and receipt preference before recording intake.
Record arrival time so dock wait and capacity metrics remain meaningful.
Inspect vehicle and packaging conditions before unloading.
Reject visibly contaminated, pest-affected, leaking, or otherwise unsafe food.
Separate food from non-food items during receiving.
Separate ambient, refrigerated, and frozen items immediately.
Measure cold products before extended staging.
Use a clean calibrated device appropriate for the product.
Record observed temperature and the applicable safe range.
Start a temperature excursion when the range is not established.
Do not change a failed temperature to make an intake pass.
Record a factual rejection reason and disposition.
Weigh gross load using the designated scale.
Record tare source and tare weight.
Calculate net weight as gross minus tare.
Investigate negative or implausible net weights.
Use item counts where weight is not the operational unit.
Apply valuation policy consistently by category.
Do not imply that estimated valuation is a tax determination.
Capture donor receipt metadata without storing payment details.
Create one receiving lot for each distinct traceability and expiry combination.
Separate products with different manufacturer lot codes.
Separate products with different expiration or best-by dates.
Record received date, expiry date, quantity, and location.
Record storage zone before moving the lot from receiving.
Use the most specific safe warehouse location available.
Do not put refrigerated products in an ambient bin as a temporary shortcut.
Print or transcribe the internal lot reference according to site practice.
Perform a second check for high-volume or high-risk intake.
Reconcile accepted quantities with rejected quantities.
Link receiving records to the donation and donor.
Generate receipt metadata only after the accepted quantity is final.
Explain receipt corrections in the audit narrative.
Close the appointment after unloading and sanitation tasks finish.
Record dock delays that reveal a capacity-planning issue.
Create a sanitation task for spills or damaged packaging.
Escalate injury, contamination, or privacy concerns to case resolution.

## Procurement request and purchase-order controls

Start procurement from a documented inventory or program need.
Confirm donated supply and transfer options before purchasing.
Describe the item, unit, required date, and acceptable substitutions.
Use historical consumption only as one planning input.
Check seasonal demand, scheduled events, and known partner commitments.
Check restricted funds before proposing a funding source.
Avoid splitting a request solely to bypass an approval threshold.
Record the requester separately from the approver.
Obtain multiple bids when policy requires competition.
Normalize bid quantities and units before comparing prices.
Include shipping, tax, minimum order, and lead time in comparison.
Consider product quality, nutrition, allergens, and packaging suitability.
Consider vendor food-safety and recall responsiveness.
Document a single-source justification when competition is not practical.
Select a current vendor contract when negotiated terms apply.
Check contract effective and expiration dates.
Check minimum and maximum commitments.
Check insurance and compliance metadata.
Create purchase-order lines with explicit quantities and unit prices.
Use the requested delivery date supported by receiving capacity.
Assign a shipping destination with adequate storage.
Calculate line totals and order total.
Route the purchase order to an authorized approver.
Prevent the requester from approving the same order.
Send or simulate sending only the approved purchase order.
Record vendor acknowledgment and expected date.
Track late orders with a named follow-up owner.
Do not mark an order received based solely on a vendor invoice.
At receiving, count accepted and rejected quantities by line.
Record lot and temperature data for accepted food.
Record rejection reasons and vendor disposition instructions.
Update order status from accepted receipts.
Keep partial orders open until remaining quantity is resolved.
Close shortages with an explicit reason rather than changing the order.
Enter vendor invoices independently of receiving.
Match invoice vendor to purchase-order vendor.
Match invoice line to purchase-order line.
Compare invoice quantity with accepted receipt quantity.
Compare invoice unit price with approved order price.
Recalculate line amount and invoice total.
Block approval when a required receipt is missing.
Block approval when invoice quantity exceeds accepted quantity.
Block approval when price exceeds configured tolerance.
Block duplicate vendor invoice numbers.
Route variances to procurement and finance.
Require written resolution or corrected invoice.
Keep invoice entry and approval assigned to different people.
Use a second approver for high-value invoices when policy requires.
Mark payment only from an authorized finance process.
PantryLink payment state is metadata and does not transmit funds.

## Warehouse location and bin discipline

Create a warehouse location only after naming its storage zone.
Use stable location codes that operators can read from labels.
Model warehouse, room, aisle, rack, shelf, and bin hierarchy consistently.
Do not encode sensitive client information in location codes.
Set weight, volume, and pallet capacity when known.
Record temperature requirements for cold locations.
Record allergen or chemical segregation restrictions.
Keep cleaning products outside food storage locations.
Keep recalled and quarantined stock physically separated.
Use a clearly marked hold location.
Prevent available allocation from hold locations.
Move stock with a source and destination transaction.
Confirm the source lot and quantity before movement.
Confirm the destination accepts the product storage zone.
Check remaining location capacity before movement.
Use a single unit of measure during each movement.
Record the operator alias and time.
Do not overwrite lot location without a movement history.
Use FEFO for allocation when expiry dates exist.
Use received date only as a tie breaker when expiry dates match.
Exclude expired, recalled, quarantined, and held lots.
Respect program restrictions attached to a lot.
Respect allergen and dietary constraints attached to a distribution.
Reserve quantities atomically in production implementations.
In this local demo, avoid concurrent tabs editing the same lot.
Release unused reservations promptly.
Use pick confirmation to reduce available quantity only at the defined workflow step.
Investigate negative or impossible quantities immediately.
Perform cycle counts by location or risk class.
Hide expected quantities from blind counters when policy requires.
Use a second count when variance exceeds tolerance.
Classify variance as counting, damage, expiry, movement, or unknown.
Require approval for material adjustments.
Do not use an adjustment to conceal an unrecorded distribution.
Link damage adjustments to incident or sanitation records when relevant.
Review recurring variance by location and item.
Change bin layout when repeated errors indicate a human-factors problem.
Document disposal with quantity, reason, witness, and method.
Review waste patterns for preventable procurement or handling causes.
Keep location occupancy and capacity units consistent.
Review inactive locations before reusing them.
Never allocate from an inactive or unsafe location.

## FEFO allocation and pick-list procedure

Confirm the distribution program and service date.
Confirm the household or partner is eligible for the planned program.
Confirm frequency and quantity limits.
Confirm household size and current need where policy uses those factors.
Review dietary preferences, allergies, and medical restrictions.
Review accessibility needs that affect package size or delivery.
Create a nutrition-aware item plan by category.
Check current inventory after holds and existing reservations.
Sort eligible lots by earliest safe expiry.
Skip lots expiring before the expected service or consumption window.
Skip lots from an incompatible storage or program restriction.
Allocate only the available quantity.
Record shortages rather than silently lowering the plan.
Propose substitutions from the same functional category when possible.
Do not substitute an allergen-conflicting product.
Do not imply nutritional equivalence without the configured attributes.
Route sensitive substitutions for approval.
Explain substitution reasons on the pick list.
Generate pick sequence from warehouse locations.
Keep cold and frozen picks near route loading time.
Use separate containers where segregation requires it.
Scan or manually confirm the internal lot reference.
Confirm picked quantity and condition.
Record short picks and return to allocation.
Do not pick from a lot that changed to hold after planning.
Pause packing when a recall affects a selected item.
Perform packing confirmation against the household or agency alias.
Use dual control for high-risk, restricted, or corrected packages.
Confirm package count, labels, and storage zones.
Avoid labels with unnecessary household details.
Stage packages in controlled service-date order.
Record staging temperatures for cold products.
Sign off the package before handoff.
At service, confirm the intended recipient using privacy-safe procedure.
Record delivered quantities and any refused items.
Return refused or undelivered food through a documented recovery.
Do not restock food unless custody and temperature are established.
Record corrections as new transactions rather than deleting history.
Review allocation fill rate and substitution rate.
Investigate disparities that cannot be explained by documented need.

## Expiry, hold, quarantine, and recall

Review expiry alerts at the start of each operating day.
Prioritize safe near-expiry stock for appropriate programs.
Do not distribute food after its safety date.
Distinguish a quality date from a safety date according to policy.
Record authorized date interpretation outside free-form guesswork.
Place questionable stock on hold while assessing it.
A hold blocks distribution without deciding final disposition.
Quarantine requires physical and system separation.
Record who initiated the hold and why.
Record every affected lot explicitly.
Do not release a hold without authorized rationale.
Record assessor, assessment time, and disposition.
Use disposal, return, or release according to policy.
Start a recall case from a manufacturer, vendor, regulator, or internal notice.
Record the notice reference and classification.
Capture the product identifiers exactly as received.
Map external identifiers to internal items and lots.
When scope is uncertain, use a conservative hold.
Stop allocation, picking, transfer, and distribution immediately.
Identify quantity on hand.
Identify quantity already distributed.
Identify quantity transferred to partners.
Identify quantity on mobile routes.
Identify quantity disposed before the notice.
Apply recalled status to affected lots.
Physically label and isolate affected stock.
Create contact tasks for every affected recipient class.
Use masked destination information in the workflow.
Use the recipient's recorded communication language.
Use an approved recall notice template.
Provide clear identification and isolation instructions.
Do not ask a household to consume or test questionable food.
Record each notification attempt.
Record confirmation only when the recipient demonstrates receipt.
Escalate unreachable high-risk recipients.
Coordinate partner agency downstream contacts.
Track recovered quantity separately from quarantined on-hand quantity.
Assess recovered product custody before disposition.
Calculate contact effectiveness.
Keep recall open while required contacts remain pending.
Reconcile on-hand, distributed, recovered, returned, and disposed quantities.
Obtain closure approval from the food-safety lead.
Record closure rationale and unresolved risk.
Review the recall response for process improvements.
Preserve traceability records for the required retention period.

## Temperature monitoring and excursion response

Define validated safe ranges by storage zone and product policy.
Use Celsius or Fahrenheit consistently and display the unit.
Record device identifier with production readings.
Maintain calibration metadata for each device.
Take readings at the frequency required by policy.
Record manual checks even when automated monitoring exists.
Investigate missing readings rather than assuming normal temperature.
Start an excursion when observed temperature is outside the safe range.
Start an excursion when device reliability is uncertain.
Estimate the earliest credible start from the last known safe reading.
Record detection time and detector alias.
Record minimum and maximum observed temperatures.
Record the affected cooler, freezer, vehicle, receipt, or transfer.
Identify every potentially affected lot.
Place affected lots on hold immediately.
Prevent allocation and movement except controlled quarantine transfer.
Close doors and reduce heat gain when safe.
Move product to validated backup storage when authorized.
Use insulated containers with monitored coolant when appropriate.
Do not infer product safety from air temperature alone.
Consider product temperature, duration, packaging, and food type.
Obtain an authorized food-safety assessment.
Record the evidence and policy used for disposition.
Release only with assessor, time, and rationale.
Destroy or return food when safety cannot be established.
Record waste and financial impact.
Open a maintenance work order for equipment failure.
Check whether preventive maintenance was overdue.
Check alarm delivery and acknowledgment timing.
Check backup power and alternate storage readiness.
For route excursions, stop affected delivery.
Recover packages with custody and return temperature.
Notify recipients if potentially unsafe food was delivered.
Escalate to recall workflow when distribution occurred.
For partner transfers, coordinate the partner's hold.
Record partner acknowledgment and disposition.
Review excursion duration and response latency.
Create corrective actions for repeat failure patterns.
Do not edit the original reading to close an excursion.

## Household intake and privacy

Explain the service purpose before collecting information.
Collect only data required for service or program compliance.
Use a fictional-safe alias in demonstrations.
Do not store government identifiers in this demo.
Do not store full dates of birth when age bands suffice.
Record preferred name separately from household case number when policy allows.
Record preferred language and communication method.
Offer a qualified interpreter rather than relying on a child.
Record accessibility accommodations with consent.
Avoid diagnoses when a functional accommodation is sufficient.
Record dietary preferences separately from medical allergens.
Confirm allergen information at each relevant service touchpoint.
Explain how information will be used.
Record consent version, date, and scope.
Record communication permission separately by channel.
Honor declined optional consent without reducing eligible service.
Explain mandatory reporting or legal limits accurately.
Check for likely duplicate households.
Use normalized address or contact signals only under approved policy.
Never merge records solely on a name match.
Review household composition and service history.
Document why records are distinct or should merge.
Preserve a merge audit trail.
Assess eligibility under the selected program.
Record the policy version used.
Record evidence type metadata without uploading sensitive documents here.
Record reviewer and decision time.
Explain adverse decisions in plain language.
Provide appeal or correction steps.
Set recertification due date from policy.
Create reminders without exposing eligibility details in message previews.
Track document status as pending, verified, rejected, or expired.
Record rejection reason and acceptable correction.
Do not backdate verification.
Record household goals only when relevant and voluntary.
Assign a goal owner and follow-up date.
Record referrals with consent.
Track whether the recipient accepted the referral.
Use case notes for factual service coordination.
Separate observation from allegation.
Avoid stigmatizing or speculative language.
Restrict sensitive case notes.
Apply retention and deletion policy.
Use legal hold to suspend ordinary deletion only when authorized.
Review access history for suspected privacy incidents.

## Eligibility and recertification

Select the correct program before evaluating eligibility.
Confirm the service area and residency rule when applicable.
Confirm household size using the program definition.
Confirm income period and allowed deductions.
Do not reuse an old income amount without confirming it remains current.
Record categorical eligibility where policy recognizes it.
Record evidence type and verification status.
Do not store unneeded account or benefit numbers.
Calculate the policy threshold from the effective table.
Record the effective policy date.
Handle borderline calculations with a second review.
Record approved, pending, denied, or suspended status.
Use pending when correctable evidence is outstanding.
Do not treat pending evidence as fraud.
Provide a deadline that allows a reasonable response.
Offer accessible and translated notices.
State the decision and factual basis.
State what evidence can correct the issue.
State the right and deadline to appeal.
Record the notice template version.
Record delivery status without claiming actual email or SMS delivery.
Set eligibility start and end dates.
Prevent service outside approved dates unless policy allows provisional service.
Apply emergency-service rules consistently.
Document overrides with reason and approver.
Separate eligibility review from override approval.
Schedule recertification before eligibility ends.
Use reminder cadence that respects communication preferences.
Review changed household composition.
Review changed income or categorical status.
Review expiring documents.
Preserve prior decision history.
Do not overwrite the old policy version.
Record a new decision event.
Handle an appeal through an independent reviewer.
Do not assign the original decision maker as the only appeal reviewer.
Record appeal evidence and outcome.
Restore service dates correctly when an appeal succeeds.
Report eligibility metrics using suppressed groups.
Do not publish small demographic cells.

## Appointment capacity and queue management

Define service sites and operating hours.
Define appointment duration by service type.
Define staff, dock, room, and parking constraints.
Define accessible slot inventory where needed.
Reserve capacity for urgent or walk-in policy.
Generate slots only inside operating hours.
Apply holiday and emergency exceptions.
Do not create overlapping closures and open exceptions without review.
Set maximum households per slot.
Set maximum people or vehicle arrivals where relevant.
Account for language and accessibility support capacity.
Account for cold-order staging capacity.
Account for volunteer credential coverage.
Offer eligible slots in the household's preferred channel.
Avoid revealing another household's appointment information.
Record booking source.
Confirm service type, site, date, and arrival instructions.
Confirm accessibility accommodations.
Confirm interpreter request.
Record transportation or delivery need.
Apply frequency limits before booking.
Allow an authorized override with reason.
Send or simulate a plain-language reminder.
Avoid sensitive eligibility details in reminders.
Support rescheduling without creating duplicate active appointments.
Cancel the old slot when rescheduling succeeds.
Return released capacity to the slot.
Record cancellation reason at an appropriate level.
Use a waitlist when the desired slot is full.
Order the waitlist by documented policy.
Do not prioritize based on protected characteristics unless an authorized equity policy requires it.
Offer released slots with a response deadline.
Move expired offers to the next waitlisted household.
At check-in, record arrival time and queue state.
Provide an accessible check-in alternative.
Do not call sensitive household details in a public waiting area.
Track service start and completion.
Record no-show only after the policy threshold.
Attempt contact only with permission.
Apply no-show policy with hardship exceptions.
Do not automatically deny service based on repeated no-shows.
Review transportation and access barriers.
Track wait time by site and service type.
Assess wait-time disparities with minimum cell suppression.
Adjust staffing and slot templates based on recurring demand.

## Distribution packing and sign-off

Confirm the distribution plan is approved.
Confirm assigned inventory remains available.
Regenerate allocation after a material inventory change.
Print or display the current pick-list version.
Invalidate superseded pick lists.
Assign picker and packer roles.
Use a second checker when required.
Pick by location sequence to reduce handling.
Verify item, lot, and quantity.
Inspect package condition.
Record short pick immediately.
Do not silently replace a short item.
Request a substitution from allowed categories.
Check dietary and allergen constraints.
Check program item limits.
Check household preference where choice is available.
Record who approved a controlled substitution.
Update nutrition totals after substitution.
Keep cold products in controlled storage until staging.
Record cold staging time.
Pack heavy items at a safe level.
Use manageable package weights for mobility needs.
Use tamper evidence where policy requires.
Label with a case alias or route stop code.
Do not place diagnoses or eligibility labels on packages.
Count completed packages.
Reconcile planned, picked, packed, and staged counts.
Resolve discrepancies before sign-off.
Record packer alias.
Record checker alias.
Prevent one person from filling both roles when dual control is required.
Record sign-off time.
Transfer custody to service or route staff.
Record returned packages.
Inspect return condition and temperature.
Restock only when policy permits.
Quarantine uncertain returns.
Correct a completed distribution with a linked correction event.
Do not delete the original distribution.
Explain quantity and reason.
Review fill rate, substitutions, and waste.
Use findings to improve procurement and menu planning.

## Mobile route planning

Confirm the route service date and program.
Select a vehicle with adequate weight and volume capacity.
Confirm refrigeration or frozen capability when required.
Confirm vehicle inspection and maintenance status.
Confirm driver qualification and license metadata.
Confirm driver shift and hour limits.
Assign a dispatcher distinct from route approver.
Use location aliases rather than precise addresses in shared views.
Sequence stops using service windows and safe driving assumptions.
Include realistic travel and service time.
Include loading, breaks, fueling, and return time.
Check maximum stops.
Check package count and total weight.
Check cold storage capacity.
Check accessibility delivery instructions.
Check contact permission and instruction.
Do not put protected case details on the manifest.
Approve the route before loading.
Generate a manifest by package and storage zone.
Load in reverse delivery order when safe and practical.
Keep cold products in validated containers.
Record departure temperature.
Record vehicle and seal checks.
Mark route dispatched only after custody transfer.
Update stop state as en route, arrived, delivered, or failed.
Do not mark delivered before proof is captured.
For proof, record recipient alias and role.
Record package count and seal condition.
Confirm cold-chain condition.
Use typed alias, staff attestation, or partner code under policy.
Avoid photographs containing people or homes in this demo.
Record exceptions and notes.
For failed delivery, select a factual reason.
Attempt contact only when permitted.
Never leave food where policy or safety prohibits it.
Recover undelivered food.
Record return time and temperature.
Choose restock, quarantine, disposal, or pending disposition.
Reschedule only with contact permission and confirmed capacity.
Offer an alternate site when appropriate.
Escalate repeated delivery barriers to case management.
Reconcile route packages at return.
Close temperature records.
Close fuel, mileage, and vehicle exceptions.
Review on-time performance and failed-delivery causes.

## Partner agency allocation and ordering

Maintain a current partner agreement.
Record service areas, programs, capacity, and storage zones.
Record language and accessibility capabilities.
Track food-safety, civil-rights, and reporting requirements.
Record document metadata rather than sensitive source files.
Review expiring compliance before accepting an order.
Block ordering when a required compliance item is missing.
Allow an authorized temporary exception with expiry and rationale.
Publish a catalog containing currently available items.
Show item unit, pack size, storage zone, and program restriction.
Prevent orders above partner storage capacity.
Prevent cold orders for partners without validated cold storage.
Apply order lead time.
Apply permitted delivery days.
Record requested quantities separately from allocated quantities.
Reserve an organization-wide buffer before allocation.
Choose a documented allocation method.
Use equal share only when equal treatment matches policy.
Use household capacity when service scale is relevant.
Use priority score only with transparent factors.
Avoid hidden geographic or demographic proxies.
Record each recommendation and reason.
Permit human reduction with reason.
Do not silently increase above fair recommendation.
Approve allocation independently.
Create a transfer or delivery record.
Use lot-level traceability for shipped food.
Record partner receipt and discrepancies.
Resolve shortage, damage, and temperature exceptions.
Reconcile ordered, allocated, shipped, accepted, and returned quantities.
Collect monthly household, people, pounds, visits, inventory, and waste data.
Validate internal relationships in the report.
Check distributions are plausible relative to people and households.
Review unusually high waste.
Review missing demographic data without coercing disclosure.
Suppress small public-report cells.
Provide report correction feedback.
Approve the monthly report.
Use partner outcomes in grant reporting only after validation.
Review partner allocation disparities.
Document capacity or need factors that explain differences.

## Volunteer onboarding and credential control

Use a fictional applicant profile in demonstrations.
Describe role expectations and physical requirements.
Offer reasonable accommodations.
Collect only application data needed for placement.
Record availability and preferred sites.
Record skills as self-reported until verified.
Separate background-check metadata from source reports.
Do not store government identifiers or screening reports here.
Record check status, date, provider reference, and reviewer.
Apply screening policy consistently by role.
Provide a review path for disputed screening results.
Complete orientation before independent assignment.
Complete privacy training before household-data access.
Complete food-safety training before food-handling roles.
Complete driver qualification before route assignment.
Complete equipment training before powered-equipment operation.
Record certification issue and expiration dates.
Assign a credential verifier.
Do not allow volunteers to verify their own credentials.
Track restrictions and accommodations.
Generate shift requirements by skill and credential.
Match availability.
Check site preference when possible.
Check overlapping shifts.
Check maximum weekly hours.
Check required rest.
Block expired credentials.
Place excess qualified volunteers on a transparent waitlist.
Confirm the shift assignment.
At check-in, record actual start.
Use an accessible alternative to kiosk check-in.
Record breaks.
Record actual end.
Flag time outside scheduled bounds.
Require a reason for manual correction.
Require supervisor approval.
Prevent volunteers from approving their own time.
Reconcile time with shift attendance.
Use approved time for recognition.
Do not rank volunteers solely by hours.
Recognize reliability, skills, leadership, and service quality.
Provide a way to decline public recognition.
Record incidents and injuries through case resolution.
Pause assignments when safety or credential review requires it.
Offboard promptly when service ends.
Remove role access and future shifts.
Retain required service-hour records according to policy.

## Grants and restricted budgets

Create a grant prospect with funder, focus, amount, and deadline.
Confirm the opportunity aligns with mission and capacity.
Record application owner and finance reviewer.
Record required match and indirect-cost rules.
Review data commitments before promising outcomes.
Use measurable outcomes with defined sources.
Avoid promising demographic data that cannot be collected ethically.
Submit only after authorized review.
Record submission receipt metadata.
Create an agreement from an awarded application.
Record start, end, award, match, and reporting schedule.
Create a restricted fund for the award.
Record allowed and prohibited cost categories.
Record program and geography restrictions.
Record indirect rate.
Create a program budget by category and period.
Check total budget against award.
Reserve match sources without double counting.
Enter expenses with date, amount, vendor, category, program, and purpose.
Allocate shared expenses using a documented method.
Do not allocate beyond one hundred percent.
Check expense date falls in grant period.
Check category is allowed.
Check available restricted balance.
Route exceptions to finance and program owners.
Require independent expense approval.
Reconcile expenses to accounting metadata.
Do not treat PantryLink as the system of record for payment.
Track output and outcome milestones.
Define target, unit, due date, owner, and evidence reference.
Record actual values from approved KPI snapshots.
Explain material target variance.
Track risks and mitigation.
Prepare reports from validated expenses and outcomes.
Separate report preparation and approval.
Reconcile restricted spending before submission.
Record submission receipt.
Track funder questions and corrections.
Close the grant only after final financial and program reconciliation.
Record disposition of remaining restricted funds.
Retain supporting metadata for the required period.

## Facilities and preventive maintenance

Create an asset record with a stable asset code.
Record asset type, location, service state, and owner.
Record manufacturer and model metadata when useful.
Do not store credentials for connected devices.
Create preventive plans based on manufacturer guidance and policy.
Use calendar, meter, mileage, hours, or cycle intervals.
Set the next due date or meter threshold.
Build a checklist with specific observable steps.
Mark safety-critical steps.
Define numeric minimum and maximum where applicable.
Assign a qualified technician role.
Review plans due at shift opening.
Lock out an asset that cannot operate safely.
Record maintenance start and completion.
Complete every required checklist item.
Record actual numeric measurements.
Do not mark a failed check as passed because repair is planned.
Create work orders for failed items.
Keep the asset out of service for unresolved safety failures.
Record parts, labor, vendor, and downtime metadata.
Use an independent verifier for return to service.
Confirm guards, alarms, and emergency stops.
Confirm sanitation after maintenance near food.
Update last completion and next due.
Track repeated failure by asset.
Compare downtime with service capacity impact.
Plan replacement when repair risk becomes unacceptable.
Maintain emergency service contacts outside this public demo.
For cooler and freezer assets, link temperature excursions.
For vehicles, link route failures and mileage maintenance.
For scales, link calibration and receiving impact.
For generators, test under load.
For accessibility equipment, test safe operation.
Review overdue maintenance with leadership.
Do not defer safety work solely to preserve service capacity.
Activate continuity alternatives when a critical asset is unavailable.

## Incident and complaint casework

Create a case as soon as immediate safety is controlled.
Use the correct case kind.
Record occurrence and report times separately.
Use a privacy-safe reporter alias.
Support anonymous reporting.
Do not promise follow-up to an anonymous reporter without a channel.
Record contact permission and preference.
Record preferred language.
Offer a qualified interpreter.
Record site, route, or program context.
Write a factual narrative.
Avoid conclusions before investigation.
Record immediate actions.
Assign a trained team.
Restrict privacy, harassment, discrimination, and legal-hold cases.
Calculate triage severity.
Escalate food safety, injury, vehicle, privacy, and discrimination cases.
Assess external reporting obligations.
Do not mark an external notice sent unless authorized personnel sent it.
Identify complainant, subject, witnesses, responders, and support people by alias.
Plan safeguarding for minors.
Record interview status and accommodations.
Check investigator conflicts.
Create investigation tasks with owners and deadlines.
Mark tasks required for closure.
Collect evidence references.
Start chain of custody with collection.
Record every transfer, review, seal, return, or disposal.
Use integrity hash metadata for external evidence.
Apply retention and access level.
Write findings that state what evidence supports.
Use substantiated, partially substantiated, unsubstantiated, or inconclusive.
Do not describe unsubstantiated as false.
Identify contributing factors and root cause.
Approve findings independently.
Create corrective action for each material finding.
Prefer controls that change the process over reminders alone.
Define an objective success measure.
Assign owner and deadline.
Record completion evidence.
Verify effectiveness independently.
Replace ineffective actions.
Offer a service remedy where appropriate.
Do not condition investigation on acceptance of a remedy.
Communicate status according to consent and preference.
Use translated templates and interpreter workflow.
Communicate outcome and appeal process.
Close only after required tasks, findings, and actions pass.
Use a closer independent from the lead investigator.
Monitor case age and overdue work.
Review trends without exposing small or sensitive groups.

## Communications and multilingual notices

Use an approved template for recurring operational notices.
Identify template purpose and owner.
Record language and version.
Use plain language.
Avoid acronyms without explanation.
Keep sentences short enough for translation quality.
Use respectful, person-centered wording.
Do not include unnecessary eligibility details.
Do not include diagnoses.
Do not include exact household composition in message previews.
Use merge fields only from approved data.
Provide fallback text for missing optional fields.
Validate every required merge field.
Preview messages before scheduling.
Choose an audience from explicit service criteria.
Apply communication permission by channel.
Apply opt-out preference.
Apply quiet hours.
Apply language preference.
Exclude deceased, inactive, or merged records as policy requires.
Suppress duplicates.
Do not infer language from name or geography.
Use qualified translation.
Record translator or reviewer role.
Back-translate high-risk safety and eligibility notices when policy requires.
Test links and phone instructions.
Provide an accessible text alternative.
Avoid conveying meaning by color alone.
Use descriptive headings.
For recall notices, identify product and action first.
For eligibility notices, identify decision, reason, correction, and appeal.
For appointments, identify site alias, date, time, and access instructions.
For closures, identify alternative service options.
For incidents, avoid disclosing investigation details beyond need.
Simulate delivery status honestly.
The local demo does not send email or text.
Record queued, simulated-delivered, failed, or suppressed state.
Do not represent simulated delivery as recipient confirmation.
Track confirmed receipt separately.
Retry only under approved policy.
Investigate repeated delivery failure.
Provide non-digital alternatives.
Review campaign reach and suppression.
Use minimum cell sizes in language reporting.
Retire outdated templates.
Preserve the version used for a decision.

## Permissions and separation of duties

Define roles by job responsibility rather than individual person.
Give each role a clear owner.
Review roles on a fixed schedule.
Deactivate unused roles.
Grant only required resources and actions.
Use assigned, site, program, or organization scope.
Hide sensitive fields by default.
Use masking when full values are unnecessary.
Require privacy training for visible household data.
Require credentials for specialized operational actions.
Require site assignment for site-scoped records.
Require program assignment for program-scoped records.
Use operating-hour conditions where appropriate.
Use step-up confirmation for exports, restore, and privileged settings.
Make backup and restore privileged.
Make settings changes privileged.
Separate access request and approval.
Require a specific business justification.
Require a ticket reference.
Use start and end dates for temporary access.
Limit maximum assignment duration.
Define incompatible roles.
Do not combine procurement request and invoice approval where prohibited.
Do not combine case investigation and final closure where prohibited.
Do not combine time entry and time approval for the same record.
Do not combine report preparation and publication approval.
Do not combine backup creation and destructive restore approval.
Review current assignments.
Remove inactive users.
Remove expired temporary assignments.
Identify users with no recent activity.
Identify missing or expired training.
Identify revoked credentials.
Review organization-wide scope carefully.
Review export rights separately from view rights.
Log privileged actions.
Review denied access patterns.
Investigate unusual bulk views or exports.
Use independent approval for high-value transactions.
Require two approvals above defined thresholds.
Record decision reasons.
Do not share accounts.
Do not store passwords or tokens in the repository.
This local demo has illustrative roles, not production authentication.

## Analytics and equitable allocation

Define each KPI before calculating it.
Use a stable uppercase code.
Describe the business question.
Identify dataset, measure, field, and filters.
Define numerator.
Define denominator for rates and percentages.
Define unit.
Define whether higher or lower is better.
Set target and warning threshold.
Assign an owner.
Set refresh frequency.
Set minimum cell size.
Validate period boundaries.
Record calculation time.
Record source row count.
Do not calculate a rate with zero denominator.
Suppress values below the minimum cell size.
Do not retain a display value on suppressed results.
Version the methodology.
Record data quality issues.
Separate snapshot preparation and publication approval.
For inventory, monitor expiry, waste, fill rate, and FEFO adherence.
For services, monitor households, people, visits, wait time, and completion.
For nutrition, monitor category coverage and dietary match.
For volunteers, monitor qualified fill, retention, time approval, and incidents.
For partners, monitor compliance, allocation, acceptance, and reporting.
For grants, monitor budget utilization, output, outcome, and report timeliness.
For safety, monitor response, closure age, recurrence, and action effectiveness.
For continuity, monitor drill score, open actions, and recovery objectives.
Assess equity using a documented dimension.
Calculate pounds per person only with meaningful people counts.
Calculate visits per household only with meaningful household counts.
Calculate unmet request rate.
Suppress small groups.
Compare visible groups using a disparity ratio.
Treat a ratio as a signal, not proof of unfairness.
Investigate need, access, service model, and data quality.
Do not rank protected groups as deserving or undeserving.
Use allocation policies with transparent factors.
Record reserve quantities.
Record recommendations and human adjustments.
Review geographic access and transportation barriers.
Review language and accessibility barriers.
Document remediation and remeasure.
Publish limitations alongside results.

## Backup, restore, and disaster continuity

Create a backup before risky configuration or import work.
Name the backup with date, purpose, and application version.
Do not put secrets in backup metadata.
Treat browser backup files as sensitive operational data.
Store backups only in an approved location.
Restrict backup access.
Encrypt production backups outside this demo.
Record backup creator and time.
Record record counts and schema version.
Calculate an integrity checksum in production workflows.
Test restoration on a non-production environment.
Do not discover an unusable backup during an emergency.
Document recovery point objective.
Document recovery time objective.
Define minimum service capability.
Identify critical datasets.
Identify critical equipment.
Identify alternate sites.
Identify alternate cold storage.
Identify alternate vehicles and drivers.
Identify paper or offline procedures.
Keep emergency contacts outside the repository.
Plan for utility outage.
Plan for network outage.
Plan for local device failure.
Plan for cold-storage failure.
Plan for vehicle failure.
Plan for building inaccessibility.
Plan for severe weather.
Plan for supplier interruption.
Plan for volunteer shortage.
Plan for privacy incident.
Run continuity drills.
Define measurable objectives.
Record participants and times.
Record met, partially met, not met, or not tested.
Create corrective actions for gaps.
Assign owners and due dates.
Verify completed actions.
For restore, inspect backup version.
Preview migration steps.
Validate record counts.
Require step-up confirmation.
Require independent approval.
Create a pre-restore backup.
Restore in a controlled maintenance window.
Run schema migration.
Validate referential relationships.
Validate inventory totals.
Validate open appointments and routes.
Validate permissions.
Record restore outcome.
Keep failed restore evidence.
Communicate service status in plain language.

## CSV import and export control

Start from an approved import template.
Identify the destination entity.
Select the correct delimiter and encoding.
Preserve the original file outside the demo when required.
Preview headers before mapping.
Map every required field.
Do not map one source column to conflicting destinations.
Normalize dates explicitly.
Normalize decimal and integer quantities.
Normalize booleans from a defined set.
Normalize units of measure.
Normalize status values.
Trim accidental whitespace.
Do not silently truncate meaningful text.
Validate required values.
Validate enum values.
Validate numeric ranges.
Validate date order.
Validate references to existing entities.
Detect duplicate rows within the file.
Detect likely duplicates against current records.
Use a stable external reference when available.
Review every blocking error.
Permit correction in preview where supported.
Revalidate after correction.
Do not import rows with blocking errors.
Decide whether valid rows can import when other rows fail.
Record the chosen partial-import policy.
Create an import batch identifier.
Record source filename without sensitive path.
Record row counts.
Record created, updated, skipped, and failed counts.
Record validation errors by row.
Do not include raw sensitive rows in broad audit views.
Support a rollback or corrective batch.
Do not delete unrelated records during rollback.
For exports, define purpose and audience.
Select the minimum fields.
Apply role and scope.
Apply masking.
Apply small-cell suppression.
Exclude secrets and internal notes.
Include export time and filter metadata.
Use a safe filename.
Inspect the export before sharing.
Record approval for sensitive exports.
Delete temporary exports according to policy.

## Form builder and response validation

Define one purpose for each form.
Assign a form owner.
Set effective version.
Do not edit a published version in place.
Create a new version for material changes.
Use stable field keys.
Use human-readable labels.
Provide instructions where errors are likely.
Choose text, number, date, select, multiselect, checkbox, or acknowledgment deliberately.
Mark required fields only when truly required.
Set sensible minimum and maximum lengths.
Set numeric minimum and maximum.
Define date boundaries.
Provide select choices with stable values.
Avoid choices that expose unnecessary sensitive detail.
Use conditional visibility sparingly.
Prevent circular visibility rules.
Ensure hidden required fields do not block submission.
Provide an accessible error summary.
Associate labels and errors with controls.
Support keyboard navigation.
Do not rely on placeholder text as a label.
Do not rely on color alone for error state.
Offer translated labels for supported languages.
Keep field order logical.
Group related fields with headings.
Use consent acknowledgment only with clear scope.
Record consent version and timestamp.
Validate on submission.
Preserve entered values after validation error.
Do not create duplicate submissions on retry.
Assign a response identifier.
Record form version with response.
Apply retention policy by form purpose.
Restrict sensitive responses.
Export only approved fields.
Test every conditional path.
Test minimum and maximum boundaries.
Test screen-reader names.
Test keyboard-only completion.
Retire forms no longer in use.

## Accessibility and keyboard workflow

Start with the skip link to reach main content.
Use the mobile menu button when navigation is collapsed.
Every icon-only button requires an accessible name.
Every form control requires a visible or programmatic label.
Every error should identify the field and correction.
Use headings in logical order.
Use landmark regions consistently.
Use native buttons for actions.
Use links for navigation.
Do not make a noninteractive element behave like a button.
Provide visible keyboard focus.
Keep focus inside a modal while open.
Return focus to the trigger after closing.
Announce loading states with a status role.
Announce critical errors with an alert role.
Do not move focus unexpectedly during data refresh.
Ensure tables have column headers.
Provide a mobile alternative when a wide table cannot fit.
Use plain text with badges, not badge color alone.
Ensure contrast meets the chosen accessibility standard.
Support browser zoom.
Avoid fixed heights that clip enlarged text.
Respect reduced-motion preference.
Use date formats that are understandable with context.
Do not encode status only in an icon.
Provide text for charts and progress indicators.
Use language attributes in translated notices.
Provide interpreter workflow for live services.
Record functional accommodation rather than unnecessary diagnosis.
Offer quiet waiting, step-free access, seating, and communication support where available.
Include accessibility in route and appointment planning.
Include manageable package weight.
Test all routes with keyboard only.
Test at narrow viewport.
Test at two hundred percent zoom.
Test with a screen-reader smoke pass.
Record accessibility defects as owned work.
Do not defer a service-blocking access defect without an alternative.

## Shift closing procedure

Stop new receiving at the documented cutoff.
Complete or hand off open donation appointments.
Reconcile accepted and rejected donation quantities.
Close purchase-order receipts.
Review invoice variances created during the shift.
Reconcile inventory movements.
Review negative or impossible quantities.
Complete staged cycle counts.
Review unresolved count variances.
Move damaged food to hold or disposal workflow.
Review lots left in receiving locations.
Move cold products to validated storage.
Confirm cooler and freezer readings.
Review open temperature excursions.
Confirm every excursion has affected lots on hold.
Review active recalls and pending contacts.
Reconcile distribution packages.
Review returned packages.
Confirm safe restock or quarantine disposition.
Close completed appointments.
Review checked-in households without completion.
Record no-show only under policy.
Reschedule or hand off waitlist offers.
Reconcile mobile route manifests.
Review failed deliveries and recovered food.
Close route temperature records.
Review vehicle issues.
Reconcile partner transfers and receipts.
Review volunteer check-outs.
Submit time exceptions.
Approve time only through an independent supervisor.
Record injuries, incidents, and complaints.
Escalate critical open cases.
Review overdue investigation tasks.
Review due corrective actions.
Record facility lockout status.
Confirm critical equipment state.
Review continuity changes for the next shift.
Record an end-of-shift handoff.
Use references to structured records rather than duplicating sensitive details.
Identify each unresolved issue, owner, deadline, and next action.
Confirm local data is saved before closing the browser.
Create an approved backup when required.
Sign out or secure the workstation in a production environment.

## Supervisor daily review

Review opening and closing handoffs.
Review unresolved food-safety holds.
Review active recalls.
Review excursions awaiting disposition.
Review lots expiring within the operational threshold.
Review disposal and waste.
Review material cycle-count adjustments.
Review overdue purchase orders.
Review invoice match exceptions.
Review donation receiving rejection patterns.
Review service capacity and waitlist pressure.
Review household eligibility decisions requiring second review.
Review recertifications due soon.
Review appeal deadlines.
Review distribution fill and substitution rates.
Review failed delivery recoveries.
Review partner compliance blocks.
Review partner allocation adjustments.
Review volunteer credential exceptions.
Review time corrections.
Review incidents and complaints by severity.
Review critical response time.
Review overdue case tasks.
Review ineffective corrective actions.
Review facility lockouts.
Review overdue preventive maintenance.
Review grant deadlines.
Review restricted-budget exceptions.
Review communication failures.
Review access requests and temporary assignments.
Review denied or unusual access.
Review analytics data quality issues.
Review suppressed metrics before publication.
Approve only work outside the supervisor's own initiation.
Record decisions and rationale.
Assign improvements with owners and dates.
Escalate unresolved critical risk.

## Monthly governance review

Review role definitions.
Review role owners.
Review privileged roles.
Review incompatible role assignments.
Review temporary access expiration.
Review privacy training expiration.
Review export rights.
Review backup and restore rights.
Review audit exceptions.
Review household retention due.
Review legal holds.
Review consent template versions.
Review eligibility policy versions.
Review communication template versions.
Review form versions.
Review import failures.
Review duplicate resolution patterns.
Review inventory accuracy.
Review FEFO adherence.
Review waste by category and cause.
Review recall drill readiness.
Review temperature excursion recurrence.
Review preventive maintenance completion.
Review service capacity utilization.
Review no-show and rescheduling patterns.
Review wait-time equity.
Review dietary and allergen match.
Review nutrition category coverage.
Review mobile route success.
Review delivery failure barriers.
Review partner compliance.
Review partner reporting quality.
Review allocation equity.
Review volunteer credential compliance.
Review volunteer retention and safe hours.
Review grant outcome progress.
Review restricted spending.
Review incident recurrence.
Review complaint remedy and appeal outcomes.
Review corrective action effectiveness.
Review continuity drill actions.
Review recovery objectives.
Approve methodology changes.
Publish only independently reviewed reports.
Record governance decisions.

## Demonstration reset and safe submission

Finish any screenshots before resetting demo data.
Export only fictional-safe records if an export is required.
Inspect exports for direct identifiers.
Use the reset action to restore fictional seed records.
Reload the application and verify the dashboard.
Run the secret and PII pattern scan.
Investigate every reported match.
Confirm no environment file with credentials exists.
Confirm no API key, password, token, or private key exists.
Confirm sample email domains are reserved examples.
Confirm phone numbers are fictional.
Confirm organization and person names are fictional.
Run lint.
Run TypeScript checking.
Run all unit tests.
Run the production build.
Run the dependency audit.
Run repository verification.
Run the substantive line counter.
Confirm sample data remains under the required share.
Run the local production preview.
Smoke-test every routed page.
Test desktop navigation.
Test narrow navigation.
Test keyboard focus.
Test representative form interactions.
Test empty and error states.
Confirm no browser console errors.
Confirm lazy-loaded route chunks resolve.
Confirm the configured Git remote contains no embedded credentials.
Confirm commit identity uses the fictional-safe email.
Inspect commit messages for prohibited attribution trailers.
Confirm the working tree is clean.
Generate the archive only after all gates pass.
Confirm the archive includes `.git`.
Confirm the archive excludes `node_modules`.
Confirm the archive excludes `dist` and coverage.
Confirm the archive excludes environment secrets.
Inspect archive file count and size.
Do not push to GitHub until independently verified.
