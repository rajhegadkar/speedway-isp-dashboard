# Speedway ISP Dashboard — Audit & Fix Report

Date: 17 Dec 2026 · Scope: every source file (app shell, 9 views, 8 modals, 7 widgets, 16 API routes, database and billing libraries).
Verification: `tsc` clean, `next build` clean, all 9 screens screenshot-tested at 375 px (phone), 768 px (tablet) and 1366 px (desktop) with zero horizontal overflow, plus end-to-end API tests (sign-in, roles, payments, client creation, batch invoicing, logout).

## 1. Security (critical)

| # | Finding | Fix |
|---|---|---|
| S1 | **No server-side authentication.** "Login" only saved the user object in `localStorage`; every API (client list with PPPoE passwords, full database backup, staff accounts, demo reset) was open to anyone on the network. | Signed, httpOnly session cookie (`lib/auth.ts`). Every API route now calls `requireAuth`; plans, PGs, staff, settings, backup, audit log and client delete need the admin role. The page restores the session from the server (`GET /api/auth`) and returns to sign-in on any 401. |
| S2 | Passwords stored and compared in **plain text**. | Salted scrypt hashes (`lib/password.ts`). Existing databases are migrated automatically on first start; nobody needs to reset a password. |
| S3 | PPPoE passwords sent to staff browsers (only hidden in the UI). | Stripped from API responses for non-admins; staff edits can no longer overwrite them. |
| S4 | No brute-force protection; deactivated accounts could still sign in. | 8 failed attempts → 10 min lock per IP+username; `is_active` enforced at sign-in and on every session check. |
| S5 | Demo credentials + one-click login shown on the production login page; false "Encrypted AES-256" claim. | Demo buttons only in development or with `NEXT_PUBLIC_SHOW_DEMO_LOGIN=true`; claim removed. |
| S6 | Admins could demote/deactivate the last admin or delete themselves; 4-character passwords. | Guards added; minimum 6 characters; usernames validated. |
| S7 | No security headers; `X-Powered-By` exposed. | `nosniff`, `SAMEORIGIN`, referrer and permissions policies, `no-store` on API responses. |

## 2. Data & billing logic

| # | Finding | Fix |
|---|---|---|
| D1 | Due status was never updated by date: clients dated "due today" stayed due today for months, so the dashboard (3 due / 4 overdue), reminders (0 / 9) and sidebar badge disagreed. Paid clients never became due again. | `refreshCustomerStatuses()` re-buckets everyone by IST date (at most once a minute) and one shared `classifyDue()` drives dashboard, directory counts and filters. |
| D2 | Due-date calendar was hard-coded to **October 2026**. | Real month grid with previous/next navigation. |
| D3 | Revenue chart showed **made-up numbers** for 5 of 6 months. | Computed from invoices and payments for the last 6 months. |
| D4 | IDs from `COUNT(*)+1` with the year fixed at 2026 → duplicate-key crashes after any delete and wrong year from Jan 2027 (receipts, invoices, clients, plans, PGs, users). Audit IDs from `Date.now()` could collide. | `nextSequentialId()` (max existing + 1, current year) and collision-free audit IDs. |
| D5 | Floating-point residue (e.g. ₹11,688.380000000001) could leave invoices "PARTIAL" by a fraction of a paisa. | All money rounded to 2 decimals. |
| D6 | A payment could be applied to another customer's invoice; non-numeric or future-dated amounts accepted. | Validated. Payment, client creation and batch invoicing run in transactions. |
| D7 | Audit log always said "Speedway Admin". | Records the signed-in operator. |
| D8 | Reminder texts used a hard-coded UPI ID / phone instead of company settings. | Uses the settings. |
| D9 | "Overdue" invoice filter never matched new invoices. | Matches any unpaid invoice past its due date. |
| D10 | Network URL hard-coded to port 3000 (wrong on Render or other ports). | Uses the real host/port; shows the public URL when deployed. |
| D11 | New clients got a shared default PPPoE password `Speedway@123`. | Random per client. |

## 3. UI, layout & responsiveness

| # | Finding | Fix |
|---|---|---|
| U1 | Header overflowed on phones (443 px wide at 375) and tablets (864 px at 768): Add/Logout pushed off screen. | Rebuilt header: phone = menu · PG filter · search · refresh; tablet/desktop add Collect, Add and a user menu. |
| U2 | No phone navigation except a hamburger. | Bottom tab bar (Home, Clients, Collect button, Reminders with badge, More) with safe-area support. |
| U3 | 256 px sidebar ate a third of a tablet and scrolled away with the page. | Sticky; icon rail on tablets and laptops, full sidebar from 1536 px. |
| U4 | Tables crushed into unreadable columns on tablets. | Card lists below 1024 px, tables with sensible minimum widths above; IDs and dates no longer wrap. |
| U5 | Modals were centered boxes that cut off on phones, no Escape key, background still scrolled. | Bottom sheets on phones, dialogs on larger screens, Escape to close, scroll lock, scrollable bodies, 40 px close buttons. |
| U6 | iOS zoomed into every input (12 px text). | Form controls render at 16 px on phones. |
| U7 | Filter rows and page headers overflowed or squashed on phones/tablets. | Responsive grids for every view. |
| U8 | Animations referenced an uninstalled plugin, so nothing animated. | Lightweight built-in animations; respects "reduce motion". |
| U9 | Search fired a request per keystroke; out-of-order responses could show stale results; open screens didn't refresh after a payment. | 250 ms debounce, stale-response guard, views refresh after any modal change. |
| U10 | Active tab lost on refresh; phone back button left the app. | Tab kept in the URL (`#clients`). |
| U11 | Smaller items: summary cards were not buttons (keyboard/screen readers), copy buttons failed on plain-http LAN addresses, reminders opened on an empty "Due Today" tab, long overdue list on the dashboard, staff saw an "Add PG" button they couldn't use. | Fixed. |

## 4. New settings

See README → *Production Configuration*: `SESSION_SECRET`, `SEED_DEMO_DATA`, `ADMIN_PASSWORD`, `ALLOW_DEMO_RESET`, `NEXT_PUBLIC_SHOW_DEMO_LOGIN`.

## 5. Known limits (not changed)

- SQLite on Render's free plan is wiped on each deploy unless a persistent disk is attached.
- Reminders open WhatsApp/SMS on the device; there is no automatic sending.
- Demo accounts (`admin/admin123`, `staff1/staff123`) still exist in demo mode; change them before going public.
