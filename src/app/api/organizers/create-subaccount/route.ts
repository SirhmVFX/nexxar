import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const token = authHeader.slice(7);
    const decoded = await adminAuth.verifyIdToken(token);
    const uid = decoded.uid;

    const body = await req.json();
    const { organizerId, businessName, bankCode, accountNumber, description } =
      body;

    if (!organizerId || !businessName || !bankCode || !accountNumber) {
      return NextResponse.json(
        { error: "organizerId, businessName, bankCode, accountNumber required" },
        { status: 400 }
      );
    }

    // Verify ownership
    const orgDoc = await adminDb.collection("organizers").doc(organizerId).get();
    if (!orgDoc.exists || orgDoc.data()?.ownerUid !== uid) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const paystackKey = process.env.PAYSTACK_SECRET_KEY;
    if (!paystackKey) {
      return NextResponse.json(
        { error: "Paystack not configured" },
        { status: 500 }
      );
    }

    const res = await fetch("https://api.paystack.co/subaccount", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${paystackKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        business_name: businessName,
        bank_code: bankCode,
        account_number: accountNumber,
        percentage_charge: 80, // organizer keeps 80%; platform takes 20%
        description: description ?? businessName,
        settlement_bank: bankCode,
      }),
    });
    const data = await res.json();

    if (!res.ok || !data.status) {
      return NextResponse.json(
        { error: data.message ?? "Subaccount creation failed" },
        { status: 400 }
      );
    }

    const subaccountCode = data.data.subaccount_code;
    const subaccountId = data.data.id?.toString();

    await adminDb.collection("organizers").doc(organizerId).update({
      paystackSubaccountCode: subaccountCode,
      paystackSubaccountId: subaccountId,
      bankCode,
      bankAccountNumber: accountNumber,
      bankAccountName: data.data.account_name ?? null,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ subaccountCode, subaccountId });
  } catch (err) {
    console.error("create-subaccount error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
