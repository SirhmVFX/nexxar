import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp } from "firebase-admin/firestore";
import { randomUUID } from "crypto";
import { sendPayoutNotification } from "@/lib/notifications/email";

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  const sessionCookie = req.cookies.get("__session")?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let callerUid: string;
  let decoded: Awaited<ReturnType<typeof adminAuth.verifySessionCookie>>;
  try {
    decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    if (decoded.organizer !== true && decoded.admin !== true) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    callerUid = decoded.uid;
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body?.organizerId || !body?.amountKobo) {
    return NextResponse.json(
      { error: "organizerId and amountKobo are required" },
      { status: 400 }
    );
  }

  const { organizerId, amountKobo, reason } = body as {
    organizerId: string;
    amountKobo: number;
    reason?: string;
  };

  // Load organizer to get Paystack subaccount
  const orgDoc = await adminDb.collection("organizers").doc(organizerId).get();
  if (!orgDoc.exists) {
    return NextResponse.json({ error: "Organizer not found" }, { status: 404 });
  }

  const org = orgDoc.data()!;
  const paystackSubaccountCode = org.paystackSubaccountCode as string | undefined;

  // Ownership check: only the organizer who owns this profile (or an admin) may initiate a payout
  if (decoded.admin !== true && decoded.uid !== org.ownerUid) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!paystackSubaccountCode) {
    return NextResponse.json(
      { error: "Organizer has no Paystack subaccount" },
      { status: 400 }
    );
  }

  const paystackSecret = process.env.PAYSTACK_SECRET_KEY ?? "";

  // Create transfer recipient from subaccount (Paystack transfer to subaccount)
  // Note: Paystack payouts use the Transfer API
  let transferCode: string | null = null;

  try {
    const transferRes = await fetch("https://api.paystack.co/transfer", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackSecret}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        source: "balance",
        amount: amountKobo,
        recipient: paystackSubaccountCode,
        reason: reason ?? `Payout for organizer ${organizerId}`,
        currency: "NGN",
      }),
    });

    if (transferRes.ok) {
      const transferData = (await transferRes.json()) as {
        data?: { transfer_code?: string };
      };
      transferCode = transferData.data?.transfer_code ?? null;
    } else {
      const errText = await transferRes.text();
      console.error("Paystack transfer error:", errText);
      return NextResponse.json(
        { error: "Paystack transfer failed" },
        { status: 502 }
      );
    }
  } catch (err) {
    console.error("Paystack transfer fetch error:", err);
    return NextResponse.json({ error: "Payout request failed" }, { status: 500 });
  }

  const now = Timestamp.now();
  const payoutId = randomUUID();

  // Write payout record and ledger entry
  await adminDb.runTransaction(async (tx) => {
    const payoutRef = adminDb.collection("payouts").doc(payoutId);
    tx.set(payoutRef, {
      id: payoutId,
      organizerId,
      amountKobo,
      currency: "NGN",
      paystackTransferCode: transferCode,
      status: "initiated",
      reason: reason ?? null,
      initiatedBy: callerUid,
      createdAt: now,
      updatedAt: now,
    });

    const ledgerRef = adminDb.collection("ledger").doc(payoutId);
    tx.set(ledgerRef, {
      id: payoutId,
      type: "payout",
      organizerId,
      eventId: "",
      amountKobo: -amountKobo,
      currency: "NGN",
      description: `Payout initiated: ${transferCode ?? ""}`,
      createdAt: now,
    });
  });

  // Send notification
  try {
    const orgEmail = org.contactEmail as string;
    const orgName = org.name as string;
    if (orgEmail) {
      await sendPayoutNotification(
        { email: orgEmail, name: orgName },
        amountKobo
      );
    }
  } catch (err) {
    console.error("Payout notification failed:", err);
  }

  return NextResponse.json({ success: true, payoutId, transferCode });
}
