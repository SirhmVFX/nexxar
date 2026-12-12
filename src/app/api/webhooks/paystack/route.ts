import { NextRequest, NextResponse } from "next/server";
import { adminDb, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp, FieldValue } from "firebase-admin/firestore";
import { generateQRToken } from "@/lib/tickets/qr";
import { sendTicketEmails } from "@/lib/email/sendTickets";
import { randomUUID } from "crypto";
import crypto from "crypto";
import type { Order } from "@/lib/db/types";
import { checkRateLimit, rateLimitResponse } from "@/lib/security/rateLimit";

function verifySignature(rawBody: string, signature: string, secret: string): boolean {
  const hash = crypto
    .createHmac("sha512", secret)
    .update(rawBody)
    .digest("hex");
  return hash === signature;
}

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  // Rate limit
  const rl = checkRateLimit(req, "webhooks-paystack");
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  const webhookSecret = process.env.PAYSTACK_WEBHOOK_SECRET ?? "";
  const signature = req.headers.get("x-paystack-signature") ?? "";
  const rawBody = await req.text();

  if (!verifySignature(rawBody, signature, webhookSecret)) {
    console.error("Paystack webhook: invalid signature");
    try {
      const { captureMessage } = await import("@sentry/nextjs");
      captureMessage("Paystack webhook invalid signature", "warning");
    } catch {
      // Sentry not configured
    }
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  let parsed: { event: string; data: Record<string, unknown> };
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (parsed.event === "charge.success") {
    await handleChargeSuccess(parsed.data);
    return NextResponse.json({ received: true });
  }

  if (parsed.event === "refund.processed") {
    await handleRefundProcessed(parsed.data);
    return NextResponse.json({ received: true });
  }

  return NextResponse.json({ error: "Unknown event" }, { status: 400 });
}

async function handleChargeSuccess(data: Record<string, unknown>) {
  const paystackReference = data.reference as string;
  const paystackTransactionId = String(data.id);
  const amountKobo = data.amount as number;

  const orderSnap = await adminDb
    .collection("orders")
    .where("paystackReference", "==", paystackReference)
    .limit(1)
    .get();

  if (orderSnap.empty) {
    console.error(`Order not found for reference: ${paystackReference}`);
    return;
  }

  const orderDoc = orderSnap.docs[0];
  const order = { id: orderDoc.id, ...orderDoc.data() } as Order;

  // Idempotency: already paid
  if (order.status === "paid") return;

  // Verify amount matches
  if (order.totalKobo !== amountKobo) {
    console.error(
      `Amount mismatch for order ${order.id}: expected ${order.totalKobo}, got ${amountKobo}`
    );
    return;
  }

  // Load ticket types
  const ticketTypesSnap = await adminDb
    .collection("events")
    .doc(order.eventId)
    .collection("ticketTypes")
    .get();
  const ticketTypeMap = new Map<string, { name: string; priceKobo: number }>();
  ticketTypesSnap.docs.forEach((d) => {
    ticketTypeMap.set(d.id, { name: d.data().name as string, priceKobo: d.data().priceKobo as number });
  });

  const attendeeDetails: { ticketTypeId: string; attendeeName: string; attendeeEmail: string }[] =
    (orderDoc.data()?.attendeeDetails as { ticketTypeId: string; attendeeName: string; attendeeEmail: string }[]) ?? [];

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
      // Find matching attendee detail for this ticket type
      const detailsForType = attendeeDetails.filter((d) => d.ticketTypeId === item.ticketTypeId);
      const detail = detailsForType[i] ?? detailsForType[0] ?? attendeeDetails[0];
      const attendeeName = detail?.attendeeName ?? order.guestEmail ?? "Guest";
      const attendeeEmail = detail?.attendeeEmail ?? order.guestEmail ?? "";

      ticketsToIssue.push({
        ticketId,
        ticketTypeId: item.ticketTypeId,
        ticketTypeName: ttInfo?.name ?? item.ticketTypeId,
        attendeeName,
        attendeeEmail,
        priceKobo: ttInfo?.priceKobo ?? 0,
        qrToken,
      });
    }
  }

  // Single Firestore transaction: update order, create tickets, update counts, write ledger, release reservation
  await adminDb.runTransaction(async (tx) => {
    const orderRef = adminDb.collection("orders").doc(order.id);

    // Re-read inside transaction so the idempotency check participates in MVCC
    const freshOrder = await tx.get(orderRef);
    if (freshOrder.data()?.status === "paid") return; // duplicate webhook delivery — abort

    tx.update(orderRef, {
      status: "paid",
      paystackTransactionId,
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

    // Update per-ticketType soldCount is already done at reservation time

    // Write ledger entries
    for (const t of ticketsToIssue) {
      const saleRef = adminDb.collection("ledger").doc(randomUUID());
      tx.set(saleRef, {
        type: "sale",
        orderId: order.id,
        ticketId: t.ticketId,
        organizerId: order.organizerId,
        eventId: order.eventId,
        amountKobo: t.priceKobo,
        currency: order.currency,
        description: `Ticket sale: ${t.ticketTypeName}`,
        createdAt: now,
      });

      if (order.platformFeeKobo > 0) {
        const feePerTicket = Math.round(order.platformFeeKobo / ticketsToIssue.length);
        const feeRef = adminDb.collection("ledger").doc(randomUUID());
        tx.set(feeRef, {
          type: "platform_fee",
          orderId: order.id,
          ticketId: t.ticketId,
          organizerId: order.organizerId,
          eventId: order.eventId,
          amountKobo: feePerTicket,
          currency: order.currency,
          description: `Platform fee: ${t.ticketTypeName}`,
          createdAt: now,
        });
      }
    }

    // Release the reservation
    const reservationId = orderDoc.data()?.reservationId as string | undefined;
    if (reservationId) {
      const reservationRef = adminDb.collection("reservations").doc(reservationId);
      tx.update(reservationRef, { status: "converted" });
    }
  });

  // After transaction: send ticket emails
  try {
    const eventDoc = await adminDb.collection("events").doc(order.eventId).get();
    const eventData = eventDoc.data();
    const eventName = (eventData?.title as string) ?? "Event";
    const eventDate = eventData?.startDate
      ? (eventData.startDate as Timestamp).toDate().toLocaleDateString("en-NG", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
      : "";
    const eventVenue =
      (eventData?.venueName as string) ?? (eventData?.venueAddress as string) ?? "Online";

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
    console.error("Failed to send ticket emails:", emailErr);
  }

}

async function handleRefundProcessed(data: Record<string, unknown>) {
  const paystackReference = data.transaction_reference as string;
  if (!paystackReference) return;

  const orderSnap = await adminDb
    .collection("orders")
    .where("paystackReference", "==", paystackReference)
    .limit(1)
    .get();

  if (orderSnap.empty) return;

  const orderDoc = orderSnap.docs[0];
  const now = Timestamp.now();

  await adminDb.runTransaction(async (tx) => {
    tx.update(orderDoc.ref, {
      status: "refunded",
      updatedAt: now,
    });

    // Cancel all tickets for this order
    const ticketsSnap = await adminDb
      .collection("tickets")
      .where("orderId", "==", orderDoc.id)
      .get();

    for (const ticketDoc of ticketsSnap.docs) {
      tx.update(ticketDoc.ref, { status: "refunded", updatedAt: now });
    }
  });
}
