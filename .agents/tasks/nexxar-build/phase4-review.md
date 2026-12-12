# Phase 4 Review — Nexxar

**Verdict: CHANGES_REQUESTED**

---

## Build Evidence

Commit `4882dc7` records: `npm run build — ✓ Compiled successfully, TypeScript passed, 48 pages generated`. Accepted as-is per review instructions.

---

## Checklist Results

| # | Item | Result |
|---|------|--------|
| 1 | `next build` passed | ✅ |
| 2 | All route groups present | ✅ `(attendee)` `(organizer)` `(volunteer)` `(admin)` `(auth)` |
| 3 | `firestore.rules` with server-only write rules for orders/tickets/ledger | ✅ |
| 4 | `firestore.indexes.json` at repo root | ✅ |
| 5 | Paystack webhook: signature verified, idempotent, single-transaction fulfillment | ✅ |
| 6 | QR ticket flow: checkout → webhook → ticket in Firestore with HMAC token → SendGrid email | ✅ |
| 7 | `QRScanner.tsx` with `BarcodeDetector` / jsQR fallback | ✅ |
| 8 | `public/manifest.json` and `public/sw.js` | ✅ |
| 9 | `.env.example` with all required vars including `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` | ✅ |
| 10 | No hardcoded secrets | ✅ (fallback strings present but no real credentials) |
| 11 | Admin routes protected by admin claim check | ✅ Middleware + API routes both check `decoded.admin === true` |
| 12 | Volunteer routes protected; volunteers only access assigned events | ❌ **BLOCKER** |
| 13 | Check-in endpoint uses Firestore transaction (atomic, prevents duplicate) | ✅ |
| 14 | Refund route verifies organizer ownership before calling Paystack | ❌ **BLOCKER** |
| 15 | No TypeScript `any` on critical paths | ✅ |
| 16 | Sentry config files present | ✅ `sentry.client.config.ts`, `sentry.server.config.ts`, `sentry.edge.config.ts` |
| 17 | Rate limiting on checkout and scan endpoints | ✅ |

---

## Blockers

### B1 — Manual check-in is completely non-functional (HIGH)

**Files:** `src/app/api/checkin/route.ts` lines 52–67; `src/app/(volunteer)/events/[eventId]/scan/page.tsx` lines 153–163; `src/app/(volunteer)/events/[eventId]/guests/page.tsx` lines 86–99.

The check-in API always parses `qrToken` as `{ticketId}|{hmac}`. When `indexOf("|") === -1` it returns `{ result: "invalid", message: "Malformed token" }` and writes an audit log — no check-in occurs.

Both manual paths send a bare ticket ID with no pipe separator:

```ts
// scan/page.tsx line 159
qrToken: ticketId, // server will handle lookup by ticketId via manual path
scanMethod: "manual",

// guests/page.tsx line 93
qrToken: ticketId,
scanMethod: "manual",
```

The API has no special handling for `scanMethod === "manual"`. Every manual check-in attempt returns `invalid` to the user. This breaks the core event-day feature described in the PRD (Section 1.1: "manually by searching a name") and check-in success-rate metric (99%+ target).

**Fix:** Either (a) add a code path in the API that handles `scanMethod === "manual"` by looking the ticket up directly by `ticketId` after verifying the caller is authorized for the event, or (b) fetch the stored `qrToken` from Firestore server-side when manual is detected and perform the HMAC check against it. The clients should not need to know the HMAC.

---

### B2 — Refund route does not verify organizer owns the order (HIGH)

**File:** `src/app/api/refunds/route.ts` lines 13–19.

The route checks `decoded.organizer === true` but never compares `decoded.uid` against `order.organizerId`. Any authenticated organizer can refund any other organizer's paid order:

```ts
const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
if (decoded.organizer !== true && decoded.admin !== true) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
// decoded.uid is never compared to order.organizerId
```

The order is fetched and immediately passed to Paystack's refund API. This lets a competing organizer cancel another organizer's ticket sales. PRD requirement (Section 5.9/PAY5): refunds are under organizer control for their own events only.

**Fix:** After loading the order, add:
```ts
if (decoded.admin !== true && decoded.uid !== order.organizerId) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```

---

### B3 — Payout route allows any organizer to divert funds to any other organizer's bank account (HIGH)

**File:** `src/app/api/payouts/route.ts` lines 13–19, 32–40, 69–72.

The route accepts `organizerId` from the request body and initiates a Paystack transfer to that organizer's registered bank subaccount. It never checks that the caller owns the target organizer profile:

```ts
if (decoded.organizer !== true && decoded.admin !== true) { ... }
// ...
const { organizerId, amountKobo } = body;
// org.paystackSubaccountCode is used as the transfer recipient — belongs to body.organizerId
```

An authenticated organizer can POST `{ organizerId: "<victim_id>", amountKobo: 10000000 }` to trigger a Paystack transfer to the victim's bank from the platform balance. This is a fund-diversion attack path.

**Fix:** Add an ownership check before the Paystack call:
```ts
if (decoded.admin !== true && decoded.uid !== org.ownerId) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```

---

### B4 — Volunteer check-in endpoints do not scope to assigned events (HIGH)

**Files:** `src/app/api/checkin/route.ts` lines 23–32; `src/app/api/checkin/search/route.ts` lines 11–24; `src/app/api/events/[eventId]/volunteers/route.ts` line 87.

Both `/api/checkin` (POST) and `/api/checkin/search` (GET) check only that the caller has the `volunteer` custom claim. Neither verifies the caller is assigned to the specific `eventId` in the request. Any volunteer at any event can scan tickets for — and retrieve the full attendee list of — events they have no assignment to.

The root cause is that volunteer assignment (`setCustomUserClaims`) sets only `{ volunteer: true }` with no `eventIds` array:

```ts
await adminAuth.setCustomUserClaims(userId, { volunteer: true });
```

The Firestore rules correctly scope checkins by `token.eventIds`, but both endpoints use the Admin SDK and bypass Firestore rules entirely.

PRD requirement: "Volunteers can only access their assigned events." (Section 3, Volunteer role; Section 5.1 AUTH4).

**Fix:** Store assigned event IDs in the custom claim:
```ts
// When assigning a volunteer, merge the new eventId
const existing = (await adminAuth.getUser(userId)).customClaims ?? {};
const eventIds: string[] = [...new Set([...(existing.eventIds ?? []), eventId])];
await adminAuth.setCustomUserClaims(userId, { ...existing, volunteer: true, eventIds });
```
Then in both check-in endpoints verify:
```ts
const eventIds: string[] = decoded.eventIds ?? [];
if (!eventIds.includes(eventId)) {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}
```
(Admin and organizer callers should bypass this check.)
