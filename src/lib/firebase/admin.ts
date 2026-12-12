import { getApps, getApp, initializeApp, cert, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

/** Tag stored on the app instance to record whether it has real credentials. */
const REAL_CREDS_TAG = "__nexxar_real_creds__";

let _adminApp: App | null = null;

function getAdminApp(): App {
  if (_adminApp) return _adminApp;

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const hasRealCreds = !!(projectId && clientEmail && privateKey);

  // If an app was already initialized (e.g. in a test harness), re-use it but
  // record whether *this* process has real credentials — not whether the
  // earlier initializer did.
  const existingApps = getApps();
  const placeholderApp = existingApps.find((a) => a.name === "nexxar-placeholder");
  if (placeholderApp) {
    // Previously initialized without credentials; if we now have real creds,
    // create a new named app with them. Otherwise reuse the placeholder.
    if (hasRealCreds) {
      _adminApp = initializeApp(
        { credential: cert({ projectId: projectId!, clientEmail: clientEmail!, privateKey: privateKey! }), projectId },
        "nexxar-real"
      );
      ((_adminApp as unknown) as Record<string, unknown>)[REAL_CREDS_TAG] = true;
      return _adminApp;
    }
    _adminApp = placeholderApp;
    ((_adminApp as unknown) as Record<string, unknown>)[REAL_CREDS_TAG] = false;
    return _adminApp;
  }

  // Check for a "nexxar-real" named app
  const realApp = existingApps.find((a) => a.name === "nexxar-real");
  if (realApp) {
    _adminApp = realApp;
    ((_adminApp as unknown) as Record<string, unknown>)[REAL_CREDS_TAG] = true;
    return _adminApp;
  }

  // Check for a default app initialized by some other module
  if (existingApps.length > 0) {
    // We cannot know whether the default app has real credentials, so we check
    // env vars — which is correct for cold-start order in Next.js server
    // processes where no other module runs first.
    _adminApp = getApp();
    ((_adminApp as unknown) as Record<string, unknown>)[REAL_CREDS_TAG] = hasRealCreds;
    return _adminApp;
  }

  if (!hasRealCreds) {
    // No credentials available — initialize with a named placeholder so the
    // Admin SDK never attempts Application Default Credentials (ADC)
    // discovery, which causes "Could not load default credentials" spam.
    _adminApp = initializeApp(
      { projectId: "nexxar-dev-placeholder" },
      "nexxar-placeholder"
    );
    ((_adminApp as unknown) as Record<string, unknown>)[REAL_CREDS_TAG] = false;
    return _adminApp;
  }

  _adminApp = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
  ((_adminApp as unknown) as Record<string, unknown>)[REAL_CREDS_TAG] = true;
  return _adminApp;
}

const adminApp = getAdminApp();

/** True when real Firebase credentials are configured for this app instance. */
export const isFirebaseConfigured: boolean =
  !!(adminApp as unknown as Record<string, unknown>)[REAL_CREDS_TAG];

/**
 * Returns a 503 JSON response when Firebase is not configured.
 * Use at the top of every API route that calls adminAuth or adminDb.
 */
export function firebaseUnavailableResponse() {
  return Response.json(
    { error: "Service unavailable: Firebase not configured" },
    { status: 503 }
  );
}

export const adminAuth = getAuth(adminApp);
export const adminDb = getFirestore(adminApp);

export default adminApp;
