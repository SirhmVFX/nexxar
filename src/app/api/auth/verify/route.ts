import { NextRequest, NextResponse } from "next/server";
import { adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";

const SESSION_COOKIE = "__session";

export async function GET(request: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  const sessionCookie = request.cookies.get(SESSION_COOKIE)?.value;

  if (!sessionCookie) {
    return NextResponse.json({ valid: false }, { status: 401 });
  }

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    return NextResponse.json({
      valid: true,
      uid: decoded.uid,
      claims: decoded,
    });
  } catch {
    return NextResponse.json({ valid: false }, { status: 401 });
  }
}
