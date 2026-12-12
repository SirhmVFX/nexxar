import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp } from "firebase-admin/firestore";

export async function GET(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  const sessionCookie = req.cookies.get("__session")?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    if (decoded.admin !== true) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settingsDoc = await adminDb.collection("settings").doc("platform").get();

  if (!settingsDoc.exists) {
    // Return defaults
    return NextResponse.json({
      platformFeeRate: 0.2,
      feeBearerPolicy: "buyer",
      currency: "NGN",
    });
  }

  return NextResponse.json(settingsDoc.data());
}

export async function PATCH(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  const sessionCookie = req.cookies.get("__session")?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    if (decoded.admin !== true) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const allowedKeys = ["platformFeeRate", "feeBearerPolicy", "currency"];
  const updates: Record<string, unknown> = { updatedAt: Timestamp.now() };

  for (const key of allowedKeys) {
    if (key in body) {
      updates[key] = body[key];
    }
  }

  await adminDb.collection("settings").doc("platform").set(updates, { merge: true });

  return NextResponse.json({ success: true });
}
