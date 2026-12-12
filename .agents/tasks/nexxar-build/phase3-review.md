# Phase 3 Review — Nexxar (Pass 2)

## Build evidence

All three commits record `npx tsc --noEmit → 0 errors` and `npm run build → compiled successfully`. The final commit (`00db7a1`) confirms 56 routes including the new cron route.

---

## Prior-blocker verification

### B1 — `fulfillmentStatus` written outside the transaction

**RESOLVED.**  
`fulfillmentStatus: "fulfilled"` is now at line 147 of `src/app/api/webhooks/paystack/route.ts`, inside the `tx.update(orderRef, { status: "paid", paystackTransactionId, fulfillmentStatus: "fulfilled", updatedAt: now })` call that is part of `runTransaction`. The former standalone `adminDb.collection("orders").doc(order.id).update(...)` block at the end of `handleChargeSuccess` has been deleted (confirmed: no match for `adminDb.*orders.*update` or `.update.*fulfillment` outside the transaction body).

### B2 — No server-side sweep for expired reservations

**RESOLVED.**  
`src/app/api/cron/release-expired-reservations/route.ts` is present. It queries `reservations` where `status == "held"` and `expiresAt <= now`, then runs a per-document `runTransaction` that re-checks `status` inside the transaction (MVCC-safe), decrements `soldCount` via `FieldValue.increment(-quantity)` for each item, and marks the reservation `"released"`. `vercel.json` schedules it at `*/2 * * * *`. The route is protected by `CRON_SECRET` authorization.

---

## Full checklist (all items)

### 1. `next build` passed
**PASS.** Commit message: "npm run build → compiled successfully (56 routes including new cron route)."

### 2. Paystack webhook HMAC-SHA512 signature verification
**PASS.** `verifySignature` (route.ts lines 11–16) produces `HMAC-SHA512(PAYSTACK_WEBHOOK_SECRET, rawBody)` and compares it to `x-paystack-signature`. Check executes at lines 24–32, before `JSON.parse` and before any handler is called.

### 3. Webhook idempotency — duplicate `charge.success` does not create duplicate tickets
**PASS.** Two guards:
- Pre-transaction `if (order.status === "paid") return;` (line 74) catches the common case cheaply.
- Inside `runTransaction`: `tx.get(orderRef)` then `if (freshOrder.data()?.status === "paid") return;` (lines 141–142) enrolls the check in Firestore MVCC so concurrent deliveries cannot both complete the transaction body.

### 4. Amount verification before fulfillment
**PASS.** `if (order.totalKobo !== amountKobo)` (line 77) aborts with an error log before the transaction is entered.

### 5. All fulfillment steps inside a single Firestore transaction
**PASS.** Order status update (`status: "paid"`, `paystackTransactionId`, `fulfillmentStatus: "fulfilled"`), ticket creation, event `soldCount` update, ledger writes, and reservation conversion all happen inside the single `runTransaction` block (lines 137–216). Email send is outside but non-atomic and non-critical by design.

### 6. QR token HMAC-signed; verification function exists
**PASS.** `generateQRToken` (qr.ts line 7) uses `HMAC-SHA256(secret, "${ticketId}:${eventId}")`. `verifyQRToken` (line 19) uses `crypto.timingSafeEqual` after a length guard. Both functions are present and correct.

### 7. Fee calculation uses only integer kobo
**PASS.** `calculatePaystackFee` rounds via `Math.round(amountKobo * 0.015)` (line 29). `calculateFees` rounds platform fee via `Math.round(subtotalKobo * platformFeeRate)` (line 47). No unrounded float-kobo values are stored or returned.

### 8. 10-minute inventory reservation with auto-release
**PASS.** Reservation is created with `expiresAt = now + 10 * 60 * 1000` (reserve/route.ts line 62). Manual release is at `/api/checkout/release`. Server-side sweep (`/api/cron/release-expired-reservations`) runs every 2 minutes via Vercel cron, re-checks inside a transaction, and decrements inventory atomically. TKT9 satisfied.

### 9. Order has immutable `platformFeeRate` snapshot
**PASS.** `/api/checkout/initiate` stores `platformFeeRate: event.platformFeeRate ?? 0.2` on the order at creation time (line 86). `/api/walkin` does the same (line 108). The `Order` type declares `platformFeeRate: number` as a required field.

### 10. Walk-up cash route — creates order directly without Paystack
**PASS.** The `cash` branch of `/api/walkin/route.ts` runs entirely in a `runTransaction`: reads ticket type (with MVCC lock), checks inventory, creates order (`paystackFeeKobo: 0`, `status: "paid"`, `fulfillmentStatus: "fulfilled"`), creates tickets, increments `soldCount` via `FieldValue.increment`, and writes ledger entries. No Paystack API call is made.

### 11. Ticket detail page — wake lock and brightness boost
**PASS.** `navigator.wakeLock.request("screen")` is called in a `useEffect` (page.tsx lines 55–62) with cleanup `wakeLock?.release()` on unmount. A second `useEffect` (lines 65–70) sets `document.body.style.backgroundColor = "#ffffff"` and restores the previous value on unmount.

### 12. No `any` on money-handling code paths
**PASS.** `grep ": any"` across `fees.ts`, `webhooks/paystack/route.ts`, `checkout/reserve/route.ts`, `checkout/initiate/route.ts`, and `walkin/route.ts` returns only a comment in `walkin/route.ts` (not a type annotation). All money-handling parameters and return values are typed as `number`.

### 13. Webhook route excluded from CSRF protection
**PASS.** The Edge middleware (`src/middleware.ts`) matches only `/organizer/:path*`, `/volunteer/:path*`, and `/admin/:path*`. No CSRF token middleware is present. Next.js App Router adds no CSRF protection by default, so `/api/webhooks/paystack` receives raw POST bodies and `req.text()` returns the unmodified payload required for HMAC verification.

---

## Blockers

None.

---

## Verdict

**APPROVED.** Both prior blockers are resolved and no new blockers were found.
