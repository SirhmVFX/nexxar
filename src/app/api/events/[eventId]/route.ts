import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { FieldValue, Timestamp } from "firebase-admin/firestore";

async function verifyOwnership(uid: string, eventId: string) {
  const eventDoc = await adminDb.collection("events").doc(eventId).get();
  if (!eventDoc.exists) return null;
  const event = eventDoc.data()!;
  const orgDoc = await adminDb
    .collection("organizers")
    .doc(event.organizerId)
    .get();
  if (!orgDoc.exists || orgDoc.data()?.ownerUid !== uid) return null;
  return event;
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();
  try {
    const { eventId } = await params;
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const token = authHeader.slice(7);
    const decoded = await adminAuth.verifyIdToken(token);

    const event = await verifyOwnership(decoded.uid, eventId);
    if (!event) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();

    // Convert date strings to Timestamps
    const updates: Record<string, unknown> = { ...body };
    for (const field of ["startDate", "endDate", "salesStart", "salesEnd"]) {
      if (updates[field] && typeof updates[field] === "string") {
        updates[field] = Timestamp.fromDate(new Date(updates[field] as string));
      }
    }
    updates.updatedAt = FieldValue.serverTimestamp();

    await adminDb.collection("events").doc(eventId).update(updates);
    return NextResponse.json({ id: eventId });
  } catch (err) {
    console.error("PATCH /api/events/[eventId] error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();
  try {
    const { eventId } = await params;
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const token = authHeader.slice(7);
    const decoded = await adminAuth.verifyIdToken(token);

    const event = await verifyOwnership(decoded.uid, eventId);
    if (!event) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Soft-delete
    await adminDb.collection("events").doc(eventId).update({
      status: "cancelled",
      updatedAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("DELETE /api/events/[eventId] error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
