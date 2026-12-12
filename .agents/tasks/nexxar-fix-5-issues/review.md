# Review: `fix: manual checkin, refund/payout ownership, volunteer scoping, free ticket checkout`

Commit: `b3bf5aa`

## Fix 1 — B1: Manual check-in always returns `invalid` ✅

The `scanMethod === "manual"` branch is added at the top of `src/app/api/checkin/route.ts` (line 53). It:

- (a) Verifies the caller is an organizer owning the event, an admin, or a volunteer whose `decoded.eventIds` includes the event (lines 69–87).
- (b) Looks up the ticket by `manualTicketId` via `adminDb.collection("tickets").doc(manualTicketId)` (line 89).
- (c) Verifies `ticket.eventId !== eventId` inside the transaction (line 114).
- (d) Runs the same Firestore transaction without HMAC check (lines 93–168).
- (e) Returns the same result shape `{ result, attendeeName, ticketTypeName, checkInTime }` (lines 164–167).

The implementation makes two calls to `verifySessionCookie` for the manual path (initial auth check + re-read for `decodedForManual`). This is redundant but correct — the second call verifies the same live cookie and is not exploitable.

**PASS**

---

## Fix 2 — B2: Refund has no organizer ownership check ✅

`src/app/api/refunds/route.ts` hoists `decoded` outside the try block (line 12) and adds after loading the order document (lines 39–41):

```ts
if (decoded.admin !== true && decoded.uid !== order.organizerId) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```

This exactly matches the required guard. The check runs before the Paystack refund call.

**PASS**

---

## Fix 3 — B3: Payout route allows fund diversion ✅

`src/app/api/payouts/route.ts` hoists `decoded` outside the try block (line 13) and adds after loading the organizer document (lines 49–51):

```ts
if (decoded.admin !== true && decoded.uid !== org.ownerUid) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```

This exactly matches the required guard and runs before the Paystack transfer call.

**PASS**

---

## Fix 4 — B4: Volunteers can access any event ✅

**volunteers/route.ts:** `setCustomUserClaims` now reads existing claims from `adminAuth.getUser(userId)`, merges `eventId` into the `eventIds` array (deduped), and preserves all existing claims (lines 86–99). Correct.

**checkin/route.ts (manual path):** Lines 80–87 check `decoded.eventIds?.includes(eventId)` when `decoded.volunteer === true`, with bypass for admin and owning organizer. Correct.

**checkin/route.ts (QR path):** Lines 194–210 add a volunteer scoping block: volunteers without admin are checked against `decoded.eventIds`. Organizers owning the event are bypassed via a Firestore lookup. Correct.

**checkin/search/route.ts:** Lines 22–38 add the same volunteer event-scoping check for the GET search route. Correct.

**PASS**

---

## Fix 5 — Free tickets / zero-total checkout ❌ BLOCKER

### B5-1: Redirect targets a non-existent route

**File:** `src/app/(attendee)/checkout/page.tsx`, line 177  
**Evidence:**

```ts
router.push(`/checkout/success?orderId=${freeData.orderId as string}`);
```

There is no page at `/checkout/success`. The existing success page is the dynamic route at `src/app/(attendee)/checkout/[orderId]/page.tsx`, which is reached via `/checkout/<orderId>` (the path the Paystack success callback uses on line 197: `router.push(\`/checkout/${data.orderId}\`)`).

A free-ticket buyer will be redirected to a 404 page after completing checkout. Their tickets are issued correctly server-side, but they never see a confirmation.

**Correction:** Change the redirect to `/checkout/${freeData.orderId as string}` to match the existing success page, consistent with the Paystack path.

---

### Free-complete endpoint itself ✅

- Route file exists at `src/app/api/checkout/free-complete/route.ts`.
- Caller ownership is verified: authenticated users must own the order; unauthenticated requests are blocked if the order has a `userId` (lines 46–55).
- Server-side `order.totalKobo !== 0` check prevents bypassing payment for paid orders (lines 42–45).
- Firestore transaction atomically marks order `status: "paid"`, issues HMAC-signed QR tickets, writes ledger entries, and releases the reservation (lines 128–189).
- Idempotency guard inside transaction prevents double-fulfillment (line 141).
- Confirmation email is sent with error suppression (lines 192–232).
- Response shape `{ orderId, tickets }` matches requirements (lines 234–241).

The `priceSummary.totalKobo === 0` check in the client is sourced from a URL query param (tamper-able), but the server-side `order.totalKobo !== 0` guard makes this safe — a tampered client param will invoke the endpoint but be rejected.

**PASS** (endpoint itself); **FAIL** (redirect destination).

---

## TypeScript / Build

Commit message records `npx tsc --noEmit exit 0; npm run build exit 0`. No re-run was performed per instructions.

---

## Summary

One blocker remains: the free-ticket checkout redirect goes to `/checkout/success?orderId=...` which has no matching page. All other fixes are correctly implemented.
