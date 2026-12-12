import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp, FieldValue } from "firebase-admin/firestore";
import { randomUUID } from "crypto";
import crypto from "crypto";
import { checkRateLimit, rateLimitResponse } from "@/lib/security/rateLimit";

export async function POST(req: NextRequest) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();

  // Rate limit
  const rl = checkRateLimit(req, "checkin");
  if (!rl.allowed) return rateLimitResponse(rl.resetAt);

  // Auth required
  const sessionCookie = req.cookies.get("__session")?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let callerUid: string;
  let callerName = "Scanner";
  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    const hasAccess =
      decoded.volunteer === true ||
      decoded.organizer === true ||
      decoded.admin === true;
    if (!hasAccess) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    callerUid = decoded.uid;
    callerName = (decoded.name as string) ?? callerUid;
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  const { qrToken, eventId, scanMethod, deviceInfo, ticketId: manualTicketId } = body as {
    qrToken?: string;
    ticketId?: string;
    eventId: string;
    scanMethod: "qr" | "barcode" | "manual";
    deviceInfo?: string;
  };

  if (!eventId || !scanMethod) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  // --- Manual check-in branch ---
  if (scanMethod === "manual") {
    if (!manualTicketId) {
      return NextResponse.json({ error: "ticketId is required for manual check-in" }, { status: 400 });
    }

    // Verify caller is scoped to this event
    // Re-read decoded claims (already verified above, but we need the full decoded object here)
    let decodedForManual: Awaited<ReturnType<typeof adminAuth.verifySessionCookie>>;
    try {
      const cookie = req.cookies.get("__session")?.value ?? "";
      decodedForManual = await adminAuth.verifySessionCookie(cookie, true);
    } catch {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const isAdmin = decodedForManual.admin === true;
    let isOrganizerForEvent = false;
    if (!isAdmin && decodedForManual.organizer === true) {
      // Check if organizer owns the event
      const eventDoc = await adminDb.collection("events").doc(eventId).get();
      if (eventDoc.exists) {
        isOrganizerForEvent = (eventDoc.data()!.organizerId as string) === decodedForManual.uid;
      }
    }

    const isVolunteerForEvent =
      decodedForManual.volunteer === true &&
      Array.isArray(decodedForManual.eventIds) &&
      (decodedForManual.eventIds as string[]).includes(eventId);

    if (!isAdmin && !isOrganizerForEvent && !isVolunteerForEvent) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const ticketRef = adminDb.collection("tickets").doc(manualTicketId);
    const eventRef = adminDb.collection("events").doc(eventId);

    type CheckinResult = {
      result: string;
      attendeeName?: string;
      ticketTypeName?: string;
      checkInTime?: string;
      scannerName?: string;
      message?: string;
    };

    let manualResult: CheckinResult;
    const manualCheckInId = randomUUID();
    const manualNow = Timestamp.now();

    try {
      manualResult = await adminDb.runTransaction(async (tx) => {
        const ticketSnap = await tx.get(ticketRef);

        if (!ticketSnap.exists) {
          return { result: "invalid", message: "Ticket not found" };
        }

        const ticket = ticketSnap.data()!;

        if (ticket.eventId !== eventId) {
          return { result: "invalid", message: "Ticket is for a different event" };
        }

        if (ticket.status === "used") {
          return {
            result: "already_used",
            attendeeName: ticket.attendeeName as string,
            ticketTypeName: ticket.ticketTypeName as string,
            checkInTime: (ticket.checkInTime as Timestamp)?.toDate().toISOString(),
            scannerName: callerName,
          };
        }

        if (ticket.status === "cancelled" || ticket.status === "refunded") {
          return { result: "cancelled", message: `Ticket is ${ticket.status as string}` };
        }

        if (ticket.status !== "valid") {
          return { result: "invalid", message: "Ticket is not valid" };
        }

        tx.update(ticketRef, {
          status: "used",
          checkInId: manualCheckInId,
          checkInTime: manualNow,
          updatedAt: manualNow,
        });

        const checkinRef = adminDb.collection("checkins").doc(manualCheckInId);
        tx.set(checkinRef, {
          id: manualCheckInId,
          ticketId: manualTicketId,
          eventId,
          organizerId: ticket.organizerId,
          volunteerId: callerUid,
          volunteerName: callerName,
          attendeeName: ticket.attendeeName,
          ticketTypeName: ticket.ticketTypeName,
          scanMethod: "manual",
          result: "success",
          deviceInfo: deviceInfo ?? null,
          undone: false,
          scannedAt: manualNow,
        });

        tx.update(eventRef, {
          checkedInCount: FieldValue.increment(1),
        });

        return {
          result: "success",
          attendeeName: ticket.attendeeName as string,
          ticketTypeName: ticket.ticketTypeName as string,
          checkInTime: manualNow.toDate().toISOString(),
        };
      });
    } catch (err) {
      console.error("Manual check-in transaction failed:", err);
      return NextResponse.json({ error: "Internal error" }, { status: 500 });
    }

    await writeAudit({
      ticketId: manualTicketId,
      eventId,
      volunteerId: callerUid,
      volunteerName: callerName,
      scanMethod: "manual",
      result: manualResult.result,
      deviceInfo,
      checkInId: manualResult.result === "success" ? manualCheckInId : undefined,
    });

    return NextResponse.json(manualResult);
  }

  // --- QR / barcode path ---
  if (!qrToken) {
    return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
  }

  // Volunteer event-scoping check for QR path
  {
    const cookie = req.cookies.get("__session")?.value ?? "";
    const dec = await adminAuth.verifySessionCookie(cookie, true).catch(() => null);
    if (dec && dec.volunteer === true && dec.admin !== true) {
      const isOrgForEvent = dec.organizer === true &&
        await adminDb.collection("events").doc(eventId).get()
          .then((snap) => snap.exists && (snap.data()!.organizerId as string) === dec.uid)
          .catch(() => false);
      if (!isOrgForEvent) {
        const volunteerEventIds = Array.isArray(dec.eventIds) ? (dec.eventIds as string[]) : [];
        if (!volunteerEventIds.includes(eventId)) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      }
    }
  }

  // Parse token: format is {ticketId}|{hmac}
  const pipeIdx = qrToken.indexOf("|");
  if (pipeIdx === -1) {
    await writeAudit({
      ticketId: "unknown",
      eventId,
      volunteerId: callerUid,
      volunteerName: callerName,
      scanMethod,
      result: "invalid",
      deviceInfo,
    });
    return NextResponse.json({ result: "invalid", message: "Malformed token" });
  }

  const ticketId = qrToken.substring(0, pipeIdx);
  const hmac = qrToken.substring(pipeIdx + 1);

  // Verify HMAC: format generated by qr.ts is HMAC-SHA256(secret, `${ticketId}:${eventId}`)
  const secret = process.env.HMAC_SECRET ?? "default-hmac-secret";
  const expectedHmac = crypto
    .createHmac("sha256", secret)
    .update(`${ticketId}:${eventId}`)
    .digest("hex");

  let hmacValid = false;
  if (hmac.length === expectedHmac.length) {
    try {
      hmacValid = crypto.timingSafeEqual(
        Buffer.from(hmac, "hex"),
        Buffer.from(expectedHmac, "hex")
      );
    } catch {
      hmacValid = false;
    }
  }

  if (!hmacValid) {
    await writeAudit({
      ticketId,
      eventId,
      volunteerId: callerUid,
      volunteerName: callerName,
      scanMethod,
      result: "invalid",
      deviceInfo,
    });
    return NextResponse.json({ result: "invalid", message: "Invalid token signature" });
  }

  // Firestore transaction
  const ticketRef = adminDb.collection("tickets").doc(ticketId);
  const eventRef = adminDb.collection("events").doc(eventId);

  type CheckinResult = {
    result: string;
    attendeeName?: string;
    ticketTypeName?: string;
    checkInTime?: string;
    scannerName?: string;
    message?: string;
  };

  let checkInResult: CheckinResult;
  const checkInId = randomUUID();
  const now = Timestamp.now();

  try {
    checkInResult = await adminDb.runTransaction(async (tx) => {
      const ticketSnap = await tx.get(ticketRef);

      if (!ticketSnap.exists) {
        return { result: "invalid", message: "Ticket not found" };
      }

      const ticket = ticketSnap.data()!;

      // Event mismatch
      if (ticket.eventId !== eventId) {
        return { result: "invalid", message: "Ticket is for a different event" };
      }

      if (ticket.status === "used") {
        return {
          result: "already_used",
          attendeeName: ticket.attendeeName as string,
          ticketTypeName: ticket.ticketTypeName as string,
          checkInTime: (ticket.checkInTime as Timestamp)?.toDate().toISOString(),
          scannerName: callerName,
        };
      }

      if (ticket.status === "cancelled" || ticket.status === "refunded") {
        return { result: "cancelled", message: `Ticket is ${ticket.status as string}` };
      }

      if (ticket.status !== "valid") {
        return { result: "invalid", message: "Ticket is not valid" };
      }

      // Mark used
      tx.update(ticketRef, {
        status: "used",
        checkInId,
        checkInTime: now,
        updatedAt: now,
      });

      // Create checkin doc
      const checkinRef = adminDb.collection("checkins").doc(checkInId);
      tx.set(checkinRef, {
        id: checkInId,
        ticketId,
        eventId,
        organizerId: ticket.organizerId,
        volunteerId: callerUid,
        volunteerName: callerName,
        attendeeName: ticket.attendeeName,
        ticketTypeName: ticket.ticketTypeName,
        scanMethod,
        result: "success",
        deviceInfo: deviceInfo ?? null,
        undone: false,
        scannedAt: now,
      });

      // Increment event checkedInCount
      tx.update(eventRef, {
        checkedInCount: FieldValue.increment(1),
      });

      return {
        result: "success",
        attendeeName: ticket.attendeeName as string,
        ticketTypeName: ticket.ticketTypeName as string,
        checkInTime: now.toDate().toISOString(),
      };
    });
  } catch (err) {
    console.error("Check-in transaction failed:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }

  // Write audit log regardless of result
  await writeAudit({
    ticketId,
    eventId,
    volunteerId: callerUid,
    volunteerName: callerName,
    scanMethod,
    result: checkInResult.result,
    deviceInfo,
    checkInId: checkInResult.result === "success" ? checkInId : undefined,
  });

  return NextResponse.json(checkInResult);
}

async function writeAudit(data: {
  ticketId: string;
  eventId: string;
  volunteerId: string;
  volunteerName: string;
  scanMethod: string;
  result: string;
  deviceInfo?: string;
  checkInId?: string;
}) {
  try {
    await adminDb.collection("checkin_audit").add({
      ...data,
      createdAt: Timestamp.now(),
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
