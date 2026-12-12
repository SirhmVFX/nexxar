# UX Polish, Landing Page, and Brand Identity

This commit resolves three runtime crashes (Firebase Admin ADC spam, Sentry `CodeFrameColorMode` uncaughtException, missing Tailwind styles), delivers full UX polish across attendee, organizer, and volunteer screens, adds a landing page at `/` with 8 sections, and introduces the `NexxarLogo` brand component. The approach is pragmatic: rather than build a credential rotation strategy, the Firebase guard sidesteps ADC by initializing with a named placeholder app when real credentials are absent, and all data-access functions short-circuit before hitting the SDK. The Sentry fix gates the replay integration behind a production-only condition, eliminating the webpack crash in dev.

**Watch for:** `isFirebaseConfigured` is captured as a module-level `const` from a mutable `let _isConfigured` — the value is correct in the common cold-start path but may read `false` for the case where `getApps()` is non-empty and the env vars are present (confirmed). API routes (`/api/checkin`, `/api/checkout/free-complete`, `/api/walkin`, etc.) do **not** check `isFirebaseConfigured` before calling `adminAuth`/`adminDb`, so the guard only protects SSR data reads, not the full API surface. The `/` → `/explore` redirect in `proxy.ts` trusts the session cookie's presence without verifying its validity, so an expired/tampered cookie will still redirect authenticated users away from the landing page.

**Verdict**: NEEDS_CHANGES

---

## High-level view

The Firebase Admin guard works for SSR data reads: `getPublishedEvents`, `getFeaturedEvents`, `getEventBySlug`, `getTicketTypesForEvent`, and `searchEvents` all return early when `isFirebaseConfigured` is false. The guard does not cover API routes — fourteen API route files import `adminAuth` or `adminDb` and call them without checking `isFirebaseConfigured`. In a no-credentials dev environment, hitting `/api/checkin`, `/api/walkin`, or any checkout route will throw and return a 500.

The `isFirebaseConfigured` export has a subtle correctness gap in the branch where `getApps().length > 0`: if another module initializes a placeholder app before this one runs, `_isConfigured` could be set to `true` based on env var presence while the actual app has no real credentials. This is an edge case in test harnesses or unusual initialization order, not typical production or dev startup.

The landing page covers all eight required sections and the `NexxarLogo` component is used in nav, auth, and landing page as required. The attendee and volunteer layouts both mount `BottomNav`; the organizer layout hides it on `md:` and above, showing the sidebar instead.

The `/` → `/explore` redirect in `proxy.ts` fires on the cookie's presence, not its validity. An expired session cookie bounces the user to `/explore`, which fails its own verify check and routes them to `/sign-in?callbackUrl=/explore` instead of returning them to the landing page.

---

<details>
<summary>Issues (3)</summary>

1. **API routes unguarded by isFirebaseConfigured** — Fourteen API routes call `adminAuth.verifySessionCookie`, `adminAuth.verifyIdToken`, or `adminDb` without checking `isFirebaseConfigured`. In a dev environment without credentials, any client hitting these endpoints gets a 500. Add an early `if (!isFirebaseConfigured) return NextResponse.json({ error: "Service unavailable" }, { status: 503 })` in each route handler, or export a shared guard helper.

