import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { FieldValue, Timestamp } from "firebase-admin/firestore";

async function verifyOwnership(uid: string, eventId: string) {
  const eventDoc = await adminDb.collection("events").doc(eventId).get();
  if (!eventDoc.exists) return false;
  const event = eventDoc.data()!;
  const orgDoc = await adminDb
    .collection("organizers")
    .doc(event.organizerId)
    .get();
  return orgDoc.exists && orgDoc.data()?.ownerUid === uid;
}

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

    if (!(await verifyOwnership(decoded.uid, eventId))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const {
      name,
      description,
      priceNGN,
      quantity,
      minPerOrder,
      maxPerOrder,
      salesStart,
      salesEnd,
      isHidden,
      accessCode,
      isComplementary,
      sortOrder,
    } = body;

    if (!name) {
      return NextResponse.json({ error: "name is required" }, { status: 400 });
    }

    const priceKobo = Math.round((priceNGN ?? 0) * 100);
    const ref = adminDb
      .collection("events")
      .doc(eventId)
      .collection("ticketTypes")
      .doc();

    await ref.set({
      id: ref.id,
      eventId,
      name,
      description: description ?? null,
      priceKobo,
      quantity: quantity ?? 0,
      soldCount: 0,
      minPerOrder: minPerOrder ?? 1,
      maxPerOrder: maxPerOrder ?? 10,
      salesStart: salesStart
        ? Timestamp.fromDate(new Date(salesStart))
        : FieldValue.serverTimestamp(),
      salesEnd: salesEnd
        ? Timestamp.fromDate(new Date(salesEnd))
        : FieldValue.serverTimestamp(),
      isHidden: isHidden ?? false,
      accessCode: accessCode ?? null,
      isFree: priceKobo === 0,
      isComplementary: isComplementary ?? false,
      sortOrder: sortOrder ?? 0,
      createdAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ id: ref.id });
  } catch (err) {
    console.error("POST ticket-types error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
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

    if (!(await verifyOwnership(decoded.uid, eventId))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await req.json();
    const { ticketTypeId, ...updates } = body;

    if (!ticketTypeId) {
      return NextResponse.json(
        { error: "ticketTypeId is required" },
        { status: 400 }
      );
    }

    if (updates.priceNGN !== undefined) {
      updates.priceKobo = Math.round(updates.priceNGN * 100);
      updates.isFree = updates.priceKobo === 0;
      delete updates.priceNGN;
    }

    await adminDb
      .collection("events")
      .doc(eventId)
      .collection("ticketTypes")
      .doc(ticketTypeId)
      .update(updates);

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("PATCH ticket-types error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
