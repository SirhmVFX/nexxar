import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { calculateFees } from "@/lib/payments/fees";
import { randomUUID } from "crypto";
import type { Event, TicketType } from "@/lib/db/types";
import { checkRateLimit, rateLimitResponse } from "@/lib/security/rateLimit";

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  // Rate limit
  const rl = checkRateLimit(req, "checkout-reserve");
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  try {
    const body = await req.json();
    const { eventId, items, promoCodeId } = body as {
      eventId: string;
      items: { ticketTypeId: string; quantity: number }[];
      promoCodeId?: string;
    };

    if (!eventId || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "eventId and items are required" }, { status: 400 });
    }

    // Identify user or guest
    let userId: string | undefined;
    let guestEmail: string | undefined;
    const authHeader = req.headers.get("Authorization");
    if (authHeader?.startsWith("Bearer ")) {
      try {
        const decoded = await adminAuth.verifyIdToken(authHeader.slice(7));
        userId = decoded.uid;
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
      } catch (_e) {
        // fall through to guest
      }
    }
    if (!userId) {
      guestEmail = body.guestEmail;
    }

    // Load event
    const eventDoc = await adminDb.collection("events").doc(eventId).get();
    if (!eventDoc.exists) {
      return NextResponse.json({ error: "Event not found" }, { status: 404 });
    }
    const event = { id: eventDoc.id, ...eventDoc.data() } as Event;

    // Promo code
    let promoDiscountKobo = 0;
    let resolvedPromoCodeId: string | undefined;
    if (promoCodeId) {
      const promoDoc = await adminDb.collection("promoCodes").doc(promoCodeId).get();
      if (promoDoc.exists) {
        const promo = promoDoc.data()!;
        if (promo.isActive && promo.eventId === eventId) {
          resolvedPromoCodeId = promoCodeId;
          // We store a placeholder; actual discount computed after subtotal
          promoDiscountKobo = 0; // Will be calculated below
        }
      }
    }

    // Run Firestore transaction to atomically reserve tickets
    const reservationId = randomUUID();
    const expiresAt = Timestamp.fromDate(new Date(Date.now() + 10 * 60 * 1000));

    let subtotalKobo = 0;

    const result = await adminDb.runTransaction(async (tx) => {
      // Load all ticket types
      const ticketTypeRefs = items.map((item) =>
        adminDb
          .collection("events")
          .doc(eventId)
          .collection("ticketTypes")
          .doc(item.ticketTypeId)
      );
      const ticketTypeDocs = await Promise.all(ticketTypeRefs.map((ref) => tx.get(ref)));

      for (let i = 0; i < items.length; i++) {
        const ttDoc = ticketTypeDocs[i];
        if (!ttDoc.exists) {
          throw new Error(`TicketType ${items[i].ticketTypeId} not found`);
        }
        const tt = { id: ttDoc.id, ...ttDoc.data() } as TicketType;
        const remaining = tt.quantity - tt.soldCount;
        if (remaining < items[i].quantity) {
          throw Object.assign(new Error(`Ticket type "${tt.name}" is sold out`), { code: 409 });
        }
        subtotalKobo += tt.priceKobo * items[i].quantity;
        // Decrement soldCount atomically
        tx.update(ticketTypeRefs[i], {
          soldCount: FieldValue.increment(items[i].quantity),
        });
      }

      // Calculate promo discount if applicable
      if (resolvedPromoCodeId) {
        const promoDoc = await tx.get(adminDb.collection("promoCodes").doc(resolvedPromoCodeId));
        if (promoDoc.exists) {
          const promo = promoDoc.data()!;
          if (promo.discountType === "percentage") {
            promoDiscountKobo = Math.round(subtotalKobo * (promo.discountValue / 100));
          } else {
            promoDiscountKobo = promo.discountValue;
          }
          promoDiscountKobo = Math.min(promoDiscountKobo, subtotalKobo);
        }
      }

      const adjustedSubtotal = subtotalKobo - promoDiscountKobo;
      const fees = calculateFees({
        subtotalKobo: adjustedSubtotal,
        platformFeeRate: event.platformFeeRate ?? 0.2,
        feeBearerPolicy: event.feeBearerPolicy ?? "buyer",
        currency: event.currency ?? "NGN",
      });

      // Create reservation document
      const reservationRef = adminDb.collection("reservations").doc(reservationId);
      tx.set(reservationRef, {
        eventId,
        items,
        userId: userId ?? null,
        guestEmail: guestEmail ?? null,
        promoCodeId: resolvedPromoCodeId ?? null,
        promoDiscountKobo,
        subtotalKobo: fees.subtotalKobo,
        platformFeeKobo: fees.platformFeeKobo,
        paystackFeeKobo: fees.paystackFeeKobo,
        totalKobo: fees.totalKobo,
        currency: event.currency ?? "NGN",
        expiresAt,
        status: "held",
        createdAt: Timestamp.now(),
      });

      return { fees, promoDiscountKobo };
    });

    return NextResponse.json({
      reservationId,
      expiresAt: expiresAt.toDate().toISOString(),
      priceSummary: {
        subtotalKobo: result.fees.subtotalKobo,
        platformFeeKobo: result.fees.platformFeeKobo,
        paystackFeeKobo: result.fees.paystackFeeKobo,
        totalKobo: result.fees.totalKobo,
        promoDiscountKobo: result.promoDiscountKobo,
        currency: event.currency ?? "NGN",
      },
    });
  } catch (err: unknown) {
    const e = err as { code?: number; message?: string };
    if (e.code === 409) {
      return NextResponse.json({ error: e.message }, { status: 409 });
    }
    console.error("Reserve error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