2. **Landing redirect trusts unvalidated cookie** — `proxy.ts` redirects `pathname === "/"` when `sessionCookie` is truthy, without verifying the cookie is valid. An expired or tampered cookie will redirect the user to `/explore`, which then kicks them to `/sign-in?callbackUrl=/explore`. The fix is either to skip the redirect at `/` entirely (let the landing page's `useEffect` handle it client-side, as it already does) or to call `/api/auth/verify` before redirecting, consistent with how other protected routes work.

3. **isFirebaseConfigured may mis-read in existing-app branch** — When `getApps().length > 0` (possible in test harnesses or if another module initializes the Admin SDK first), `_isConfigured` is set based on env var presence at that moment, not on whether the existing app was initialized with real credentials. If another module initialized a placeholder app first, `_isConfigured` could read `true` while the app has no real credentials. Consider storing the credential state on the app object or checking the actual credential type rather than inferring from env vars.

</details>

<details>
<summary>Details</summary>

## Firebase Admin guard scope

The guard covers SSR reads in `src/lib/db/events.ts` but stops there. The `/api/auth/verify` route calls `adminAuth.verifySessionCookie` unconditionally; `/api/checkin`, `/api/walkin`, `/api/checkout/free-complete`, `/api/checkout/release`, and others all call `adminDb` without an `isFirebaseConfigured` guard. When credentials are absent these calls throw, producing unhandled 500s. The original error report included `unhandledRejection` from API routes — this change fixes the SSR half but leaves the API half broken.

## Landing page completeness

All eight sections are present and in order: sticky nav with logo, hero, social proof bar, how it works, features for organizers, features for attendees, fee transparency, CTA, footer. The landing page is a client component that returns `null` and calls `router.replace("/explore")` while the auth state resolves, preventing flash.

## Authenticated redirect path

The middleware redirect at `/` fires on cookie presence without validity. `proxy.ts` does `if (pathname === "/" && sessionCookie) { return NextResponse.redirect("/explore") }` before any verification call. A user with an expired cookie gets bounced to `/explore`, which fails its own verify check and redirects to `/sign-in?callbackUrl=/explore`. The net result is an extra redirect hop and a confusing `callbackUrl`. The landing page's client-side `useEffect` correctly waits for `useAuth` to confirm the user before redirecting — the middleware shortcut bypasses that check.

## NexxarLogo placement

The component is used in: landing page nav, landing page CTA, landing page footer, auth layout header, and organizer sidebar. The `NMark` SVG uses a hardcoded `#000000` fill for both `auto` and `light` schemes, so it won't adapt to dark mode in the sidebar even though the sidebar styles with `dark:bg-black`. This is cosmetic, not blocking.

## Organizer sidebar and nav

On desktop, the sidebar renders via `hidden md:flex` and the bottom nav is hidden via `md:hidden`. On mobile the sidebar is hidden and the bottom nav renders — the expected layout switch.

## Volunteer bottom nav and empty states

The volunteer layout mounts `BottomNav variant="volunteer"` unconditionally. The attendee bottom nav items now correctly point to `/explore`. Empty states with skeletons are confirmed on: explore (upcoming events), organizer dashboard, organizer events list, volunteer events list, and volunteer guest list. The attendee profile has loading and unauthenticated-user states.

</details>

---

<details>
<summary>File map</summary>

- `src/lib/firebase/admin.ts` — Placeholder-app guard, `isFirebaseConfigured` export
- `src/lib/db/events.ts` — `isFirebaseConfigured` early-return guards on all five functions
- `src/app/(marketing)/page.tsx` — New landing page, all 8 sections
- `src/app/(marketing)/layout.tsx` — Passthrough layout for marketing route group
- `src/components/nexxar-logo.tsx` — New `NexxarLogo` and `NexxarWordmark` components
- `src/app/(auth)/layout.tsx` — Added logo in header, restructured layout
- `src/components/layout/Sidebar.tsx` — Logo replaces plain text in sidebar header
- `src/components/layout/BottomNav.tsx` — `/explore` href, removed Bookmark/saved
- `src/app/(attendee)/explore/page.tsx` — Moved from `/` to `/explore`, added skeletons and empty state
- `src/app/(attendee)/profile/page.tsx` — Full profile page with user card, nav sections, sign-out
- `src/app/(organizer)/organizer/dashboard/page.tsx` — KPI cards, skeletons, empty state, recent events
- `src/app/(organizer)/organizer/events/page.tsx` — Event list with cover images, progress bars, empty state
- `src/app/(volunteer)/volunteer/events/page.tsx` — Assigned events list with skeletons and empty state
- `src/app/(volunteer)/volunteer/events/[eventId]/guests/page.tsx` — Guest list with search and skeletons
- `src/app/(volunteer)/volunteer/events/[eventId]/scan/page.tsx` — Now delegates to `ScanPage` component
- `src/components/scanner/ScanPage.tsx` — Full-screen scan UI with green/amber/red result overlays
- `src/proxy.ts` — `/` → `/explore` redirect for authenticated users, expanded protected prefixes
- `sentry.client.config.ts` — Replay integration gated to production only
- `sentry.server.config.ts` / `sentry.edge.config.ts` — `enabled: isProd` guard
- `next.config.ts` — Security header formatting cleanup only
- `postcss.config.mjs` — New file; wires up `@tailwindcss/postcss` for Tailwind v4
- `package.json` / `package-lock.json` — Added `@tailwindcss/postcss` dependency
- `AGENTS.md` — Next.js agent rules boilerplate (auto-generated by `next dev`)

</details>
