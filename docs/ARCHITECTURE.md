# Architecture and accounting rules

## Layers

| Layer | Location | Notes |
|---|---|---|
| Domain | `src/lib/domain` | Pure TypeScript. Zod commands, decimal maths, double-entry engine, balances, reports, sample data |
| Server | `src/app/actions.ts`, `src/lib/server` | Signed httpOnly sessions, permission checks, server-side validation of every command |
| Data | `src/lib/data/repository.ts` | `Repository` interface; currently browser local storage |
| State | `src/lib/store.ts` | Sends a command to the server gate, then applies it atomically under a cross-tab lock |
| UI | `src/components`, `src/app/(app)` | Forms open through one host (`openForm`), so any screen can start any entry |
| PDF | `src/lib/pdf` | Statement data is built separately from its template |

The server gate checks session, permission, field formats and limits. Rules that depend on balances (stock available, already delivered, duplicates) run in the engine next to the data, which in this prototype is in the browser. With Supabase, they move into the database transaction.

## Accounting convention

Debit the account that receives, credit the account that gives. Balance = debits − credits.

- **Dr** on a customer or karigar: to be received from them. **Cr**: to be given to them.
- Every transaction balances separately for each unit (₹, fine gold, silver and so on). Gold and cash never share a balance.
- Fine = gross × purity ÷ 100, rounded half-up to 3 decimals. The unrounded value is stored and shown when they differ. Rupees use 2 decimals.

| Event | Gold | Cash |
|---|---|---|
| Order booked | Dr customer, Cr commitments. No metal moves | Advance, if any, is its own entry |
| Deposit | Dr shop, Cr customer | |
| Issue | Dr karigar, Cr shop | |
| Return | Dr shop, Cr karigar, by fine weight only | Making charge: Cr karigar |
| Verification | Cutting and difference posted as metal adjustments, only as the owner decides | |
| Delivery | Dr customer, Cr shop for the actual weight; booked requirement released | Dr customer: making and other charges |
| Gold settled in cash | The one explicit gold-to-cash conversion, at an entered rate | |

**Customer balance** = opening + ordered but undelivered + delivered − deposited − settled in cash. Ritesh: 36 − 25 = 11 g to receive. If the delivered ornament holds 20.700 g instead of the 18.000 g booked, the balance uses 20.700.

**Karigar pending** adds each job's outstanding gold. Excess on one job is shown separately and never silently reduces another job's pending gold.

**Shop stock** is held by purity and form and cannot go below zero. Alloy inside ornaments is shown but not added to loose alloy stock.

## Safety

- Entries are never edited or deleted. A reversal posts the mirror image and links both.
- Each open form carries a request key, so a double submission posts once. An identical same-day entry asks for confirmation.
- Linked entries must be undone in order: verification, then return, then issue.
- Statements store the journal position, so reopening one reproduces the original figures.

## Going live

1. Create a Supabase project, apply `supabase/migrations/0001_init.sql`, add the two auth users and their `profiles` rows.
2. Replace `src/lib/server/session.ts` with Supabase Auth.
3. Run `execute()` on the server: load the records needed, post through `post_transaction()`, and implement `Repository` for reads.
4. Store generated PDFs in R2 with server-signed URLs and record the key in `statements.r2_key`.
5. Migrate opening balances and have an accountant check the first month against the paper khata.
