# siradig

Inner app of the SiRADIG deductions assistant: login, invoice upload and reading, review and tax estimate. Not affiliated with ARCA. The landing lives in [siradig-landing](https://github.com/LumarSoft/siradig-landing).

"siradig" is an internal working name. SiRADIG is the name of an ARCA form, so it must not become the public brand without legal advice.

## Run

```bash
npm install
```

```bash
npm run dev
```

Opens at http://localhost:3000. It only needs MySQL installed: development starts its own private server, with its data in `.data/`, and never touches other databases on the machine. The login link shows up on screen and in the terminal.

```bash
npm test
```

## How it works

| Step | Where |
|---|---|
| Login by email link, no password. Links work once, for 15 minutes | `src/server/auth.ts`, `src/server/session.ts` |
| Invite link: lets people in without being on the list | `scripts/invite.mjs`, `/invitacion` |
| Data consent, versioned: a new wording asks everyone again | `src/lib/consent.ts`, `/bienvenida` |
| Answers that decide which expenses apply | `/preguntas` |
| Upload: the type is decided by content and the file is stored encrypted | `src/server/documents.ts`, `/api/documentos` |
| Reading: the QR that ARCA requires on electronic invoices. No AI | `src/server/read-file.ts`, `src/lib/receipt.ts` |
| Status of each invoice: ready, review or excluded | `src/lib/review.ts` |
| Estimate and missing months | `src/lib/calc.ts`, `src/lib/summary.ts` |
| Loading into SiRADIG: each value in the order the form asks for it, with a copy button, and what is already loaded | `src/lib/guide.ts`, `/cargar` |
| Totals to compare before sending the form | `/cargar/control` |
| Backup: a zip with the invoices and a summary | `src/server/backup.ts`, `/api/respaldo` |
| Waitlist for the landing: join and leave | `/api/lista-de-espera` |

Rules to keep:

- Every query on user data filters by the owner's id. Pages, actions and routes check the session on their own.
- The app never asks for the clave fiscal and never talks to ARCA. The person types everything and sends the form.
- What only the person can declare (contract, owning property, which child) is never filled in for them.
- File contents, names and tax ids do not go to the logs.

## Deploy

No `.env` file is kept in the repository. These variables live in the hosting settings, and none is needed for local development:

| Variable | What it is |
|---|---|
| `APP_URL` | Public address of the app. Login links are built from it |
| `DATABASE_URL` | MySQL 8 or MariaDB: `mysql://user:password@host:3306/siradig`. The server needs `max_allowed_packet` of 16 MB or more |
| `DATABASE_CA` | Only if the database server uses its own certificate authority: that certificate, in PEM. Remote connections are always encrypted and verified |
| `FILE_ENCRYPTION_KEY` | 32 bytes in base64 (`openssl rand -base64 32`). Losing it makes every stored file unreadable |
| `RESEND_API_KEY`, `MAIL_FROM` | Sends the login links, from an address of a domain verified in Resend |
| `MAIL_DAILY_LIMIT` | Emails per day for the whole app, 30 by default. The provider account may be shared |
| `ALLOWED_EMAILS` | Who can log in: `ana@example.com,@example.com`. Empty means nobody, `*` means everyone |
| `LANDING_ORIGIN` | Address of the landing, the only other site allowed to use the waitlist |

On Vercel the build applies the pending migrations by itself; elsewhere:

```bash
npm run db:migrate
```

The app is private while `ALLOWED_EMAILS` lists only the team: anyone else gets the same screen, but no email. To let more people in, create an invite link. It needs no restart:

```bash
node scripts/invite.mjs new
```

`off` closes it and `status` says whether it is open and how many accounts it brought. There is one open link at a time, and it is shown only when created. People who already came in keep their account after it is closed.

To publish on a Linux server with pm2 and nginx, `npm run deploy` checks the code, builds a self-contained package, applies the migrations, and goes back to the previous version if the new one does not answer:

```bash
DEPLOY_HOST=<ssh name of the server> npm run deploy
```

After changing `src/server/schema.ts`, create the migration with `npm run db:generate`.

## Before opening to real people

- [ ] Give the app its own Resend account. Today it shares one, which is why `MAIL_DAILY_LIMIT` is low.
- [ ] An accountant validates `src/lib/calc.ts`. Open points: education cap global or per child, the base of the 5% health-plan cap, and the interpolated contribution cap.
- [ ] A lawyer reviews the consent text. Write the terms and the privacy policy, and register the database with the AAIP.
- [ ] Follow `/cargar` in the real SiRADIG with one invoice of each kind. The texts come from the official manual (version 1.20, June 2026), and nobody has tried them there yet. Check that amounts paste well with cents (`950000.75`), that a half-finished record can be saved, and the receipt amount when only part of a health-plan invoice was paid out of pocket.
- [ ] Test the reading with 100 to 200 real invoices. So far it was only tested with generated ones.
- [ ] Backups, and how long the data is kept.

## Not built yet

Payment, the browser extension, and reading documents that have no QR.
