import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import type { Timestamp } from "firebase-admin/firestore";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();
  const { eventId } = await params;

  const sessionCookie = req.cookies.get("__session")?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    if (decoded.organizer !== true && decoded.admin !== true) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const snap = await adminDb
    .collection("tickets")
    .where("eventId", "==", eventId)
    .orderBy("issuedAt", "asc")
    .get();

  const rows: string[] = [
    "Ticket ID,Order ID,Attendee Name,Attendee Email,Ticket Type,Status,Issued At,Check-In Time",
  ];

  for (const doc of snap.docs) {
    const d = doc.data();
    const issuedAt = d.issuedAt
      ? (d.issuedAt as Timestamp).toDate().toISOString()
      : "";
    const checkInTime = d.checkInTime
      ? (d.checkInTime as Timestamp).toDate().toISOString()
      : "";
    const row = [
      doc.id,
      d.orderId,
      `"${(d.attendeeName as string).replace(/"/g, '""')}"`,
      d.attendeeEmail,
      `"${(d.ticketTypeName as string).replace(/"/g, '""')}"`,
      d.status,
      issuedAt,
      checkInTime,
    ].join(",");
    rows.push(row);
  }

  const csv = rows.join("\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv",
      "Content-Disposition": `attachment; filename="attendees-${eventId}.csv"`,
    },
  });
}
