# aARgon3

The Apoji systems store for Nexus '28, and the staff terminal that sells it.

- **Store** (public, GitHub Pages): https://apojidelegraphics.github.io/aArgon3/ — plans, compare page, company details, promo codes, Stripe checkout, order number.
- **Terminal** (staff only): https://apojidelegraphics.github.io/aArgon3/terminal/ and the **aARgon3** desktop app for Mac and Windows
  ([Releases](https://github.com/apojidelegraphics/aArgon3/releases/latest)). Sign in with your Nexus account.

## What's where

| Path | What |
|---|---|
| `index.html`, `compare.html`, `success.html`, `terms/` | The store, everything-in-every-plan, the thank-you page (order number), Terms of Sale |
| `terminal/` | The staff terminal: clock, sales, orders, catalog, schedule, timesheets, sales reports, profile, custom orders, promotions, team, activity, settings |
| `electron/`, `build/` | The desktop app (loads `terminal/` from inside the app) and its icon, DMG background and Windows installer art |
| `catalog.json` | **Prices, tiers, models, chips, LentOS, connections and the customer fields per plan.** Edit, then `npm run catalog` |
| `supabase/aargon3-2.0.sql`, `aargon3-2.1.sql` | Database: lockdown, orders, stores, clock (2.0); staff roles, schedule, time off, quotes, payments, promotions, settings (2.1) |
| `supabase/functions/` | Edge Functions: `checkout` (store), `stripe-webhook` (Stripe), `staff` (terminal and Apoji Admin) |
| `supabase/wipe.sql` | Clears all sales data at launch (no undo) |

## Who can do what

Staff sign in with their Nexus account. The `staff` function checks every request:

| Role | Who | Can |
|---|---|---|
| Employee | Nexus admins (not high-admin), or anyone a manager adds by email | Clock in/out and breaks, sell, look up orders, email receipts, see the catalog and the schedule, their own timesheet and sales, ask for time off, edit their profile |
| Manager | Nexus high-admins, or anyone the owner makes a manager | All of that, plus: everyone's timesheets and sales, fixing shifts, scheduling, time-off answers, custom orders and Enterprise quotes, invoices, comps, cancels and refunds, plan changes, pauses, cancel-at-period-end, closures, promo codes, referrals and checkout reminders, adding employees, the activity log |
| Owner | apojidelegraphics101010@gmail.com (set in `supabase/functions/staff/handler.mjs`) | Everything, plus: give points to managers, the late-clock-in points setting, never has to clock in (can still clock in and be scheduled), roles, pay rates (and pay estimates on timesheets), switching people off, store open/closed, store hours, tax by region, email setup, referral/reminder/alert settings, business details, sales goal, stores |

The repo is public, so nothing secret lives here: the pages only hold public keys, prices are worked out again on the server, and orders are only written once Stripe says they're paid.

## Setup / updating

1. **Database**: Supabase → aARgon3 & Mexel Backend → SQL Editor → run `supabase/aargon3-2.0.sql` (once), then `supabase/aargon3-2.1.sql`, then `supabase/aargon3-2.3.sql` (points and website custom-order requests), then `supabase/aargon3-2.4.sql` (portal, gifts, referrals, plan changes, pausing, tax, reminders, store hours), then `supabase/aargon3-2.5.sql` (deals, codes that switch themselves off, old-code upgrade, code batches), then `supabase/aargon3-2.5.1.sql` (editing codes and deals, version check), then `supabase/aargon3-2.6.sql` (Nexus accounts on orders, one search), then `supabase/aargon3-2.7.sql` (Synthara's stats and daily limits). **Also in the NEXUS project**: run `supabase/nexus-side/aargon3-2.6-in-nexus.sql` (aARgon3 in your Apoji account, aARgon3 parts on the status page). The terminal tells the owner when the database is behind.
2. **Functions**: from this folder, `npx -y supabase@latest login` once, then `npx -y supabase@latest functions deploy checkout stripe-webhook staff --project-ref yuergfrpfhtcxjkcgjrx --no-verify-jwt --use-api`. Always keep `--no-verify-jwt` (the functions check sign-ins themselves). The terminal warns managers when the functions are older than the app.
3. **Secrets** (Supabase → Edge Functions → Secrets): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SITE_URL` = `https://apojidelegraphics.github.io/aArgon3`. Optional: `EMAILJS_PRIVATE_KEY` (only if your EmailJS account requires the private key).
4. **Stripe webhook** → `https://yuergfrpfhtcxjkcgjrx.supabase.co/functions/v1/stripe-webhook`, Snapshot payloads, events:
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.expired`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.paid`.
5. **Pages**: GitHub → Settings → Pages → Deploy from a branch → `main` / root.
6. **Desktop app**: push a tag like `v2.3.0` and GitHub Actions builds the Mac and Windows apps into a Release. Windows copies (2.3+) update themselves from that Release (`latest.yml`); Mac shows a download note.
7. **Email** (EmailJS, the old aARgon3 account): Account → Security → turn on "Allow EmailJS API for non-browser applications". Receipts use the existing template. For gifts and checkout reminders, make a second template from `emails/message-template.html` and put its id in the terminal: Settings → Email.
8. **Card updates** in Your order: Stripe → Settings → Billing → Customer portal → Save (turns on Stripe's card-update page).

Test with card `4242 4242 4242 4242`, any future date, any CVC. In the sandbox Stripe only emails invoices to your own team's addresses.

## Apoji-wide (2.6)

- **One account**: staff sign in with their Nexus account, so the terminal shows Nexus pictures, frames and names (Nexus `apoji_profiles`), your Apoji apps (`apoji_account`), and pings `presence_ping('aargon3')`. Customers link Nexus to an order in Your order with a one-time code from Nexus → Settings → Profile → Link code. `assets/cosmetics.js` + `assets/fonts` are copied from Nexus-28 (`npm run sync:apoji`).
- **Status**: incidents on the `aargon3_store` / `aargon3_terminal` parts of the [status page](https://apojidelegraphics.github.io/Nexus-28/status/) show as a banner in the store and terminal, with linked known issues, workarounds and the fixing release (Apoji Admin → Status links them). Known issues tagged `aargon3` show on the terminal's Today page.
- **Search**: ⌘K / Ctrl+K in the terminal searches pages, orders (also by Nexus username), and for managers custom orders, codes, deals and the team, plus Apoji (known issues, incidents, people, agents) through Nexus `apoji_search`. Apoji Admin can call the same `search` action.

## Synthara (2.7)

Synthara v28 Jubilance is aARgon3's assistant: the ◈ button in the terminal (staff) and "Ask Synthara" on the store pages (customers, no sign-in). It runs on the **free Nexus key** (Nexus `app_content.openrouter_api_key`) with free models only (`openrouter/free`), through the existing `staff` and `checkout` functions, so there's nothing extra to deploy. Staff get counts and totals from `a3_stats` (revenue only for managers); customers only get the catalog, prices, deals and store hours. Names, emails, order numbers, shifts and redemption details never reach it. The owner sets the prompt, the customer note, on/off and daily limits (default 100 per staff member, 20 per visitor) in Settings → Synthara.

## Develop

```
npm install
npm start          # the desktop app
npm run site       # the website at http://localhost:8028
npm test           # A3_PG="-h /tmp -p 5432 -U postgres" npm test also runs the SQL against a scratch Postgres
```

Releasing the desktop app: push a tag like `v2.1.0`. GitHub Actions builds the Mac DMGs and the Windows installer and publishes a release.

© 2026 Apoji Delegraphics. All rights reserved.
