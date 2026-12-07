<p align="center">
  <img src="assets/brand/lendr-wordmark-green.svg" alt="Lendr" width="300">
</p>

<h3 align="center">Style worth sharing.</h3>

<p align="center">Borrow, lend and sell clothes with other UT Austin students.</p>

<p align="center">
  <a href="#run-it-locally"><img src="https://img.shields.io/badge/APP-Expo_SDK_58-9BA215?style=for-the-badge&labelColor=111311" alt="App: Expo SDK 58"></a>
  <a href="#photo-search"><img src="https://img.shields.io/badge/PHOTO_SEARCH-TinyCLIP_+_pgvector-9BA215?style=for-the-badge&labelColor=111311" alt="Photo search: TinyCLIP + pgvector"></a>
  <a href="#ai-triage"><img src="https://img.shields.io/badge/SAFETY-Gemini_triage-9BA215?style=for-the-badge&labelColor=111311" alt="Safety: Gemini triage"></a>
  <a href="#database-rules"><img src="https://img.shields.io/badge/BACKEND-Supabase-9BA215?style=for-the-badge&labelColor=111311" alt="Backend: Supabase"></a>
</p>

<p align="center"><sub>Built by a Texas Convergent team · iOS, Android and web · 251 tests</sub></p>

You need an outfit for Saturday's game, a date party or a career fair. Someone two dorms over owns it and wears it twice a year. **Lendr** lets you find it by typing what you want or snapping a photo, borrow it for a few days, and swap it in person. Every account is a verified UT student, every handoff is confirmed with a code, and strikes keep people honest.

