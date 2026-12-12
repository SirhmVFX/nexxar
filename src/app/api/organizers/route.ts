import { NextRequest, NextResponse } from "next/server";
import { adminDb, adminAuth, isFirebaseConfigured, firebaseUnavailableResponse } from "@/lib/firebase/admin";
import { FieldValue } from "firebase-admin/firestore";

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
      name,
      logo,
      banner,
      bio,
      website,
      instagram,
      twitter,
      contactEmail,
      contactPhone,
    } = body;

    if (!name || !contactEmail) {
      return NextResponse.json(
        { error: "name and contactEmail are required" },
        { status: 400 }
      );
    }

    // Check if organizer already exists for this user
    const existing = await adminDb
      .collection("organizers")
      .where("ownerUid", "==", uid)
      .limit(1)
      .get();

    if (!existing.empty) {
      const doc = existing.docs[0];
      // Update existing
      await doc.ref.update({
        name,
        logo: logo ?? null,
        banner: banner ?? null,
        bio: bio ?? null,
        website: website ?? null,
        instagram: instagram ?? null,
        twitter: twitter ?? null,
        contactEmail,
        contactPhone: contactPhone ?? null,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return NextResponse.json({ id: doc.id });
    }

    // Build unique slug
    let baseSlug = slugify(name);
    let slug = baseSlug;
    let attempt = 0;
    while (true) {
      const slugSnap = await adminDb
        .collection("organizers")
        .where("slug", "==", slug)
        .limit(1)
        .get();
      if (slugSnap.empty) break;
      attempt++;
      slug = `${baseSlug}-${attempt}`;
    }

    const ref = adminDb.collection("organizers").doc();
    await ref.set({
      id: ref.id,
      ownerUid: uid,
      name,
      slug,
      logo: logo ?? null,
      banner: banner ?? null,
      bio: bio ?? null,
      website: website ?? null,
      instagram: instagram ?? null,
      twitter: twitter ?? null,
      contactEmail,
      contactPhone: contactPhone ?? null,
      kycStatus: "pending",
      status: "active",
      verified: false,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return NextResponse.json({ id: ref.id, slug });
  } catch (err) {
    console.error("POST /api/organizers error:", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
