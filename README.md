# HIMS · Clinic Upgrade

Three views of the same project, each deliberately separate:

| Version | Where to open | What it is for |
| --- | --- | --- |
| Public client showcase | [Open the interactive client demo](https://hims-clinic-showcase.thrivingchair256.chatgpt.site) | Try the four staff roles and sample documents without logging in. Changes stay in your browser. |
| Local clinic pilot | [Setup and Windows run steps](clinic/README.md) | Individual staff logins, SQLite, appointments and bed allocation, prescriptions with version history, itemised billing and printable documents. |
| CodeShape submission | [Original source snapshot](https://github.com/Aryankumar486/hims-review-demo/tree/codeshape-submission) | Original recruiter demo, not changed by this branch. |

**Fictional data only.** Neither the public showcase nor the local pilot is intended for production patient care. Never commit a clinic database, staff credentials or backup copies.

Run the original demo and clinic tests with `npm run test:all`. To build or test the public showcase, see [showcase/README.md](showcase/README.md).

## Original CodeShape instructions

A fictional hospital training demo for the CodeShape Round 1 technical assignment. Do not use real patient data or make clinical decisions with this application.

## Reviewer walkthrough

1. Sign in as **Reception**. Register a fictional patient and note the generated UHID. Search by name or UHID.
2. Open the patient and book a doctor and time in IST. Try the same doctor and time with a second patient; it should be rejected.
3. Sign in as **Admin** and record a consultation. The visit becomes Completed.
4. Admit the patient and choose an available bed. It becomes Occupied.
5. Add Room / Bed and Consultation charges. Attempt discharge before payment as Admin; the app blocks it.
6. Record payment, finalise discharge as Admin, and confirm that the admission says Discharged and the bed is Available.

Admin can also manage doctors, record consultations, change non-occupied bed statuses and finalise discharge. Reception can register and update patients, book and check in appointments, admit patients, and add charges and payments. Demo account passwords are configured outside source control and shared separately with the reviewer. The account names are admin@hims.demo and reception@hims.demo.

## Run locally

Requires Node.js 22.13+ and no external packages. From a new checkout:

```sh
cp .env.example .env
# Set distinct HIMS_ADMIN_PASSWORD and HIMS_RECEPTION_PASSWORD in .env.
node --env-file=.env local.mjs
npm test
```

Open http://localhost:3000 in a browser. Windows users can copy .env.example using their file explorer. The app creates hims.sqlite on the first start. No patient records are preloaded; two fictional doctors and three beds appear on first login. Stop the app and back up or delete that local database to reset all demo records. Never commit your .env or database file.

## Architecture and schema

- Responsive HTML/CSS/JavaScript UI with an authenticated JSON API on the same origin.
- A SQLite-backed local adapter and a compatible D1 Worker target. drizzle/0001.sql defines the durable demo workspace and expiring sessions. The workspace uses one versioned JSON document for patients, doctors, appointments, consultations, beds, admissions, itemised bills, payments and discharges. Records reference each other by IDs.
- Each change is saved with an optimistic revision check; validation runs again on concurrent changes. A single write holds admission and bed changes together. This keeps the demo small; a larger installation should normalise the model and add indexes, audit logs and targeted permissions.
- Passwords are verified with PBKDF2-SHA-256 and random salts; sessions use randomly generated tokens stored as SHA-256 hashes. Cookies use HttpOnly and SameSite Strict, plus Secure over HTTPS. The local server reads passwords from environment variables, while the Worker expects HIMS_ADMIN_HASH and HIMS_RECEPTION_HASH as secret bindings.
- Currency is represented in integer paise. Discount, tax, real payments, external messaging, a separate Doctor account, and clinical workflows beyond the demo are out of scope. Doctor availability is informational. Before a wider rollout, add authentication rate limits, CSRF tokens for broader embedding scenarios, audit history and backups.

## Deployment

For a Node host with durable storage, set HIMS_ADMIN_PASSWORD, HIMS_RECEPTION_PASSWORD and PORT; set HIMS_DB_PATH to a persistent volume path and PUBLIC_ORIGIN to your HTTPS origin. Start with `node local.mjs`. The API is served on the same origin at `/api`. For a Cloudflare Worker deploy, bundle the Worker, apply drizzle/0001.sql to D1, bind the database as DB and provide the two password hashes as secrets. See `npm test` for verification of the workflow and persistence.

## API summary

All listed actions except health and login require a valid session. Action requests use JSON.

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | /api/health | Connectivity check |
| POST | /api/login | Set session cookie |
| POST | /api/logout | Invalidate session |
| GET | /api/state | Dashboard and role-specific UI data |
| POST | /api/actions/patient | Create or update a patient |
| POST | /api/actions/appointment | Book a doctor and time |
| POST | /api/actions/appointment-status | Confirm, check in or cancel |
| POST | /api/actions/consultation | Record a consultation (Admin) |
| POST | /api/actions/doctor | Add or update a doctor (Admin) |
| POST | /api/actions/bed | Update a free bed’s status (Admin) |
| POST | /api/actions/admission | Admit patient and occupy bed |
| POST | /api/actions/charge | Add a bill item |
| POST | /api/actions/payment | Record a partial or full payment |
| POST | /api/actions/discharge | Finalise discharge and release bed (Admin) |

## AI and third-party disclosure

OpenAI ChatGPT assisted materially with architecture, generated code, documentation and tests. The app uses Node.js and browser platform APIs; Cloudflare D1 is an optional deployment service. No real patient records or third-party templates are included.

## Private clinic pilot

For the staff-account and private clinic upgrade, see [clinic/README.md](clinic/README.md). The original public demo is unchanged. The clinic pilot is for local evaluation with fictional records only.