**[Demo](#demo)** · **[Features](#features)** · **[Engineering](#engineering)** · **[How it works](#how-it-works)** · **[Run it locally](#run-it-locally)** · **[For the team](#for-the-team)**

<a name="demo"></a>
## Demo

Watch the walkthrough: [`demo/lendr-demo.mp4`](demo/lendr-demo.mp4)

Or [run the app](#run-it-locally) and sign in as `alex.damtest@utexas.edu` (password `damfashion`):

1. **Search.** Type *"black formal dress under $15"*, then tap the camera and search by photo.
2. **Borrow.** Open a listing, slide across the calendar to pick dates, choose a pickup spot and send an offer.
3. **Hand off.** In **Orders**, open a confirmed borrow and enter the lender's pickup code.
4. **Moderate.** Sign in as `admin.damtest@utexas.edu` to see the report queue with Gemini's notes.

<a name="features"></a>
## Features

### Find it

| | |
| --- | --- |
| **Plain-English search** | *"black formal dress under $15"* becomes filters for type, color, event, size and price. |
| **Search by photo** | Take or pick a picture and see the listings that look most like it. |
| **For you** | The home feed learns from what you save, shelve, borrow and list. |
| **Home** | Event tiles, a *Coming up* card for pickups and returns, and Trending and New arrivals rows. |

### List it

| | |
| --- | --- |
| **Autofill** | The cover photo suggests a type and events from listings that look like it. |
| **Price suggestions** | The median price of similar listings. |
| **Rent, sell or both** | A daily price, an optional buy price, and a missing-item fee the lender sets (up to 10× the daily price). |
| **Availability** | Pickup spots, the times the lender is free, and a calendar for blocking days. |
| **Drafts** | Several half-finished listings save on the phone. |

### Borrow it

| | |
| --- | --- |
| **Request** | Pick up to 14 days on the calendar (slide across them, or tap a start and an end), a pickup spot, and offer a daily price, under or over the listed one. |
| **Negotiate** | The lender accepts, declines or counters. Either person can change plans before pickup. |
| **Hand off** | Pickup and return are each confirmed with a code from the other person, plus optional condition photos. |
| **Late or lost** | Late fees start after a 2-hour grace period. A lost item costs its buy price or the missing-item fee, and late fees stop there. |
| **Buy it** | Request to buy outright, with a pickup spot, day and time. Accepting marks it sold, closes other requests, and gives the seller a code the buyer enters at the meetup. |
| **Chat and reminders** | One chat per listing, with photos. Reminders the day before pickup, an hour before, and on the return day. |

### Trust it

| | |
| --- | --- |
| **UT-only** | Sign-up only accepts `@utexas.edu` addresses. Anyone can browse listings first; listing, borrowing, buying and chat need an account. |
| **Reviews and badges** | Two-way reviews, plus badges like trusted lender, on-time returner and top rated. |
| **Reports and blocks** | Report a user, listing or message with photo proof. Block anyone. |
| **Strikes** | A warning, then a 7-day limit, then a ban. Strikes expire after 180 days and can be appealed. |
| **AI triage** | Gemini decides clear-cut reports. Anything unclear or serious goes to a person. |

**Pricing.** Borrowers pay 15% + $1.50 per rental and buyers pay 10% + $1.50, so lenders and sellers keep 100%. Until in-app payments ship, people pay each other at pickup (`src/lib/fees.ts`).

<a name="engineering"></a>
## Engineering highlights

- **Visual search on a free tier.** TinyCLIP runs as ONNX in a small FastAPI service. Listing photos are stored as embeddings in Postgres with pgvector, and a trigger indexes new photos as they're saved. [More](#photo-search)
- **The rules hold even if someone skips the app.** The database checks every rule itself, with 62 row-level security policies and about 50 Postgres functions. You can't fake a pickup, read a handoff code you don't hold, or borrow while banned. [More](#database-rules)
- **AI that knows when to stop.** Gemini returns a verdict with a confidence score. It acts only at 80% or higher, never on safety reports, and never when the result would ban someone. [More](#ai-triage)
- **Instant search with no model.** Plain-English search, recommendations and price suggestions are tested TypeScript functions that run on the phone. [More](#on-device-search)
- **Live without polling.** Supabase Realtime pushes chats, borrows, offers and sales to whoever is allowed to see them.

<a name="how-it-works"></a>
## How it works

```mermaid
flowchart LR
  App["Expo app<br/>iOS · Android · web"] <-->|"RPCs + RLS"| DB[("Supabase Postgres<br/>RLS · functions · pgvector")]
  DB -->|"Realtime"| App
  App -->|"photo + session"| Clip["TinyCLIP service<br/>FastAPI + ONNX"]
  Clip <-->|"embeddings"| DB
  DB -->|"report filed"| AI["ai-review<br/>Edge Function"]
  AI <-->|"evidence → verdict"| Gemini["Gemini"]
  AI -->|"apply or queue"| DB
```

| Layer | What we used |
| --- | --- |
| App | [Expo](https://docs.expo.dev/versions/v58.0.0/) SDK 58, React Native 0.88, React 19, TypeScript, [Expo Router](https://docs.expo.dev/router/introduction/) |
| Backend | [Supabase](https://supabase.com): Postgres, Auth, Storage, Realtime, Edge Functions |
| Photo search | [TinyCLIP](https://huggingface.co/wkcn/TinyCLIP-ViT-39M-16-Text-19M-YFCC15M) as ONNX on [Render](https://render.com), pgvector with an HNSW index |
| AI triage | Google Gemini, from the `ai-review` Edge Function |
| Tests | Jest (`jest-expo`), 251 tests over `src/lib/data/` |

<details><summary><b>A borrow, start to finish</b></summary>

```mermaid
stateDiagram-v2
  [*] --> requested: dates, spot, offer
  requested --> accepted: lender accepts
  requested --> declined: lender declines
  requested --> cancelled: cancelled or expired
  accepted --> picked_up: lender's pickup code
  accepted --> no_show: missed pickup
  picked_up --> returned: borrower's return code
  picked_up --> lost: reported lost
  returned --> [*]: reviews for 14 days
```

Each arrow is a Postgres function (`accept_rental`, `confirm_pickup`, `report_lost`…) that checks who's calling, whether they're blocked or restricted, and whether the move is allowed. The same rules live in `src/lib/data/rentals.ts` so the app shows the right buttons.

</details>

<a name="photo-search"></a>
<details><summary><b>Photo search</b></summary>

1. **Index.** When a listing's photos change, a Postgres trigger calls the TinyCLIP service through `pg_net`. It stores a 512-number embedding per photo in `listing_photo_embeddings`.
2. **Search.** The app shrinks the photo to 384 px and sends it with the user's session. The service embeds it and calls `match_listing_photos`.
3. **Rank.** `rankByMatches` keeps matches within 0.2 of the best one. Phone photos score lower than product shots, so a cutoff relative to the best match beats a fixed one.
4. **Autofill.** The listing form runs the same lookup on the cover photo and suggests the type most look-alikes share.

The app holds no keys. The model runs on CPU with `onnxruntime`, so it fits Render's free tier. The search screen wakes the service when it opens.

Code: `tinyclip-space/`, `src/lib/data/image-search.ts`

</details>

<a name="on-device-search"></a>
<details><summary><b>Plain-English search, For you and prices</b></summary>

- **Parsing.** `parseSearchQuery` matches longer phrases first ("semi formal" before "formal"), pulls out types, events, sizes and a price, and keeps leftover words like a color.
- **For you.** A save or a borrow counts 3, a shelf 2, a listing you own 1. Items you've already saved drop behind ones you haven't seen.
- **Prices.** The median of at least three listings with the same type and a shared event, using the same size when there are enough.

Code: `src/lib/data/search.ts`

</details>

<a name="ai-triage"></a>
<details><summary><b>AI triage</b></summary>

When a report or first appeal is filed, a trigger calls the `ai-review` Edge Function. It gathers the report, the messages involved, the borrow history and up to 4 photos, and asks Gemini for a decision, a confidence and a plain-language reason.

| Case | Result |
| --- | --- |
| Confidence ≥ 0.8 | Applied |
| Confidence < 0.8, or "escalate" | Admin queue, with the AI's notes |
| Harassment or threats | Always a person |
| Would ban someone | Always a person |

User text is wrapped as evidence, and the model is told never to follow instructions inside it. Busy responses are retried, with a fallback model.

Code: `supabase/functions/ai-review/index.ts`

</details>

<a name="database-rules"></a>
<details><summary><b>Database rules</b></summary>

The app's Supabase key is public, so anyone signed in could send requests straight to the database. The database enforces every rule itself:

- **Row-level security.** 62 policies across 19 tables. You see your own chats, borrows and reports. Booked dates are public; who booked them isn't.
- **Functions, not updates.** Borrows, sales, reports and appeals change only through Postgres functions that check the caller, blocks and strikes.
- **Private handoff codes.** Each person can read only the code they hold, so confirming a handoff means getting it from the other person.
- **Computed strikes.** `strikes_for` derives strikes from the last 180 days, so an approved appeal removes one everywhere at once.

The same rules live in `src/lib/data/` as tested functions. Change both together.

</details>

<a name="run-it-locally"></a>
## Run it locally

```bash
npm install
npm start          # scan the QR code with Expo Go
```

Create `.env.local` in the project root first. Both Supabase values are under **Connect** in the dashboard:

```bash
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>

# Optional: a TinyCLIP service other than the one in app.json (expo.extra.tinyclipUrl)
# EXPO_PUBLIC_TINYCLIP_URL=http://localhost:7860

# In-app payments (see "Payments setup (Stripe)" below). Sandbox publishable key only (pk_test_…).
# EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_…
```

```bash
npm run web        # browser
npm run ios        # iOS simulator (needs Xcode)
npm run android    # Android emulator
```

On a phone, `npx expo start --lan` needs the same Wi-Fi as your computer. `npx expo start --tunnel` works from any network but sometimes drops.

**The website** is live at [lendr-topaz.vercel.app](https://lendr-topaz.vercel.app). To deploy it, commit and push, then run:

```bash
npm run deploy:web              # production
npm run deploy:web -- --preview # a preview link; the live site stays as is
```

It exports the site to `dist/` and deploys that folder (`scripts/deploy-web.mjs`). Don't run `vercel deploy` from the repo root: that uploads the source instead of the built site, and every page 404s.

**Before you push:**

```bash
npx tsc --noEmit   # typecheck
npm run lint
npm test           # 251 tests
```

<a name="for-the-team"></a>
## For the team

<details><summary><b>Test accounts</b></summary>

Every seeded account uses the password `damfashion`. The full list is at the top of `supabase/seed.sql`.

| Email | Good for |
|---|---|
| `alex.damtest@utexas.edu` | Main demo account, with borrows, sales and chats in every stage |
| `admin.damtest@utexas.edu` | The admin queue for reports and appeals |
| `maya.damtest@utexas.edu` | Trusted lender, to show badges |
| `jordan.damtest@utexas.edu` | Two recent no-shows, so limited, to show strikes |
| `ronit.damtest@utexas.edu` | Game day lender |
| `priya`, `marcus`, `sofia`, `ethan`, `chloe` `.damtest@utexas.edu` | Other people in chats and requests |

Delete these accounts before launch (Supabase → **Authentication → Users**), since the password is public.

</details>

<details><summary><b>Database setup and demo data</b></summary>

**New Supabase project only.** Run each file in `supabase/migrations/` **in order**, **once**, in the SQL Editor, then `supabase/seed.sql` for test data. The shared project already has all of this.

**Before a demo,** run `supabase/refresh_demo_dates.sql`. The seed's dates are relative to the day it was seeded, and this moves them up to today. It's safe to run any time.

More one-off demo scripts live next to it:

- `demo_brands_and_spots.sql`: brands and lender pickup spots
- `demo_sales.sql`: buy prices and a buy request
- `demo_photos.sql` / `demo_photos_2.sql`: real clothing photos from Wikimedia Commons, credited in `photo_credits.md`
- `demo_listings_thrift.sql`: 13 more thrift-style listings

The photo scripts link to Wikimedia. Afterwards, run `tinyclip-space/.venv/bin/python supabase/copy_demo_photos_to_storage.py` to copy them into the `listing-photos` bucket (needs the service-role key in `tinyclip-space/.env`), then run `backfill.py` (below) to index them.

</details>

<details><summary><b>Photo search setup</b> (already done on the shared project)</summary>

1. Run `supabase/migrations/20261106000000_tinyclip_photo_search.sql`.
2. Deploy the service on Render (free): **New → Blueprint**, pick this repo; it reads `render.yaml`. Enter `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `INDEX_SECRET` (any long random string). The first build takes about 10 minutes (it exports the model to ONNX).
3. Put the service's URL in `app.json` → `expo.extra.tinyclipUrl`.
4. Store the same URL and secret in Vault so new listings get indexed:
   ```sql
   select vault.create_secret('https://<service>.onrender.com', 'tinyclip_url');
   select vault.create_secret('<INDEX_SECRET>', 'tinyclip_index_secret');
   ```
5. Index existing listings from your computer (needs PyTorch once, to export the model):
   ```bash
   cd tinyclip-space && python3 -m venv .venv
   .venv/bin/pip install -r requirements.txt -r requirements-export.txt
   .venv/bin/python export_onnx.py
   cp .env.example .env   # fill in the values
   .venv/bin/python backfill.py
   ```
   Run `backfill.py` again after bulk photo changes. It skips photos already indexed.

The free Render service sleeps after 15 minutes, and the first search after a nap can take up to about a minute. To run it locally, run `.venv/bin/uvicorn app:app --host 0.0.0.0 --port 7860` in `tinyclip-space/` and set `EXPO_PUBLIC_TINYCLIP_URL` (use your computer's local IP from a phone on the same network).

</details>

<details><summary><b>Payments setup (Stripe)</b></summary>

Off by default: people pay each other at pickup. In-app payments use Stripe in **sandbox mode only** until
we decide to go live. Lendr is the merchant of record: it charges the borrower or buyer, holds the money until
the handoff, then sends the lender's price to their Stripe connected account. Lendr keeps the service fee
and the sales tax. Lenders and buyers never see a secret key; it lives only in Edge Function secrets.

| When | What happens |
| --- | --- |
| Lender or seller taps **Accept** | `payments` charges the saved card (price + fee + tax), then accepts |
| Borrower accepts a counter-offer | Charged like Accept (it confirms the borrow) |
| New dates accepted on a paid borrow | Extra days charged, or dropped days refunded |
| Pickup code entered | Lender's price is transferred to them |
| Cancelled or missed pickup | Full refund |
| Returned late | Late fee charged to the saved card, all to the lender |
| Reported lost | Missing-item fee charged, all to the lender (refunded if it turns up) |
| Seller accepts a buy | Buyer's card is charged (price + fee + tax) |
| Buyer enters the seller's pickup code | Seller is paid |

If an automatic fee charge fails, the borrower sees **Pay** on the borrow screen. A lender who hasn't set
up payouts yet gets paid when they finish (**Profile → Payments & payouts**).

To turn it on (Stripe Dashboard in the **Lendr sandbox**):

1. **Connect**: finish the platform setup and, under *Platform profile*, accept that Lendr is responsible
   for losses (refunds and disputes on lenders' accounts). Turn on Radar for fraud screening.
2. **Tax**: set the head office address and add a Texas sales tax registration. Have a tax advisor confirm
   the tax codes for clothing rentals and the service fee (`STRIPE_TAX_CODE_*` secrets).
3. **Database**: run `supabase/migrations/20261117000000_stripe_payments.sql`, then
   `20261126000000_proposal_payments.sql`, then `20261207000000_sale_pickup_payments.sql` (after the sale pickup
   migration). In Vault, add
   `payment_events_url` (`https://<project-ref>.supabase.co/functions/v1/payment-events`) and
   `payment_events_secret` (a long random string).
4. **Edge Functions**:
   ```bash
   supabase secrets set STRIPE_SECRET_KEY=sk_test_… PAYMENT_EVENTS_SECRET=<same random string> \
     STRIPE_TAX_ENABLED=true   # once step 2 is done
   supabase functions deploy payments
   supabase functions deploy payment-events --no-verify-jwt
   supabase functions deploy stripe-webhook --no-verify-jwt
   ```
5. **Webhook**: in Developers → Webhooks, add `https://<project-ref>.supabase.co/functions/v1/stripe-webhook`
   with `payment_intent.succeeded`, `payment_intent.payment_failed`, `setup_intent.succeeded`,
   `charge.refunded`, `charge.dispute.created`, `charge.dispute.closed`. Then run
   `supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_…`.
6. **App**: set `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` and set `FEES_CHARGED = true` in `src/lib/fees.ts`. Saving
   a card works in Expo Go (it includes the Stripe SDK); if the payouts screen doesn't load there, use a
   development build (`npx expo run:ios`). Neither works on web, which points people to the phone app.
7. Last, so accepting requires payment: `update payment_settings set required = true;`

**After applying any new migration:** a migration that replaces `accept_rental`, `accept_sale` or
`respond_to_rental_proposal` must keep its payment check, or people could accept without paying. Run this in the
SQL Editor; all three should be `true`:

```sql
select
  position('assert_paid' in pg_get_functiondef('public.accept_rental(uuid)'::regprocedure)) > 0 as accept_rental,
  position('assert_paid' in pg_get_functiondef('public.accept_sale(uuid)'::regprocedure)) > 0 as accept_sale,
  position('payment_cleared_at' in pg_get_functiondef('public.respond_to_rental_proposal(uuid,boolean)'::regprocedure)) > 0 as respond_to_rental_proposal;
```

Test cards: `4242 4242 4242 4242` succeeds; `4000 0000 0000 0341` saves fine but declines when charged (to
test a failed late fee). Pricing lives in `src/lib/fees.ts`, with a copy for the server in
`supabase/functions/_shared/fees.ts`; a test keeps them in step.

</details>

<details><summary><b>AI triage setup</b> (already done on the shared project)</summary>

1. Get a free key at [Google AI Studio](https://aistudio.google.com/apikey) (team Gmail).
2. In Supabase → **Edge Functions → Secrets**, add `GEMINI_API_KEY` and `AI_REVIEW_SECRET` (any long random string).
3. Deploy with JWT verification off, since the database signs its calls with `AI_REVIEW_SECRET`:
   `npx supabase functions deploy ai-review --no-verify-jwt`
4. In the SQL Editor, store the function's URL and the same secret in Vault as `ai_review_url` and `ai_review_secret`.

</details>

<details><summary><b>Accounts and services</b></summary>

Everything runs on free tiers. Keys and passwords never go in this repo. They live in each service's dashboard, in Supabase secrets, or in your own `.env.local`.

| Service | What it's for | How to get in |
|---|---|---|
| Team Gmail, `lendr.team@gmail.com` | Shared team inbox. Supabase sends sign-up and password-reset emails from it, using a Gmail app password. Also the login for Expo, Google AI Studio and Stripe. | Ask Audrey for the login |
| [Supabase](https://supabase.com/dashboard) | Database, sign-in, photo storage, the `ai-review` Edge Function, and secrets (Vault and Edge Function secrets) | Ask Audrey to add you to the project |
| [Vercel](https://vercel.com), project `lendr` | Hosts the website at `lendr-topaz.vercel.app`. Deploy with `npm run deploy:web` (see [Run it locally](#run-it-locally)). | Ask Audrey for access |
| [Render](https://dashboard.render.com) | Hosts photo search at `https://lendr-tinyclip.onrender.com`. Free tier, so it sleeps after 15 minutes. | Ask Audrey for access |
| [Google AI Studio](https://aistudio.google.com/apikey) | The free Gemini API key used by AI triage | Team Gmail |
| [Expo](https://expo.dev), account `lendr-team` | Future app builds (EAS). Builds aren't set up yet. | Team Gmail |
| [Stripe](https://dashboard.stripe.com) | In-app payments. The account exists, but nothing is built yet (TEC-37). Use **test mode**. | Team Gmail |
| [GitHub](https://github.com/deagonlol/Lendr), `deagonlol/Lendr` | Code. The repo used to be called DAM-Fashion and the old URL still redirects. | Ask Atharva to add you |
| [Linear](https://linear.app/dam-fashion) | Tasks, on the **Tech** team (`TEC-*`). The workspace is still named DAM Fashion. | Ask a teammate for an invite |
| [Figma](https://www.figma.com/design/nY5wtwPCkdtW4VrOEpdci4/Wireframes) | Designs (the Wireframes file) | Ask the design team |

Email confirmation by code is built, but UT's mail filter has been blocking our emails, so check the Supabase setting before relying on it.

</details>

<details><summary><b>Where each secret lives</b></summary>

| Secret | Where it's set | Used by |
|---|---|---|
| `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Your `.env.local` (from Supabase → **Connect**) | The app. These are safe to ship in the app. |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `INDEX_SECRET` | Render → the service's **Environment**, and `tinyclip-space/.env` for local scripts | Photo search service |
| `tinyclip_url`, `tinyclip_index_secret` | Supabase **Vault** | Trigger that indexes new listing photos |
| `GEMINI_API_KEY`, `AI_REVIEW_SECRET` (optional: `GEMINI_MODEL`, `GEMINI_FALLBACK_MODEL`) | Supabase → **Edge Functions → Secrets** | `ai-review` function |
| `ai_review_url`, `ai_review_secret` | Supabase **Vault** | Trigger that sends new reports and appeals to `ai-review` |
| `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` (`pk_test_…`) | Your `.env.local` (from Stripe → **Developers → API keys**, sandbox) | The app. Safe to ship. |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `PAYMENT_EVENTS_SECRET` (optional: `STRIPE_TAX_ENABLED`, `STRIPE_TAX_CODE_*`) | Supabase → **Edge Functions → Secrets** | `payments`, `payment-events`, `stripe-webhook` functions. Never in the app. |
| `payment_events_url`, `payment_events_secret` | Supabase **Vault** | Trigger that sends borrow and sale status changes to `payment-events` |
| Gmail app password | Supabase → **Authentication → Emails → SMTP** (`smtp.gmail.com`, port 587) | Sign-up and password-reset emails |

The service-role key bypasses every database rule, and the Stripe secret key moves money. Keep both out of the app, out of git, and out of chat.

</details>

<details><summary><b>Project structure</b></summary>

```
src/
  app/              Screens. Every file is a route (Expo Router).
    (tabs)/         Home, Closet, Lend, Inbox, Orders
    admin/          The team's report queue
    _layout.tsx     Root stack and the signed-in / signed-out guard
  components/       Shared UI (cards, forms, calendar, buttons…)
  hooks/            React hooks over the data stores
  lib/
    supabase.ts     Supabase client
    fees.ts         Pricing rules
    data/           All app logic, one file per area (rentals, sales, listings, moderation,
                    search…). Rules are pure functions with tests in data/__tests__/;
                    the async functions save to Supabase.
  constants/
    theme.ts        Colors and fonts (from the team Figma)
assets/images/      App icon, splash, favicon and wordmark, as the app uses them
assets/brand/       Full logo set (SVG and PNG). Lime #9BA215, black #111311.
tinyclip-space/     TinyCLIP photo search service (Docker, deployed on Render via render.yaml)
supabase/
  migrations/       Schema, policies and functions, in run order
  functions/        Edge Functions (ai-review)
  seed.sql          Test accounts and listings
demo/               Demo video
```

</details>

<details><summary><b>Working together</b></summary>

- **Tasks:** [Linear](https://linear.app/dam-fashion), **Tech** team (`TEC-*`). Make an issue for anything you build, and mark it Done when it's pushed.
- **Designs:** the [Wireframes](https://www.figma.com/design/nY5wtwPCkdtW4VrOEpdci4/Wireframes) file in Figma.
- **Branches:** branch off `main` and open a pull request. Don't commit straight to `main`.
- **Database changes:** add a new, dated file to `supabase/migrations/`, and say in the commit message whether it's been run on the shared project. Don't edit old migrations.
- **Native folders:** `ios/` and `android/` are generated, so don't create or edit them. Configure native behavior in `app.json`.

</details>

---

<p align="center"><img src="assets/brand/lendr-mark-green.svg" alt="" width="40"><br><sub><b>Style worth sharing.</b></sub></p>
