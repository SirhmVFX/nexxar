# Phase 2 Review — Nexxar

Commits reviewed: `6b84f64` (fix: PAY3 Paystack fee row) on top of `3bbe5e0` (feat: phase 2).

---

## 1. Build verification

Both commits record `npx tsc --noEmit → 0 errors` and `npm run build → compiled successfully` in their commit bodies. The phase 2 commit notes 35 pages/routes generated; a later phase 1 fix commit notes 39 routes. Build requirement satisfied.

---

## 2. Firestore TypeScript types (`src/lib/db/types.ts`)

All required collections are covered:

| Collection | Interface |
|---|---|
| `users` | `User` |
| `organizers` | `Organizer` |
| `events` | `Event` |
| `events/{id}/ticketTypes` | `TicketType` |
| `orders` | `Order` + `OrderItem` |
| `tickets` | `Ticket` |
| `checkins` | `CheckIn` |
| `promoCodes` | `PromoCode` |
| `ledger` | `LedgerEntry` |

Every money field uses integer kobo (`priceKobo`, `subtotalKobo`, `platformFeeKobo`, `paystackFeeKobo`, `totalKobo`, `unitPriceKobo`, `promoDiscountKobo`, `amountKobo`). No floats in money positions. `PromoCode.discountValue` is typed `number` with a comment "percentage 0–100 or kobo amount"; the fixed-discount path in the validate route treats it as kobo (`discountKobo = Math.min(promo.discountValue, base)` where `base = subtotalKobo`), which is consistent.

---

## 3. Organizer onboarding stepper

`src/components/organizer/OrganizerOnboardingWizard.tsx` implements a 4-step stepper (Profile → Bank Details → Review → Done) as stated in the commit message.

- **Cloudinary image upload**: `CloudinaryUpload` component used for both logo (1:1) and banner (16:9) on the Profile step. The component uploads via the Cloudinary unsigned preset API and stores the returned URL in component state.
- **Paystack bank verification**: Step 1 fetches the bank list from `/api/organizers/banks` (proxied, 1-hour cache). On account number blur it calls `/api/organizers/verify-bank` which proxies `GET /bank/resolve` to Paystack using the server-side `PAYSTACK_SECRET_KEY`. On form submit it calls `/api/organizers/create-subaccount` which creates a Paystack subaccount (80% split to organizer, 20% to platform) and writes the result to Firestore via Admin SDK.

Requirements ORG1 and ORG2 satisfied.

---

## 4. API routes — Admin SDK only

Every API route under `src/app/api/` imports exclusively from `@/lib/firebase/admin` (`adminDb`, `adminAuth`). The client SDK (`src/lib/firebase/client.ts`) exports `auth` and `db`, but `db` is never imported outside of `client.ts` itself — all Firestore reads and writes go through `adminDb`. Confirmed by grep across all `.ts`/`.tsx` files.

---

## 5. Event creation wizard — 5 steps, price in NGN stored as kobo

`src/components/organizer/EventCreationWizard.tsx` defines `STEPS = ["Basics", "Details", "Tickets", "Settings", "Review"]` — exactly 5 steps with a matching `StepIndicator`.

Price input: each ticket type uses `priceNGN: z.number().min(0)` in the Zod schema and an `<input type="number" step={100}>` labelled "Price (₦)". The API route (`POST /api/events`) converts on write: `const priceKobo = Math.round((tt.priceNGN ?? 0) * 100)`. The `PATCH /api/events/[eventId]/ticket-types` route applies the same conversion. No float price values reach Firestore.

---

## 6. Event detail page — server-rendered, `generateMetadata`

`src/app/(attendee)/events/[slug]/page.tsx` has no `"use client"` directive; it is a React Server Component. It exports `generateMetadata` returning:

- `title`: `{event.title} — Nexxar`
- `description`: HTML-stripped event description, truncated to 160 chars
- `openGraph`: title, description, cover image, type `"website"`
- `twitter`: `summary_large_image` card, title, description, cover image

SEO/OG/Twitter requirement DIS6 satisfied.

---

## 7. Ticket selector price breakdown

`src/components/events/TicketSelector.tsx` (the commit under review) renders:

1. **Subtotal** — sum of `priceKobo × quantity` for selected ticket types
2. **Discount** — shown conditionally when `discountKobo > 0`
3. **Paystack fee** — shown conditionally when `paystackFeeKobo > 0`
4. **Total** (bold, border-top) — `postDiscountKobo + paystackFeeKobo`

The `calcPaystackFeeKobo` helper: `Math.round(amountKobo * 0.015) + 10000`, capped at `200000`. Arithmetic verified: `amountKobo * 0.015` equals `amountNGN * 0.015` expressed in kobo, so the percentage is correct. The ₦100 flat addition (`10000` kobo) and ₦2000 cap (`200000` kobo) are correct. The function returns `0` for `amountKobo === 0`, correctly waiving the fee on fully-discounted orders (guarded upstream by `Math.max(0, subtotal - discount)`).

Requirement PAY3 satisfied. The 20% platform fee is not shown to buyers — consistent with the PRD's business model (it is taken from the organizer's split, not added to the buyer's total).

---

## 8. Promo code validation endpoint

`POST /api/promo-codes/validate` queries Firestore via Admin SDK, checks expiry, usage limit, and applicable ticket types, then computes `discountKobo` as either a percentage of `subtotalKobo` or a fixed kobo amount capped at the subtotal. Returns `{ valid, promoCodeId, discountKobo, ... }`. The `discountKobo` field is an integer by construction (`Math.round` for percentage, integer comparison for fixed). Requirement TKT7 satisfied.

---

## 9. No direct client writes to `orders`, `tickets`, or ledger

Confirmed by source inspection: no `setDoc`, `addDoc`, `updateDoc`, `writeBatch`, or `runTransaction` calls appear in any file outside `src/app/api/`. The client SDK's `db` export is defined in `client.ts` but never imported elsewhere. Phase 2 introduces no order/ticket/ledger creation paths at all (those belong to Phase 3 checkout), so there is nothing to verify beyond the absence of premature writes — confirmed.

---

## 10. No hardcoded secrets

All secrets (`PAYSTACK_SECRET_KEY`, `FIREBASE_ADMIN_*`, `CLOUDINARY_*`, `HMAC_SECRET`, `SENDGRID_API_KEY`) are accessed exclusively via `process.env.*`. No literal key strings appear in source. The `.env.example` file lists all required variables with empty values. No `.env.local` is committed.

---

## Summary

No blockers found. All ten verification items pass.
