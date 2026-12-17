# HIMS · Private clinic pilot

This is an upgrade in the existing HIMS project. The public recruiter demo still uses its original entry point and database. This is a **loopback-only prototype for fictional data**. Do not publish it, put real records in it, or use it for real clinical decisions, billing, or discharge. Do not reuse the public demo logins.

## Windows quick start

1. Extract the source ZIP, open the extracted HIMS folder in VS Code, and open its terminal. Use Node.js 22.13 or later.
2. Run npm run clinic:setup once. It prints a randomly generated local Admin password. Keep it private.
3. Run npm run clinic:start and open http://127.0.0.1:4000 in your browser.
4. Sign in with the setup account. Create separate Reception, Doctor and Billing test accounts with different passwords. Switch roles by signing out and back in; separate browser profiles also work.
5. With Reception, register a fictional patient and book a Doctor appointment. The assigned Doctor records a fictional consultation. Reception then allocates a bed. Billing creates an itemised invoice linked to the admission and records one or more mock payments. Invoices and receipt references appear under the Billing role. The same Doctor finalises discharge, releasing the bed. Any unpaid balance remains open in Billing. Admin can view the audit history but cannot see clinical notes.
6. Run npm run test:all to check both the original demo and private pilot.

## What was verified

- Unauthenticated requests and mismatched browser origins are rejected.
- Accounts receive different screens and server permissions. The Doctor sees only assigned appointments and admissions. Billing receives a limited patient list and no clinical notes or discharge summary. Disabling a user invalidates their sessions.
- Each clinic runs in a separate instance using a separate SQLite file. The test uses two clinic databases and shows that a session from one does not authenticate in the other, even using the same email in both. The app checks that the database identifies the configured clinic. Never configure two clients to share an instance or database file.
- Duplicate bed allocation, duplicate appointment slots and overpayment are blocked. Each invoice total is calculated from validated quantities and unit prices. Partial payments preserve the balance and generate separate receipt references. The assigned doctor can record discharge and release the bed while an unpaid balance remains, without clearing the invoice. Audit events record account, event, time and record references without copying the clinical note.
- A synthetic SQLite backup was restored to a separate file and the test patient remained available. This does not establish an operational backup schedule or a recovery time.

## Before any real-patient deployment

This is not sale-ready or certified. It is not an EHR or a production hospital information system. External network access is blocked by design. Payment recording and receipt references are a mock ledger, not a payment gateway or statutory invoice system. It does not include production identity lifecycle, SSO/MFA, prescription handling, statutory tax invoices, printable signed receipts, clinically validated discharge instructions, inventory, or national interoperability. The private pilot deliberately keeps clinical discharge and financial settlement separate; confirm actual workflows and permissions with the clinic before rollout.

A first-client pilot needs a clinic-approved workflow and permissions matrix; a private deployment with HTTPS and encrypted storage/backups and managed keys; MFA and secure account recovery; a tamper-resistant audit stream and alerting; tested recovery on the chosen host; data retention, access and deletion processes; support and incident response; and a security/privacy review independent of this prototype. Verify applicable requirements for the client and deployment before accepting any real records. Use only synthetic records for demos or sharing.

Official reference for a privacy review in India: [Digital Personal Data Protection Rules, 2025](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf#page=24). The Gazette sets different commencement dates; this software does not make a compliance claim.

## Readable patient numbers

Reception sees a clinic-local number such as HIMS-0001 in the patient list. Reception and Billing also see it beside the name in patient dropdowns, including for two people with the same name. The original UUID still connects appointments, admissions and invoices. On restart, the upgrade assigns numbers to existing patients automatically. Numbers are unique within a clinic, not across different clinic databases.

When updating an existing installation, stop the server first, back up the local data folder, replace only the clinic files in the patch, and restart from the same project folder. Do not run clinic:setup again or replace the database.

## Prescription and bill PDF update

Apply the supplied standalone HIMS-Update-Prescription-Billing.cjs from your existing HIMS project terminal after stopping the server and backing up the local data folder. It checks the earlier patient-number patch's file fingerprints, saves a code backup and updates only the clinic source files. It does not read, write or upload the data folder. No ZIP extraction, new project, dependency installation or new setup is needed. Restart with npm run clinic:start.

In Doctor, open **Prescriptions** after completing an assigned consultation. Start a draft, enter clearly fictional medication fields, save, then finalise. A finalized version cannot be edited; **Start a correction** creates a new draft and retains the older version. Use **View / Print / Save PDF**, then **Print / Save PDF** on the print page and choose **Save as PDF** in the browser dialog. The PDF is a fictional training document, not a signed or valid clinical prescription. The feature does not suggest medications or doses.

In Billing, open **View bill / Save PDF** beside an invoice. The print page has the invoice and patient numbers, date, itemised charges, total, receipts, paid amount and outstanding balance. It excludes phone numbers and clinical notes. Save it via the browser's PDF option; the app sends nothing to third parties. This is a demo invoice, not a statutory tax invoice.
