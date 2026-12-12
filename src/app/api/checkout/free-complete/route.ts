import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp, FieldValue } from "firebase-admin/firestore";
import { generateQRToken } from "@/lib/tickets/qr";
import { sendTicketEmails } from "@/lib/email/sendTickets";
import { randomUUID } from "crypto";
import type { Order } from "@/lib/db/types";

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  // --- Authenticate caller (session user or guest) ---
  const sessionCookie = req.cookies.get("__session")?.value;
  let callerUid: string | null = null;
  if (sessionCookie) {
    try {
      const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
      callerUid = decoded.uid;
    } catch {
      // Not a valid session — treat as guest
    }
  }

  const body = await req.json().catch(() => null);
  if (!body?.orderId) {
    return NextResponse.json({ error: "orderId is required" }, { status: 400 });
  }

  const { orderId } = body as { orderId: string };

  // --- Load order ---
  const orderDoc = await adminDb.collection("orders").doc(orderId).get();
  if (!orderDoc.exists) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const order = { id: orderDoc.id, ...orderDoc.data() } as Order;

  // --- Server-side: verify order is genuinely zero-cost ---
  if (order.totalKobo !== 0) {
    return NextResponse.json(
      { error: "Order is not free" },
      { status: 400 }
    );
  }

  // --- Ownership check: session user must own the order, or it must be a guest order ---
  if (callerUid !== null) {
    if (order.userId && order.userId !== callerUid) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else {
    // Guest: order must have no userId (pure guest checkout)
    if (order.userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  // --- Idempotency ---
  if (order.status === "paid") {
    return NextResponse.json({ orderId: order.id });
  }

  if (order.status !== "pending") {
    return NextResponse.json(
      { error: `Order cannot be completed (status: ${order.status})` },
      { status: 400 }
    );
  }

  // --- Load ticket types for name lookup ---
  const ticketTypesSnap = await adminDb
    .collection("events")
    .doc(order.eventId)
    .collection("ticketTypes")
    .get();
  const ticketTypeMap = new Map<string, { name: string; priceKobo: number }>();
  ticketTypesSnap.docs.forEach((d) => {
    ticketTypeMap.set(d.id, {
      name: d.data().name as string,
      priceKobo: d.data().priceKobo as number,
    });
  });

  const attendeeDetails: {
    ticketTypeId: string;
    attendeeName: string;
    attendeeEmail: string;
  }[] =
    (orderDoc.data()?.attendeeDetails as {
      ticketTypeId: string;
      attendeeName: string;
      attendeeEmail: string;
    }[]) ?? [];

  const hmacSecret = process.env.HMAC_SECRET ?? "default-hmac-secret";
  const now = Timestamp.now();

  interface TicketToIssue {
    ticketId: string;
    ticketTypeId: string;
    ticketTypeName: string;
    attendeeName: string;
    attendeeEmail: string;
    priceKobo: number;
    qrToken: string;
  }

  const ticketsToIssue: TicketToIssue[] = [];

  for (const item of order.items) {
    const ttInfo = ticketTypeMap.get(item.ticketTypeId);
    for (let i = 0; i < item.quantity; i++) {
      const ticketId = randomUUID();
      const qrToken = generateQRToken(ticketId, order.eventId, hmacSecret);
      const detailsForType = attendeeDetails.filter(
        (d) => d.ticketTypeId === item.ticketTypeId
      );
      const detail =
        detailsForType[i] ?? detailsForType[0] ?? attendeeDetails[0];
      const attendeeName =
        detail?.attendeeName ?? order.guestEmail ?? "Guest";
      const attendeeEmail = detail?.attendeeEmail ?? order.guestEmail ?? "";

      ticketsToIssue.push({
        ticketId,
        ticketTypeId: item.ticketTypeId,
        ticketTypeName: ttInfo?.name ?? item.ticketTypeId,
        attendeeName,
        attendeeEmail,
        priceKobo: 0,
        qrToken,
      });
    }
  }

  // --- Atomic Firestore transaction ---
  await adminDb.runTransaction(async (tx) => {
    const orderRef = adminDb.collection("orders").doc(order.id);

    // Re-read inside transaction for idempotency under concurrent requests
    const freshOrder = await tx.get(orderRef);
    if (freshOrder.data()?.status === "paid") return;

    tx.update(orderRef, {
      status: "paid",
      fulfillmentStatus: "fulfilled",
      updatedAt: now,
    });

    for (const t of ticketsToIssue) {
      const ticketRef = adminDb.collection("tickets").doc(t.ticketId);
      tx.set(ticketRef, {
        orderId: order.id,
        userId: order.userId ?? null,
        guestEmail: order.guestEmail ?? null,
        eventId: order.eventId,
        organizerId: order.organizerId,
        ticketTypeId: t.ticketTypeId,
        ticketTypeName: t.ticketTypeName,
        attendeeName: t.attendeeName,
        attendeeEmail: t.attendeeEmail,
        priceKobo: t.priceKobo,
        currency: order.currency,
        status: "valid",
        qrToken: t.qrToken,
        issuedAt: now,
        updatedAt: now,
      });
    }

    // Update event soldCount
    tx.update(adminDb.collection("events").doc(order.eventId), {
      soldCount: FieldValue.increment(ticketsToIssue.length),
    });

    // Write ledger entries (zero-value sale + zero platform fee — records the fulfilment)
    for (const t of ticketsToIssue) {
      const saleRef = adminDb.collection("ledger").doc(randomUUID());
      tx.set(saleRef, {
        type: "sale",
        orderId: order.id,
        ticketId: t.ticketId,
        organizerId: order.organizerId,
        eventId: order.eventId,
        amountKobo: 0,
        currency: order.currency,
        description: `Free ticket: ${t.ticketTypeName}`,
        createdAt: now,
      });
    }

    // Release reservation
    const reservationId = orderDoc.data()?.reservationId as string | undefined;
    if (reservationId) {
      const reservationRef = adminDb
        .collection("reservations")
        .doc(reservationId);
      tx.update(reservationRef, { status: "converted" });
    }
  });

  // --- Send confirmation emails ---
  try {
    const eventDoc = await adminDb
      .collection("events")
      .doc(order.eventId)
      .get();
    const eventData = eventDoc.data();
    const eventName = (eventData?.title as string) ?? "Event";
    const eventDate = eventData?.startDate
      ? (eventData.startDate as Timestamp)
          .toDate()
          .toLocaleDateString("en-NG", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })
      : "";
    const eventVenue =
      (eventData?.venueName as string) ??
      (eventData?.venueAddress as string) ??
      "Online";

    await sendTicketEmails(
      ticketsToIssue.map((t) => ({
        eventName,
        eventDate,
        eventVenue,
        attendeeName: t.attendeeName,
        ticketType: t.ticketTypeName,
        ticketId: t.ticketId,
        qrToken: t.qrToken,
        attendeeEmail: t.attendeeEmail,
      }))
    );
  } catch (emailErr) {
    console.error("Failed to send free ticket emails:", emailErr);
  }

  return NextResponse.json({
    orderId: order.id,
    tickets: ticketsToIssue.map((t) => ({
      ticketId: t.ticketId,
      ticketTypeName: t.ticketTypeName,
      attendeeName: t.attendeeName,
      attendeeEmail: t.attendeeEmail,
    })),
  });
}
