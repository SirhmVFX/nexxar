import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth } from "@/lib/firebase/admin";
import { Timestamp } from "firebase-admin/firestore";
import { randomUUID } from "crypto";
import { calculateFees } from "@/lib/payments/fees";
import { generateQRToken } from "@/lib/tickets/qr";
import { sendTicketEmails } from "@/lib/email/sendTickets";
import type { Event, TicketType } from "@/lib/db/types";

export async function POST(req: NextRequest) {
  try {
    // Require organizer/volunteer auth
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const decoded = await adminAuth.verifyIdToken(authHeader.slice(7));
    // For MVP: any authenticated user can do walk-up. In production: check role
    if (!decoded.uid) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const {
      eventId,
      ticketTypeId,
      quantity,
      paymentMethod,
      attendeeName,
      attendeeEmail,
    } = body as {
      eventId: string;
      ticketTypeId: string;
      quantity: number;
      paymentMethod: "cash" | "paystack";
      attendeeName: string;
      attendeeEmail: string;
    };

    if (!eventId || !ticketTypeId || !quantity || !paymentMethod) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const eventDoc = await adminDb.collection("events").doc(eventId).get();
    if (!eventDoc.exists) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    const event = { id: eventDoc.id, ...eventDoc.data() } as Event;

    const ticketTypeDoc = await adminDb
      .collection("events")
      .doc(eventId)
      .collection("ticketTypes")
      .doc(ticketTypeId)
      .get();
    if (!ticketTypeDoc.exists) {
      return NextResponse.json({ error: "Ticket type not found" }, { status: 404 });
    }
    const ticketType = { id: ticketTypeDoc.id, ...ticketTypeDoc.data() } as TicketType;

    const remaining = ticketType.quantity - ticketType.soldCount;
    if (remaining < quantity) {
      return NextResponse.json({ error: "Not enough tickets available" }, { status: 409 });
    }

    const subtotalKobo = ticketType.priceKobo * quantity;
    const fees = calculateFees({
      subtotalKobo,
      platformFeeRate: event.platformFeeRate ?? 0.2,
      feeBearerPolicy: event.feeBearerPolicy ?? "buyer",
      currency: event.currency ?? "NGN",
    });

    if (paymentMethod === "cash") {
      // For cash: create order and tickets immediately
      const orderId = randomUUID();
      const now = Timestamp.now();
      const hmacSecret = process.env.HMAC_SECRET ?? "default-hmac-secret";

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
      for (let i = 0; i < quantity; i++) {
        const ticketId = randomUUID();
        const qrToken = generateQRToken(ticketId, eventId, hmacSecret);
        ticketsToIssue.push({
          ticketId,
          ticketTypeId,
          ticketTypeName: ticketType.name,
          attendeeName,
          attendeeEmail,
          priceKobo: ticketType.priceKobo,
          qrToken,
        });
      }

      await adminDb.runTransaction(async (tx) => {
        const orderRef = adminDb.collection("orders").doc(orderId);
        tx.set(orderRef, {
          userId: null,
          guestEmail: attendeeEmail,
          guestPhone: null,
          eventId,
          organizerId: event.organizerId,
          items: [
            {
              ticketTypeId,
              ticketTypeName: ticketType.name,
              quantity,
              unitPriceKobo: ticketType.priceKobo,
              subtotalKobo: fees.subtotalKobo,
            },
          ],
          subtotalKobo: fees.subtotalKobo,
          platformFeeKobo: fees.platformFeeKobo,
          paystackFeeKobo: 0, // cash: no Paystack fee
          totalKobo: fees.totalKobo,
          currency: event.currency ?? "NGN",
          platformFeeRate: event.platformFeeRate ?? 0.2,
          feeBearerPolicy: event.feeBearerPolicy ?? "buyer",
          promoCodeId: null,
          promoDiscountKobo: 0,
          paystackReference: `cash_${orderId}`,
          paystackTransactionId: null,
          status: "paid",
          fulfillmentStatus: "fulfilled",
          isWalkUp: true,
          walkUpPaymentMethod: "cash",
          createdAt: now,
          updatedAt: now,
        });

        // Create tickets
        for (const t of ticketsToIssue) {
          const ticketRef = adminDb.collection("tickets").doc(t.ticketId);
          tx.set(ticketRef, {
            orderId,
            userId: null,
            guestEmail: attendeeEmail,
            eventId,
            organizerId: event.organizerId,
            ticketTypeId: t.ticketTypeId,
            ticketTypeName: t.ticketTypeName,
            attendeeName: t.attendeeName,
            attendeeEmail: t.attendeeEmail,
            priceKobo: t.priceKobo,
            currency: event.currency ?? "NGN",
            status: "valid",
            qrToken: t.qrToken,
            issuedAt: now,
            updatedAt: now,
          });
        }

        // Update soldCount
        tx.update(ticketTypeDoc.ref, {
          soldCount: ticketType.soldCount + quantity,
        });
        tx.update(eventDoc.ref, {
          soldCount: (event.soldCount ?? 0) + quantity,
        });

        // Ledger entries
        for (const t of ticketsToIssue) {
          const saleRef = adminDb.collection("ledger").doc(randomUUID());
          tx.set(saleRef, {
            type: "sale",
            orderId,
            ticketId: t.ticketId,
            organizerId: event.organizerId,
            eventId,
            amountKobo: t.priceKobo,
            currency: event.currency ?? "NGN",
            description: `Walk-up cash sale: ${t.ticketTypeName}`,
            createdAt: now,
          });

          if (fees.platformFeeKobo > 0) {
            const feePerTicket = Math.round(fees.platformFeeKobo / quantity);
            const feeRef = adminDb.collection("ledger").doc(randomUUID());
            tx.set(feeRef, {
              type: "platform_fee",
              orderId,
              ticketId: t.ticketId,
              organizerId: event.organizerId,
              eventId,
              amountKobo: feePerTicket,
              currency: event.currency ?? "NGN",
              description: `Platform fee: ${t.ticketTypeName}`,
              createdAt: now,
            });
          }
        }
      });

      // Send ticket emails
      try {
        const eventName = event.title ?? "Event";
        const eventDate = event.startDate
          ? event.startDate.toDate().toLocaleDateString("en-NG", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })
          : "";
        const eventVenue = event.venueName ?? event.venueAddress ?? "Online";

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
      } catch {
        // non-critical
      }

      return NextResponse.json({ orderId, tickets: ticketsToIssue.map((t) => t.ticketId) });
    } else {
      // For paystack: initiate a Paystack transaction
      return NextResponse.json(
        { error: "Paystack walk-up not implemented yet" },
        { status: 501 }
      );
    }
  } catch (err) {
    console.error("Walk-up error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
