# HIMS · Local Clinic App

This branch contains the installable HIMS clinic pilot for your own computer. It uses individual staff accounts and a local SQLite database.

- **Admin:** Create and disable staff accounts; review audit history.
- **Reception:** Register fictional patients, assign readable patient IDs, book appointments and allocate beds.
- **Doctor:** Work with assigned patients, record consultations, save and finalize prescriptions with revision history, and record discharge.
- **Billing:** Create itemized invoices, record partial payments, view balances and receipt references, and print or save bills as PDF.

## Run on Windows

Open the project folder containing `package.json` in VS Code. Use Node.js 22.13 or later.

```powershell
npm run clinic:setup
npm run clinic:start
```

Run setup only for a new database. If you already set up HIMS, run only `npm run clinic:start` from your existing project folder. Open `http://127.0.0.1:4000` on that computer.

[Detailed setup, roles, and test instructions](clinic/README.md)

Test with `npm run test:all`. **Use fictional records only.** This branch does not include the online client showcase, a populated database, backup copies, or staff passwords.
