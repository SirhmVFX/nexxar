import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  try {
    const body = await req.json();
    const { reservationId } = body as { reservationId: string };

    if (!reservationId) {
      return NextResponse.json({ error: "reservationId is required" }, { status: 400 });
    }

    // Optionally verify auth — allow unauthenticated release for guest checkout expiry
    let userId: string | undefined;
    const authHeader = req.headers.get("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
      try {
        const decoded = await adminAuth.verifyIdToken(authHeader.slice(7));
        userId = decoded.uid;
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
      } catch (_e) {
        // fall through
      }
    }

    const reservationRef = adminDb.collection("reservations").doc(reservationId);

    await adminDb.runTransaction(async (tx) => {
      const reservationDoc = await tx.get(reservationRef);
      if (!reservationDoc.exists) return;
      const reservation = reservationDoc.data()!;

      if (reservation.status !== "held") return;

      // Check ownership if authenticated
      if (userId && reservation.userId && reservation.userId !== userId) {
        throw new Error("Unauthorized");
      }

      // Release ticket hold
      const items = reservation.items as { ticketTypeId: string; quantity: number }[];
      for (const item of items) {
        const ttRef = adminDb
          .collection("events")
          .doc(reservation.eventId)
          .collection("ticketTypes")
          .doc(item.ticketTypeId);
        tx.update(ttRef, {
          soldCount: FieldValue.increment(-item.quantity),
        });
      }

      tx.update(reservationRef, { status: "released" });
    });

    return NextResponse.json({ success: true });
  } catch (err: unknown) {
    const e = err as { message?: string };
    if (e.message === "Unauthorized") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 403 });
    }
    console.error("Release error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
