import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp } from "firebase-admin/firestore";
import { randomUUID } from "crypto";
import type { Event } from "@/lib/db/types";

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  try {
    const body = await req.json();
    const { reservationId, attendeeDetails } = body as {
      reservationId: string;
      attendeeDetails: {
        ticketTypeId: string;
        attendeeName: string;
        attendeeEmail: string;
      }[];
    };

    if (!reservationId) {
      return NextResponse.json({ error: "reservationId is required" }, { status: 400 });
    }

    // Identify user or guest
    let userId: string | undefined;
    let userEmail: string | undefined;
    const authHeader = req.headers.get("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
      try {
        const decoded = await adminAuth.verifyIdToken(authHeader.slice(7));
        userId = decoded.uid;
        userEmail = decoded.email;
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
      } catch (_e) {
        // fall through
      }
    }

    // Load and validate reservation
    const reservationDoc = await adminDb.collection("reservations").doc(reservationId).get();
    if (!reservationDoc.exists) {
      return NextResponse.json({ error: "Reservation not found" }, { status: 404 });
    }
    const reservation = reservationDoc.data()!;

    if (reservation.status !== "held") {
      return NextResponse.json({ error: "Reservation is no longer active" }, { status: 409 });
    }

    const expiresAt = reservation.expiresAt as Timestamp;
    if (expiresAt.toDate() <= new Date()) {
      return NextResponse.json({ error: "Reservation has expired" }, { status: 409 });
    }

    // Load event for context
    const eventDoc = await adminDb.collection("events").doc(reservation.eventId).get();
    if (!eventDoc.exists) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    const event = { id: eventDoc.id, ...eventDoc.data() } as Event;

    // Create order
    const orderId = randomUUID();
    const paystackReference = `nxr_${orderId.replace(/-/g, "").slice(0, 20)}`;
    const now = Timestamp.now();

    const guestEmail = reservation.guestEmail ?? userEmail ?? body.guestEmail;

    await adminDb.collection("orders").doc(orderId).set({
      userId: userId ?? null,
      guestEmail: guestEmail ?? null,
      guestPhone: body.guestPhone ?? null,
      eventId: reservation.eventId,
      organizerId: event.organizerId,
      items: reservation.items.map((item: { ticketTypeId: string; quantity: number }) => ({
        ...item,
        ticketTypeName: "",   // Will be enriched by webhook
        unitPriceKobo: 0,     // Will be enriched by webhook
        subtotalKobo: 0,
      })),
      attendeeDetails: attendeeDetails ?? [],
      subtotalKobo: reservation.subtotalKobo,
      platformFeeKobo: reservation.platformFeeKobo,
      paystackFeeKobo: reservation.paystackFeeKobo,
      totalKobo: reservation.totalKobo,
      currency: reservation.currency ?? "NGN",
      platformFeeRate: event.platformFeeRate ?? 0.2,
      feeBearerPolicy: event.feeBearerPolicy ?? "buyer",
      promoCodeId: reservation.promoCodeId ?? null,
      promoDiscountKobo: reservation.promoDiscountKobo ?? 0,
      paystackReference,
      paystackTransactionId: null,
      status: "pending",
      fulfillmentStatus: "pending",
      isWalkUp: false,
      reservationId,
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json({
      orderId,
      paystackReference,
      totalKobo: reservation.totalKobo,
      paystackPublicKey: process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY ?? "",
    });
  } catch (err) {
    console.error("Initiate error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
