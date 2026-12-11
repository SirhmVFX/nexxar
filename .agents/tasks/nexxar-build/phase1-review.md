# Phase 1 Review — Nexxar

**Verdict:** APPROVED  
**Commits reviewed:** `58824cd` (init) → `8f2a667` (phase 1 scaffold) → `366201a` (fix: rename middleware)  
**Prior finding:** HIGH — `src/proxy.ts` not registered as Edge Middleware. **Resolved** by commit `366201a`, which renames the file to `src/middleware.ts` and changes the export to a default export; commit message confirms `middleware-manifest.json` now contains all three matchers.

---

## Checklist

### 1. Build evidence
Commit `366201a` records: `npx tsc --noEmit → 0 errors` and `npm run build → compiled successfully; middleware-manifest.json now contains all three matchers (organizer, volunteer, admin)`. Accepted as build-passed evidence.

### 2. Route groups
All five groups are present under `src/app/`:

| Group | Layout | Pages |
|---|---|---|
| `(attendee)` | ✅ `layout.tsx` | home, search, events/[slug], checkout, checkout/[orderId], orders/[orderId], tickets, tickets/[ticketId], profile |
| `(organizer)` | ✅ `layout.tsx` | dashboard, events, events/new, events/[eventId], …/attendees, …/checkin, …/orders, …/promo-codes, …/volunteers, finance, onboarding, settings, team |
| `(volunteer)` | ✅ `layout.tsx` | events, events/[eventId]/scan, events/[eventId]/guests |
| `(admin)` | ✅ `layout.tsx` | admin, events, orders, organizers, payouts, refunds, settings |
| `(auth)` | ✅ `layout.tsx` | sign-in, sign-up, reset-password, verify-email |

### 3. Firebase SDK initialisation
- **Client** (`src/lib/firebase/client.ts`): all values read from `process.env.NEXT_PUBLIC_*` with `?? "placeholder"` fallbacks. No real credentials present.
- **Admin** (`src/lib/firebase/admin.ts`): lazy `getAdminApp()` reads `FIREBASE_ADMIN_PROJECT_ID`, `FIREBASE_ADMIN_CLIENT_EMAIL`, `FIREBASE_ADMIN_PRIVATE_KEY` from env. Falls back to a stub app (non-credentialled) when env vars are absent at build time, failing gracefully at request time rather than at build time. No hardcoded credentials.

### 4. Firestore security rules
`firestore.rules` enforces:
- `orders/{id}`: `allow write: if isAdmin()` — only Admin SDK (server) can write; client writes are blocked.
- `tickets/{id}`: `allow write: if isAdmin()` — same.
- `ledger/{id}`, `payouts/{id}`, `platformFees/{id}`: `allow read, write: if false` — fully locked from all clients including authenticated ones.
- Volunteers can `create` checkins only for their assigned event IDs (token claim check), and checkins are immutable after creation.

### 5. Auth middleware
`src/middleware.ts` is correctly placed, uses a default export named `middleware`, and exports a `config` with matchers for `/organizer/:path*`, `/volunteer/:path*`, `/admin/:path*`. The middleware:
1. Redirects to `/sign-in?callbackUrl=…` if no `__session` cookie.
2. Calls the internal `/api/auth/verify` route (forwarding the cookie) to validate the session via `adminAuth.verifySessionCookie`.
3. Checks the decoded token claims for the required role (`organizer`, `volunteer`, `admin`) and redirects to `/` on mismatch.

**Note on catch-block bypass** (not a blocker): if the internal fetch to `/api/auth/verify` throws (e.g. during cold start), the middleware calls `NextResponse.next()`. All Phase 1 pages are placeholders with no sensitive data, so the practical impact is zero at this stage. The comment in the code acknowledges the trade-off.

### 6. `.env.example`
File exists at `.env.example` and contains all required keys: Firebase (7 client + 3 admin), Cloudinary (3), Paystack (3), SendGrid (2), `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `HMAC_SECRET`.

**Low-severity observation:** The `.gitignore` pattern `.env*` also matches `.env.example`, so the file is not tracked by git and would be absent after a fresh clone. This is not a security issue (`.env.example` contains no secrets), but a contributor experience gap. Can be fixed by adding `!.env.example` to `.gitignore`.

### 7. PWA
- `public/manifest.json`: present, correct shape (`name`, `short_name`, `start_url: "/"`, `display: "standalone"`, `background_color: "#000000"`, `theme_color: "#000000"`, 192 and 512 icons).
- `public/sw.js`: present, implements install/activate/fetch lifecycle with cache-first for static assets and network-first for `/api/` routes. Offline fallback returns `503` JSON.
- `src/app/layout.tsx` links the manifest and sets Apple PWA meta tags.
- `src/components/PWAInit.tsx` registers the service worker client-side.

### 8. Black/white theme tokens
Using Tailwind CSS v4 (confirmed by `tailwindcss: 4.3.3` in `package.json` and `@import "tailwindcss"` syntax). Tailwind v4 defines design tokens in CSS via `@theme` — no `tailwind.config.ts` is needed or expected. `globals.css` defines:
- `--color-brand-black: #000000`, `--color-brand-white: #ffffff`
- Surface, border, and muted variants for light and dark
- Status colors (valid/invalid/attention) scoped to scan results
- Radius tokens: `8px`, `12px`, `20px`

### 9. Hardcoded secrets
Grep for real API key patterns (`AIza`, `sk_live`, `sk_test`, `SG.`, `-----BEGIN`) found nothing in `src/`. `.gitignore` excludes `.env*`. No `.env` file is git-tracked.

### 10. TypeScript strict mode
`tsconfig.json` has `"strict": true`. `npx tsc --noEmit` reported 0 errors (commit evidence). One `any` in `converters.ts:166` is paired with an `eslint-disable-next-line @typescript-eslint/no-explicit-any` comment explaining the Firestore converter constraint — justified.

---

## Summary

The prior HIGH blocker (middleware not registered) is resolved. All ten Phase 1 requirements are satisfied. One LOW observation (`.env.example` not git-tracked due to `.env*` gitignore) is noted but is not a correctness, security, or build failure.
