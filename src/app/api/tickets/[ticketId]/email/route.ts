import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { sendSingleTicketEmail } from "@/lib/email/sendTickets";
import type { Timestamp } from "firebase-admin/firestore";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ ticketId: string }> }
) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();
  try {
    const { ticketId } = await params;

    // Require auth (organizer use)
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    await adminAuth.verifyIdToken(authHeader.slice(7));

    const ticketDoc = await adminDb.collection("tickets").doc(ticketId).get();
    if (!ticketDoc.exists) {
      return NextResponse.json({ error: "Ticket not found" }, { status: 404 });
    }
    const ticket = ticketDoc.data()!;

    const eventDoc = await adminDb.collection("events").doc(ticket.eventId as string).get();
    const eventData = eventDoc.data() ?? {};
    const eventName = (eventData.title as string) ?? "Event";
    const eventDate = eventData.startDate
      ? (eventData.startDate as Timestamp).toDate().toLocaleDateString("en-NG", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
      : "";
    const eventVenue =
      (eventData.venueName as string) ?? (eventData.venueAddress as string) ?? "Online";

    await sendSingleTicketEmail({
      eventName,
      eventDate,
      eventVenue,
      attendeeName: ticket.attendeeName as string,
      ticketType: ticket.ticketTypeName as string,
      ticketId,
      qrToken: ticket.qrToken as string,
      attendeeEmail: ticket.attendeeEmail as string,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Resend email error:", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
