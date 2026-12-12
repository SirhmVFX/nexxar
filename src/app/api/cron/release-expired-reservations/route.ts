import { NextRequest, NextResponse } from "next/server";
import { adminDb, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp, FieldValue } from "firebase-admin/firestore";

// Called by Vercel Cron every 2 minutes (see vercel.json).
// Finds all reservations with status == "held" and expiresAt <= now,
// decrements soldCount for each held item, and marks the reservation released.
export async function GET(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  // Guard: Vercel sets the Authorization header to Bearer <CRON_SECRET> when
  // invoking cron routes. Reject any other caller.
  const authHeader = req.headers.get("Authorization");
  const cronSecret = process.env.CRON_SECRET;
  if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const now = Timestamp.now();

  const expiredSnap = await adminDb
    .collection("reservations")
    .where("status", "==", "held")
    .where("expiresAt", "<=", now)
    .get();

  if (expiredSnap.empty) {
    return NextResponse.json({ released: 0 });
  }

  let released = 0;

  // Process each expired reservation in its own transaction so one failure
  // does not block the others.
  for (const doc of expiredSnap.docs) {
    try {
      await adminDb.runTransaction(async (tx) => {
        const reservationRef = adminDb.collection("reservations").doc(doc.id);
        const freshDoc = await tx.get(reservationRef);
        if (!freshDoc.exists) return;

        const reservation = freshDoc.data()!;
        // Re-check inside the transaction (another process may have converted it).
        if (reservation.status !== "held") return;

        const items = reservation.items as { ticketTypeId: string; quantity: number }[];
        for (const item of items) {
          const ttRef = adminDb
            .collection("events")
            .doc(reservation.eventId as string)
            .collection("ticketTypes")
            .doc(item.ticketTypeId);
          tx.update(ttRef, {
            soldCount: FieldValue.increment(-item.quantity),
          });
        }

        tx.update(reservationRef, { status: "released", releasedAt: now });
      });

      released += 1;
    } catch (err) {
      console.error(`Failed to release reservation ${doc.id}:`, err);
    }
  }

  return NextResponse.json({ released });
}
