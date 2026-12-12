import { getApps, initializeApp, cert, type App } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

let _adminApp: App | null = null;
let _isConfigured = false;

function getAdminApp(): App {
  if (_adminApp) return _adminApp;

  const projectId = process.env.FIREBASE_ADMIN_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_ADMIN_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_ADMIN_PRIVATE_KEY?.replace(/\\n/g, "\n");

  const existing = getApps();
  if (existing.length > 0) {
    _adminApp = existing[0]!;
    _isConfigured = !!(projectId && clientEmail && privateKey);
    return _adminApp;
  }

  if (!projectId || !clientEmail || !privateKey) {
    // No credentials available — initialize with a fake projectId so the
    // Admin SDK never attempts Application Default Credentials (ADC)
    // discovery, which causes "Could not load default credentials" spam.
    // All SDK calls will fail gracefully; callers must check isFirebaseConfigured.
    _adminApp = initializeApp(
      { projectId: "nexxar-dev-placeholder" },
      "nexxar-placeholder"
    );
    _isConfigured = false;
    return _adminApp;
  }

  _adminApp = initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
    projectId,
  });
  _isConfigured = true;
  return _adminApp;
}

const adminApp = getAdminApp();

/** True when real Firebase credentials are configured. */
export const isFirebaseConfigured = _isConfigured;

export const adminAuth = getAuth(adminApp);
export const adminDb = getFirestore(adminApp);

export default adminApp;
