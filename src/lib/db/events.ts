import { adminDb, isFirebaseConfigured } from "@/lib/firebase/admin";
import type { Event, TicketType } from "./types";

export async function getPublishedEvents(limit = 20): Promise<Event[]> {
  if (!isFirebaseConfigured) return [];
  const snap = await adminDb
    .collection("events")
    .where("status", "==", "published")
    .where("visibility", "==", "public")
    .orderBy("startDate", "asc")
    .limit(limit)
    .get();

  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Event));
}

export async function getFeaturedEvents(limit = 8): Promise<Event[]> {
  if (!isFirebaseConfigured) return [];
  const snap = await adminDb
    .collection("events")
    .where("status", "==", "published")
    .where("visibility", "==", "public")
    .orderBy("viewCount", "desc")
    .limit(limit)
    .get();

  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as Event));
}

export async function getEventBySlug(slug: string): Promise<Event | null> {
  if (!isFirebaseConfigured) return null;
  const snap = await adminDb
    .collection("events")
    .where("slug", "==", slug)
    .limit(1)
    .get();

  if (snap.empty) return null;
  const doc = snap.docs[0];
  return { id: doc.id, ...doc.data() } as Event;
}

export async function getTicketTypesForEvent(
  eventId: string
): Promise<TicketType[]> {
  if (!isFirebaseConfigured) return [];
  const snap = await adminDb
    .collection("events")
    .doc(eventId)
    .collection("ticketTypes")
    .where("isHidden", "==", false)
    .orderBy("sortOrder", "asc")
    .get();

  return snap.docs.map((d) => ({ id: d.id, ...d.data() } as TicketType));
}

export async function searchEvents(
  query: string,
  filters: {
    category?: string;
    city?: string;
    free?: boolean;
    dateFrom?: string;
    dateTo?: string;
  } = {},
  limit = 24
): Promise<Event[]> {
  if (!isFirebaseConfigured) return [];

  let ref = adminDb
    .collection("events")
    .where("status", "==", "published")
    .where("visibility", "==", "public");

  if (filters.category) {
    ref = ref.where("category", "==", filters.category);
  }
  if (filters.city) {
    ref = ref.where("venueCity", "==", filters.city);
  }

  const snap = await ref.orderBy("startDate", "asc").limit(limit).get();

  let events = snap.docs.map((d) => ({ id: d.id, ...d.data() } as Event));

  // Client-side text filter (Firestore doesn't support full-text search)
  if (query) {
    const q = query.toLowerCase();
    events = events.filter(
      (e) =>
        e.title.toLowerCase().includes(q) ||
        e.description.toLowerCase().includes(q) ||
        e.tags.some((t) => t.toLowerCase().includes(q))
    );
  }

  return events;
}
