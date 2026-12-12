import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp } from "firebase-admin/firestore";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();
  const { id } = await params;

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

  const { status, platformFeeRate, feeBearerPolicy } = body as {
    status?: "active" | "suspended" | "banned";
    platformFeeRate?: number;
    feeBearerPolicy?: "buyer" | "organizer";
  };

  const orgDoc = await adminDb.collection("organizers").doc(id).get();
  if (!orgDoc.exists) {
    return NextResponse.json({ error: "Organizer not found" }, { status: 404 });
  }

  const updates: Record<string, unknown> = { updatedAt: Timestamp.now() };
  if (status !== undefined) updates.status = status;
  if (platformFeeRate !== undefined) updates.platformFeeRate = platformFeeRate;
  if (feeBearerPolicy !== undefined) updates.feeBearerPolicy = feeBearerPolicy;

  await adminDb.collection("organizers").doc(id).update(updates);

  return NextResponse.json({ success: true });
}
