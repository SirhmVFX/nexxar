import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";

export async function GET(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  // Auth required
  const sessionCookie = req.cookies.get("__session")?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    const hasAccess =
      decoded.volunteer === true ||
      decoded.organizer === true ||
      decoded.admin === true;
    if (!hasAccess) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Scope volunteers to their assigned events only (bypass for admin/organizer owners)
    if (decoded.volunteer === true && decoded.admin !== true) {
      const eventIdParam = new URL(req.url).searchParams.get("eventId");
      if (eventIdParam) {
        const isOrgOwner =
          decoded.organizer === true &&
          await adminDb.collection("events").doc(eventIdParam).get()
            .then((snap) => snap.exists && (snap.data()!.organizerId as string) === decoded.uid)
            .catch(() => false);
        if (!isOrgOwner) {
          const volunteerEventIds = Array.isArray(decoded.eventIds)
            ? (decoded.eventIds as string[])
            : [];
          if (!volunteerEventIds.includes(eventIdParam)) {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
          }
        }
      }
    }
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(req.url);
  const eventId = url.searchParams.get("eventId");
  const q = url.searchParams.get("q")?.toLowerCase() ?? "";

  if (!eventId) {
    return NextResponse.json({ error: "eventId is required" }, { status: 400 });
  }

  // Fetch all tickets for this event (up to 500)
  const snap = await adminDb
    .collection("tickets")
    .where("eventId", "==", eventId)
    .limit(500)
    .get();

  interface TicketSummary {
    id: string;
    attendeeName: string;
    attendeeEmail: string;
    ticketTypeName: string;
    status: string;
    orderId: string;
    checkInTime?: string;
  }

  const tickets: TicketSummary[] = snap.docs
    .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        attendeeName: d.attendeeName as string,
        attendeeEmail: d.attendeeEmail as string,
        ticketTypeName: d.ticketTypeName as string,
        status: d.status as string,
        orderId: d.orderId as string,
        checkInTime: d.checkInTime
          ? (d.checkInTime as { toDate: () => Date }).toDate().toISOString()
          : undefined,
      };
    })
    .filter((t) => {
      if (!q) return true;
      return (
        t.attendeeName.toLowerCase().includes(q) ||
        t.attendeeEmail.toLowerCase().includes(q) ||
        t.orderId.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    });

  return NextResponse.json({ tickets });
}
