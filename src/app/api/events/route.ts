import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { FieldValue, Timestamp } from "firebase-admin/firestore";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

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
    const {
      organizerId,
      title,
      description,
      category,
      tags,
      coverImage,
      gallery,
      startDate,
      endDate,
      timezone,
      venueType,
      venueName,
      venueAddress,
      venueCity,
      venueCoords,
      onlineLink,
      status,
      visibility,
      refundPolicy,
      ageRestriction,
      maxTicketsPerOrder,
      salesStart,
      salesEnd,
      terms,
      feeBearerPolicy,
      customSlug,
      ticketTypes,
    } = body;

    if (!organizerId || !title) {
      return NextResponse.json(
        { error: "organizerId and title are required" },
        { status: 400 }
      );
    }

    // Verify ownership
    const orgDoc = await adminDb.collection("organizers").doc(organizerId).get();
    if (!orgDoc.exists || orgDoc.data()?.ownerUid !== uid) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Build unique slug
    let baseSlug = customSlug ? slugify(customSlug) : slugify(title);
    let slug = baseSlug;
    let attempt = 0;
    while (true) {
      const slugSnap = await adminDb
        .collection("events")
        .where("slug", "==", slug)
        .limit(1)
        .get();
      if (slugSnap.empty) break;
      attempt++;
      slug = `${baseSlug}-${attempt}`;
    }

    // Calculate total capacity from ticket types
    const totalCapacity =
      ticketTypes?.reduce(
        (sum: number, tt: { quantity: number }) => sum + (tt.quantity ?? 0),
        0
      ) ?? 0;

    const eventRef = adminDb.collection("events").doc();

    const eventData = {
      id: eventRef.id,
      organizerId,
      title,
      slug,
      description: description ?? "",
      category: category ?? "other",
      tags: tags ?? [],
      coverImage: coverImage ?? "",
      gallery: gallery ?? [],
      startDate: startDate
        ? Timestamp.fromDate(new Date(startDate))
        : FieldValue.serverTimestamp(),
      endDate: endDate
        ? Timestamp.fromDate(new Date(endDate))
        : FieldValue.serverTimestamp(),
      timezone: timezone ?? "Africa/Lagos",
      venueType: venueType ?? "physical",
      venueName: venueName ?? null,
      venueAddress: venueAddress ?? null,
      venueCity: venueCity ?? null,
      venueCoords: venueCoords ?? null,
      onlineLink: onlineLink ?? null,
      status: status ?? "draft",
      visibility: visibility ?? "public",
      refundPolicy: refundPolicy ?? "No refunds",
      ageRestriction: ageRestriction ?? null,
      maxTicketsPerOrder: maxTicketsPerOrder ?? 10,
      salesStart: salesStart
        ? Timestamp.fromDate(new Date(salesStart))
        : FieldValue.serverTimestamp(),
      salesEnd: salesEnd
        ? Timestamp.fromDate(new Date(salesEnd))
        : FieldValue.serverTimestamp(),
      terms: terms ?? null,
      currency: "NGN",
      platformFeeRate: 0.2,
      feeBearerPolicy: feeBearerPolicy ?? "buyer",
      totalCapacity,
      soldCount: 0,
      checkedInCount: 0,
      viewCount: 0,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    await eventRef.set(eventData);

    // Create ticket types as subcollection
    if (ticketTypes && ticketTypes.length > 0) {
      const batch = adminDb.batch();
      ticketTypes.forEach(
        (
          tt: {
            name: string;
            description?: string;
            priceNGN: number;
            quantity: number;
            minPerOrder?: number;
            maxPerOrder?: number;
            salesStart?: string;
            salesEnd?: string;
            isHidden?: boolean;
            accessCode?: string;
            isFree?: boolean;
            isComplementary?: boolean;
            sortOrder?: number;
          },
          idx: number
        ) => {
          const ttRef = eventRef.collection("ticketTypes").doc();
          const priceKobo = Math.round((tt.priceNGN ?? 0) * 100);
          batch.set(ttRef, {
            id: ttRef.id,
            eventId: eventRef.id,
            name: tt.name,
            description: tt.description ?? null,
            priceKobo,
            quantity: tt.quantity ?? 0,
            soldCount: 0,
            minPerOrder: tt.minPerOrder ?? 1,
            maxPerOrder: tt.maxPerOrder ?? 10,
            salesStart: tt.salesStart
              ? Timestamp.fromDate(new Date(tt.salesStart))
              : FieldValue.serverTimestamp(),
            salesEnd: tt.salesEnd
              ? Timestamp.fromDate(new Date(tt.salesEnd))
              : FieldValue.serverTimestamp(),
            isHidden: tt.isHidden ?? false,
            accessCode: tt.accessCode ?? null,
            isFree: priceKobo === 0,
            isComplementary: tt.isComplementary ?? false,
            sortOrder: tt.sortOrder ?? idx,
            createdAt: FieldValue.serverTimestamp(),
          });
        }
      );
      await batch.commit();
    }

    return NextResponse.json({ id: eventRef.id, slug });
  } catch (err) {
    console.error("POST /api/events error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
