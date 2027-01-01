# Chandni Jewellers

Jewellery business management and gold-silver accounting. Interactive client prototype for two users: the Owner and the Owner's Brother.

## Run

```bash
npm install
npm run dev
```

Open http://localhost:3000. Demo logins: `owner@chandni.demo` / `owner123` and `brother@chandni.demo` / `brother123`.

| Command | Purpose |
|---|---|
| `npm test` | Accounting engine, statement and report tests |
| `npm run typecheck` | TypeScript |
| `npm run build && npm start` | Production build |
| `npm run test:e2e` | Client demo journey, other workflows and the phone version in a browser. Needs a running server and Playwright available to Node |

Before a demonstration, open **Demo guide** in the sidebar and press **Reset sample data**.

## What is real and what is not

- Real: every calculation, ledger, balance, PDF, Excel export, permission check and reversal.
- **Data is stored only in the browser in use.** The two brothers do not share data across devices until Supabase is connected. Take backups from Settings → Backup.
- WhatsApp opens a chat with the message filled in. The user attaches the PDF and presses send; the app never claims delivery.
- Gold rates are typed in by the user. There is no live feed.
- Supabase, R2 and the WhatsApp Business API are targets, not connected. `supabase/migrations/0001_init.sql` is the database design for that step.

## Deploy to Vercel

Import the repository; no variables are needed for a demo. For anything other than a demo set `DEMO_MODE=false`, a `SESSION_SECRET` of 32+ characters and the login variables in `.env.example`.

See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the accounting rules.

## Phone and desktop views

The prototype is designed as a phone app. On a phone the link opens it directly, and it can be added to the home screen. On a computer the same link shows it inside a phone frame; use **Full desktop view** beside the phone to switch, and the **Phone view** button at the top to go back.

Beside the phone, a panel explains the screen, tab or form that is open. On a phone the same text is behind the info button. It can be read in English or Hindi. The text is in `src/lib/guide.ts` and `src/lib/guide-hi.ts`.
