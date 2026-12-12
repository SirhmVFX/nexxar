import * as Sentry from "@sentry/nextjs";

const isProd = process.env.NODE_ENV === "production";

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  tracesSampleRate: isProd ? 0.2 : 0,
  // Session replay only in production — the webpack integration
  // in @sentry/nextjs v11 crashes in dev with CodeFrameColorMode errors.
  replaysOnErrorSampleRate: isProd ? 1.0 : 0,
  replaysSessionSampleRate: isProd ? 0.05 : 0,
  enabled: isProd,
  integrations: isProd ? [Sentry.replayIntegration()] : [],
});
