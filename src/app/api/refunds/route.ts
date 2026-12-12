import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp } from "firebase-admin/firestore";
import { randomUUID } from "crypto";
import { sendRefundNotification } from "@/lib/notifications/email";

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  const sessionCookie = req.cookies.get("__session")?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let decoded: Awaited<ReturnType<typeof adminAuth.verifySessionCookie>>;
  try {
    decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    if (decoded.organizer !== true && decoded.admin !== true) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body?.orderId) {
    return NextResponse.json({ error: "orderId is required" }, { status: 400 });
  }

  const { orderId, reason } = body as { orderId: string; reason?: string };

  const orderDoc = await adminDb.collection("orders").doc(orderId).get();
  if (!orderDoc.exists) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  const order = orderDoc.data()!;

  // Ownership check: only the organizer who owns this order (or an admin) may refund it
  if (decoded.admin !== true && decoded.uid !== order.organizerId) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (order.status !== "paid") {
    return NextResponse.json(
      { error: "Only paid orders can be refunded" },
      { status: 400 }
    );
  }

  // Initiate refund via Paystack
  const paystackSecret = process.env.PAYSTACK_SECRET_KEY ?? "";
  let paystackRefundId: string | null = null;

  try {
    const refundRes = await fetch("https://api.paystack.co/refund", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        transaction: order.paystackReference as string,
        amount: order.totalKobo as number,
        merchant_note: reason ?? "Refund requested by organizer",
        customer_note: "Your refund has been initiated",
      }),
    });

    if (refundRes.ok) {
      const refundData = (await refundRes.json()) as {
        data?: { id?: string | number };
      };
      paystackRefundId = String(refundData.data?.id ?? "");
    } else {
      const errText = await refundRes.text();
      console.error("Paystack refund error:", errText);
      return NextResponse.json(
        { error: "Paystack refund failed" },
        { status: 502 }
      );
    }
  } catch (err) {
    console.error("Paystack refund fetch error:", err);
    return NextResponse.json({ error: "Refund request failed" }, { status: 500 });
  }

  const now = Timestamp.now();
  const refundId = randomUUID();

  await adminDb.runTransaction(async (tx) => {
    // Update order
    tx.update(orderDoc.ref, {
      status: "refunded",
      paystackRefundId,
      refundReason: reason ?? null,
      updatedAt: now,
    });

    // Cancel all tickets
    const ticketsSnap = await adminDb
      .collection("tickets")
      .where("orderId", "==", orderId)
      .get();

    for (const ticketDoc of ticketsSnap.docs) {
      tx.update(ticketDoc.ref, { status: "refunded", updatedAt: now });
    }

    // Write ledger entry
    const ledgerRef = adminDb.collection("ledger").doc(refundId);
    tx.set(ledgerRef, {
      id: refundId,
      type: "refund",
      orderId,
      organizerId: order.organizerId,
      eventId: order.eventId,
      amountKobo: -(order.totalKobo as number),
      currency: order.currency,
      description: `Refund for order ${orderId}`,
      createdAt: now,
    });
  });

  // Send notification
  try {
    const attendeeEmail = (order.guestEmail as string) ?? "";
    if (attendeeEmail) {
      await sendRefundNotification(
        { id: orderId, email: attendeeEmail },
        order.totalKobo as number
      );
    }
  } catch (err) {
    console.error("Refund notification failed:", err);
  }

  return NextResponse.json({ success: true, refundId: paystackRefundId });
}
