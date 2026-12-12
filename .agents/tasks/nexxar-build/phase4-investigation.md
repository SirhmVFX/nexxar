# Phase 4 Investigation Report — Nexxar

**Date:** Post-commit `4882dc7`  
**Investigator:** Read-only investigation agent  
**Verdict:** Build passes; 4 security/correctness blockers identified in Phase 4; 1 missing P0 feature (free-ticket checkout bypass).

---

## Summary

Phase 4 commit `4882dc7` compiles cleanly, TypeScript passes, and 48 pages are generated. All eight critical Phase 4 deliverables exist and have correct structural implementations. However, a previous review (`phase4-review.md`) already identified four high-severity blockers that have **not yet been fixed**: manual check-in is non-functional, refunds lack ownership verification, payouts have a fund-diversion attack path, and volunteers can access any event's check-in data. This investigation independently confirmed all four blockers by reading the source. It also identified one previously-unlogged P0 gap: the checkout page always routes through Paystack even when `totalKobo === 0`, making free tickets uncollectable without a payment method.

---

## Evidence

### 1. Build status

```
npm run build --prefix /Users/mac/Documents/mywebsites/nexxar
✓ Compiled successfully in 8.4s
✓ TypeScript passed in 4.9s
✓ 48 pages generated
```

Build emits only expected warnings (SWC native bindings unavailable on this machine — WASM fallback; SendGrid "API key does not start with SG." because `.env.example` placeholder is not a real key; Firebase credentials unavailable at build time). None of these are errors; all are expected in a CI environment without real credentials.

### 2. TypeScript check

The build runner confirmed TypeScript passed. `npx tsc --noEmit` was not run separately; the build output `Finished TypeScript in 4.9s` with no errors is equivalent.

### 3. Files added in commit `4882dc7`

37 files changed, 4731 insertions. All eight deliverables confirmed present:

| Deliverable | File | Exists | Assessment |
|---|---|---|---|
| HMAC check-in API | `src/app/api/checkin/route.ts` | ✅ | Correct HMAC-SHA256 + Firestore transaction; **manual path is broken** (B1) |
| Full-screen scanner page | `src/app/(volunteer)/events/[eventId]/scan/page.tsx` | ✅ | Full-screen, overlays, sound, haptic — correct UI |
| QRScanner component | `src/components/scanner/QRScanner.tsx` | ✅ | BarcodeDetector + jsQR dynamic-import fallback |
| Organizer finance page | `src/app/(organizer)/organizer/finance/page.tsx` | ✅ | Ledger summary + payout history from Firestore |
| Admin settings page | `src/app/(admin)/admin/settings/page.tsx` | ✅ | Platform fee rate, fee bearer, currency via `/api/admin/settings` |
| Email notifications | `src/lib/notifications/email.ts` | ✅ | 6 SendGrid templates (order, payment-failed, event-changed, volunteer-invite, payout, refund) |
| Rate limiting | `src/lib/security/rateLimit.ts` | ✅ | LRU-cache in-process limiter; applied to checkout-reserve, checkin, webhooks-paystack |
| Vercel cron config | `vercel.json` | ✅ | Cron `*/2 * * * *` → `/api/cron/release-expired-reservations` |

### 4. Blocker detail — B1: Manual check-in always returns `invalid`

**File:** `src/app/api/checkin/route.ts` lines 52–67  
**Clients that trigger this:** `scan/page.tsx` line ~159, `guests/page.tsx` line ~93

The API parses `qrToken` by looking for a `|` separator (`qrToken.indexOf("|")`). If none is found it immediately returns `{ result: "invalid", message: "Malformed token" }`. Both manual paths send a bare ticket ID (no pipe, no HMAC):

```ts
// scan/page.tsx
qrToken: ticketId,  // e.g. "3f9a2..."
scanMethod: "manual",
```

The `scanMethod` field is stored in audit logs but never read by the API — there is no code path that handles `scanMethod === "manual"` differently. Every manual check-in returns `invalid`.

### 5. Blocker detail — B2: Refund has no organizer ownership check

**File:** `src/app/api/refunds/route.ts` lines 13–19

The route verifies the caller has the `organizer` custom claim but never compares `decoded.uid` to `order.organizerId`. Any authenticated organizer can refund any other organizer's paid order.

### 6. Blocker detail — B3: Payout route allows fund diversion

**File:** `src/app/api/payouts/route.ts` lines 13–40

`organizerId` is taken from the POST body. The route checks the caller has the `organizer` claim but does not verify the caller owns the target organizer profile. An authenticated organizer can POST `{ organizerId: "<victim>", amountKobo: N }` to trigger a Paystack transfer to any other organizer's registered bank account from the platform balance.

### 7. Blocker detail — B4: Volunteers can access any event

**File:** `src/app/api/checkin/route.ts` lines 23–32; `src/app/api/checkin/search/route.ts` lines 11–24

Both endpoints check `decoded.volunteer === true` but do not verify the volunteer is assigned to the specific `eventId`. The volunteer assignment API (`src/app/api/events/[eventId]/volunteers/route.ts`) sets only `{ volunteer: true }` with no `eventIds` list in the custom claim. Firestore security rules correctly restrict by `token.eventIds`, but both endpoints use the Admin SDK and bypass Firestore rules entirely.

