import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";

export async function POST(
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
    const uid = decoded.uid;

    const eventDoc = await adminDb.collection("events").doc(eventId).get();
    if (!eventDoc.exists) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }

    const event = eventDoc.data()!;

    const orgDoc = await adminDb
      .collection("organizers")
      .doc(event.organizerId)
      .get();
    if (!orgDoc.exists || orgDoc.data()?.ownerUid !== uid) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Validate required fields
    const errors: string[] = [];
    if (!event.title) errors.push("title is required");
    if (!event.coverImage) errors.push("coverImage is required");
    if (!event.startDate) errors.push("startDate is required");
    if (!event.endDate) errors.push("endDate is required");
    if (!event.category) errors.push("category is required");

    // Validate at least one ticket type
    const ttSnap = await adminDb
      .collection("events")
      .doc(eventId)
      .collection("ticketTypes")
      .limit(1)
      .get();

    if (ttSnap.empty) errors.push("at least one ticket type is required");

    if (errors.length > 0) {
      return NextResponse.json({ error: errors.join("; ") }, { status: 422 });
    }

    await adminDb.collection("events").doc(eventId).update({
      status: "published",
      updatedAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ success: true, status: "published" });
  } catch (err) {
    console.error("POST publish error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
