import { NextRequest, NextResponse } from "next/server";
import { adminDb, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp } from "firebase-admin/firestore";

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  try {
    const body = await req.json();
    const { code, eventId, ticketTypeId, subtotalKobo } = body;

    if (!code || !eventId) {
      return NextResponse.json(
        { error: "code and eventId are required" },
        { status: 400 }
      );
    }

    const snap = await adminDb
      .collection("promoCodes")
      .where("eventId", "==", eventId)
      .where("code", "==", code.toUpperCase())
      .where("isActive", "==", true)
      .limit(1)
      .get();

    if (snap.empty) {
      return NextResponse.json(
        { valid: false, error: "Invalid promo code" },
        { status: 200 }
      );
    }

    const promoDoc = snap.docs[0];
    const promo = promoDoc.data();

    // Check expiry
    if (
      promo.expiresAt &&
      (promo.expiresAt as Timestamp).toDate() < new Date()
    ) {
      return NextResponse.json(
        { valid: false, error: "Promo code has expired" },
        { status: 200 }
      );
    }

    // Check usage limit
    if (promo.usageLimit > 0 && promo.usedCount >= promo.usageLimit) {
      return NextResponse.json(
        { valid: false, error: "Promo code usage limit reached" },
        { status: 200 }
      );
    }

    // Check applicable ticket types
    if (
      promo.applicableTicketTypeIds.length > 0 &&
      ticketTypeId &&
      !promo.applicableTicketTypeIds.includes(ticketTypeId)
    ) {
      return NextResponse.json(
        { valid: false, error: "Promo code not valid for this ticket type" },
        { status: 200 }
      );
    }

    // Calculate discount
    let discountKobo = 0;
    const base = subtotalKobo ?? 0;

    if (promo.discountType === "percentage") {
      discountKobo = Math.round((base * promo.discountValue) / 100);
    } else {
      discountKobo = Math.min(promo.discountValue, base);
    }

    return NextResponse.json({
      valid: true,
      promoCodeId: promoDoc.id,
      discountKobo,
      discountType: promo.discountType,
      discountValue: promo.discountValue,
    });
  } catch (err) {
    console.error("validate promo-code error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
