import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { Timestamp } from "firebase-admin/firestore";
import { randomUUID } from "crypto";
import { sendVolunteerInvite } from "@/lib/notifications/email";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ eventId: string }> }
) {
  if (!isFirebaseConfigured) return firebaseUnavailableResponse();
  const { eventId } = await params;

  // Verify caller is organizer or admin
  const sessionCookie = req.cookies.get("__session")?.value;
  if (!sessionCookie) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let callerUid: string;
  try {
    const decoded = await adminAuth.verifySessionCookie(sessionCookie, true);
    const hasAccess =
      decoded.organizer === true || decoded.admin === true;
    if (!hasAccess) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
    callerUid = decoded.uid;
  } catch {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Verify event exists and caller is the organizer
  const eventDoc = await adminDb.collection("events").doc(eventId).get();
  if (!eventDoc.exists) {
    return NextResponse.json({ error: "Event not found" }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  if (!body?.email) {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }

  const { email, phone, role, shiftStart, shiftEnd, gate } = body as {
    email: string;
    phone?: string;
    role: "scanner" | "lead";
    shiftStart?: string;
    shiftEnd?: string;
    gate?: string;
  };

  if (role !== "scanner" && role !== "lead") {
    return NextResponse.json(
      { error: "role must be scanner or lead" },
      { status: 400 }
    );
  }

  // Look up user by email
  let userId: string;
  let isNew = false;
  try {
    const userRecord = await adminAuth.getUserByEmail(email);
    userId = userRecord.uid;
  } catch {
    // Create placeholder user
    const newUser = await adminAuth.createUser({
      email,
      displayName: email.split("@")[0],
    });
    userId = newUser.uid;

    // Create user document
    await adminDb.collection("users").doc(userId).set({
      uid: userId,
      email,
      displayName: email.split("@")[0],
      phone: phone ?? null,
      role: "attendee",
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    });
    isNew = true;
  }

  // Set volunteer custom claim, merging eventId into eventIds array and preserving existing claims
  const existingUser = await adminAuth.getUser(userId);
  const existingClaims = (existingUser.customClaims ?? {}) as Record<string, unknown>;
  const existingEventIds: string[] = Array.isArray(existingClaims.eventIds)
    ? (existingClaims.eventIds as string[])
    : [];
  const mergedEventIds = existingEventIds.includes(eventId)
    ? existingEventIds
    : [...existingEventIds, eventId];
  await adminAuth.setCustomUserClaims(userId, {
    ...existingClaims,
    volunteer: true,
    eventIds: mergedEventIds,
  });

  // Write volunteer document
  const volunteerData = {
    userId,
    email,
    phone: phone ?? null,
    role,
    shiftStart: shiftStart ?? null,
    shiftEnd: shiftEnd ?? null,
    gate: gate ?? null,
    assignedAt: Timestamp.now(),
    assignedBy: callerUid,
  };

  await adminDb
    .collection("events")
    .doc(eventId)
    .collection("volunteers")
    .doc(userId)
    .set(volunteerData);

  // Send invite email
  try {
    const eventData = eventDoc.data()!;
    await sendVolunteerInvite(
      { email, role, gate, shiftStart, shiftEnd, isNew },
      {
        id: eventId,
        title: eventData.title as string,
        startDate: (eventData.startDate as Timestamp).toDate().toLocaleDateString("en-NG", {
          weekday: "long",
          day: "numeric",
          month: "long",
          year: "numeric",
        }),
        venueName: (eventData.venueName as string) ?? "",
      }
    );
  } catch (err) {
    console.error("Failed to send volunteer invite:", err);
  }

  return NextResponse.json({ success: true, userId, isNew }, { status: 201 });
}