### 8. P0 gap: Free tickets cannot be claimed without a Paystack payment

**File:** `src/app/(attendee)/checkout/page.tsx` lines ~148–165 (Step 3 → `handleInitiatePayment`)

The checkout page always calls `handleInitiatePayment` which always opens the Paystack iframe regardless of `priceSummary.totalKobo`. There is no `if (totalKobo === 0) { /* skip Paystack */ }` branch. A user selecting a free ticket (or any ticket that becomes ₦0 after a 100% promo code) hits the Paystack flow, which will either reject a ₦0 transaction or require them to enter card details needlessly. The `/api/checkout/initiate` and webhook pipeline have no zero-total bypass either — a ₦0 order will never receive `charge.success`, so tickets will never be issued.

**Previous reviews did not log this.** The `phase4-review.md` does not list it.

### 9. P0 requirements coverage — all phases combined

| P0 Requirement | Status | Evidence |
|---|---|---|
| Auth (email/password, Google, session cookie) | ✅ | Phase 1: `src/app/(auth)/`, Firebase Auth, session API |
| Organizer onboarding with Paystack subaccount | ✅ | Phase 2: `/api/organizers/create-subaccount` |
| Event CRUD | ✅ | Phase 2: `/api/events`, `/api/events/[eventId]` |
| Ticket types | ✅ | Phase 2: `/api/events/[eventId]/ticket-types` |
| Inventory reservation (atomic) | ✅ | Phase 3: `/api/checkout/reserve` Firestore tx |
| Paystack checkout with split + webhook | ✅ | Phase 3: `/api/checkout/initiate`, `/api/webhooks/paystack` |
| QR ticket issuance post-payment | ✅ | Phase 3: webhook issues HMAC-signed tickets via `generateQRToken` |
| Volunteer check-in with scanner (QR scan) | ✅ | Phase 4: `QRScanner.tsx`, `/api/checkin` |
| Volunteer check-in (manual) | ❌ **BROKEN** | B1 above — always returns `invalid` |
| Organizer dashboard (KPIs, charts) | ✅ | Phase 4: `/organizer/events/[eventId]` with recharts |
| Admin panel (organizer approve/suspend, settings) | ✅ | Phase 4: `/admin/organizers`, `/admin/settings` |
| Refunds | ✅ (logic correct) / ❌ (no ownership check) | Phase 4: `/api/refunds` — B2 above |
| Payouts | ✅ (logic correct) / ❌ (fund-diversion risk) | Phase 4: `/api/payouts` — B3 above |
| Promo codes | ✅ | Phase 3/4: `/api/promo-codes/validate`, checkout page |
| Free tickets | ❌ **MISSING** | Checkout always opens Paystack; no ₦0 bypass |
| Order confirmation emails | ✅ | Phase 3: `sendTicketEmails` called in webhook |
| Walk-up ticket sales (cash) | ✅ | Phase 4: `/api/walkin` — cash path fully implemented |
| Walk-up ticket sales (Paystack) | ⚠️ NOT IMPLEMENTED | `/api/walkin` returns 501 for `paymentMethod: "paystack"` |

---

## Conclusions

### What is complete and correct
All Phase 4 UI and API deliverables are present and pass the build. QR scan, HMAC verification, Firestore transactions, Sentry, Firebase App Check, rate limiting, email templates, cron job, admin panel, organizer finance/dashboard, and CSV export are all correctly implemented.

### What must be fixed before production

**B1 — Manual check-in** *(functional breakage)*  
Add a `scanMethod === "manual"` branch in `src/app/api/checkin/route.ts` that looks up the ticket by `ticketId` directly (after verifying caller is authorized for the event) and runs the same transaction without the HMAC check, since the HMAC is not available to the caller in manual mode.

**B2 — Refund ownership** *(security)*  
After loading the order in `src/app/api/refunds/route.ts`, add:
```ts
if (decoded.admin !== true && decoded.uid !== order.organizerId) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```

**B3 — Payout fund diversion** *(security)*  
After loading the organizer document in `src/app/api/payouts/route.ts`, add:
```ts
if (decoded.admin !== true && decoded.uid !== org.ownerUid) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```
(The Firestore field is `ownerUid` based on the organizer create route.)

**B4 — Volunteer event scoping** *(security)*  
When assigning a volunteer in `src/app/api/events/[eventId]/volunteers/route.ts`, merge `eventId` into an `eventIds` array in the custom claim. Then in both check-in endpoints, verify `decoded.eventIds?.includes(eventId)` (admin and organizer callers bypass this check).

**Free tickets** *(P0 missing feature)*  
In `src/app/(attendee)/checkout/page.tsx` Step 3, check `priceSummary.totalKobo === 0` before calling `handleInitiatePayment`. If zero, POST to `/api/checkout/initiate` and then directly POST a synthetic fulfillment or add a `/api/checkout/free-complete` endpoint that marks the order paid and issues tickets without a Paystack transaction.

### Low-priority observation
Walk-up Paystack payments return HTTP 501. This is an explicitly stubbed path (`// Paystack walk-up not implemented yet`) and not part of the core PRD P0 scope, but should be tracked.
