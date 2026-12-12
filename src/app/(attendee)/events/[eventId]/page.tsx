import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getEventBySlug, getTicketTypesForEvent } from "@/lib/db/events";
import { adminDb } from "@/lib/firebase/admin";
import { EventDetailHero } from "@/components/events/EventDetailHero";
import { EventMap } from "@/components/events/EventMap";
import { TicketSelector } from "@/components/events/TicketSelector";
import { EventActions } from "@/components/events/EventActions";
import type { TicketTypeClient } from "@/components/events/TicketSelector";
import type { Event, Organizer, TicketType } from "@/lib/db/types";
import type { Timestamp } from "firebase-admin/firestore";

function toDate(ts: Timestamp | { _seconds: number } | null | undefined): Date | null {
  if (!ts) return null;
  if (typeof (ts as Timestamp).toDate === "function") {
    return (ts as Timestamp).toDate();
  }
  return new Date((ts as { _seconds: number })._seconds * 1000);
}

function formatDateLong(ts: Timestamp | { _seconds: number } | null | undefined): string {
  const d = toDate(ts);
  if (!d) return "";
  return d.toLocaleDateString("en-NG", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

function formatTime(ts: Timestamp | { _seconds: number } | null | undefined): string {
  const d = toDate(ts);
  if (!d) return "";
  return d.toLocaleTimeString("en-NG", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ eventId: string }>;
}): Promise<Metadata> {
  const { eventId: slug } = await params;
  let event: Event | null = null;
  try {
    event = await getEventBySlug(slug);
  } catch {
    // Firebase not configured
  }

  if (!event) {
    return { title: "Event Not Found — Nexxar" };
  }

  const description = event.description.replace(/<[^>]+>/g, "").slice(0, 160);

  return {
    title: `${event.title} — Nexxar`,
    description,
    openGraph: {
      title: event.title,
      description,
      images: event.coverImage ? [{ url: event.coverImage }] : [],
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: event.title,
      description,
      images: event.coverImage ? [event.coverImage] : [],
    },
  };
}

export default async function EventDetailPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId: slug } = await params;

  let event: Event | null = null;
  let ticketTypes: TicketType[] = [];
  let organizer: Organizer | null = null;

  try {
    event = await getEventBySlug(slug);
    if (event) {
      ticketTypes = await getTicketTypesForEvent(event.id);
      const orgDoc = await adminDb
        .collection("organizers")
        .doc(event.organizerId)
        .get();
      if (orgDoc.exists) {
        organizer = { id: orgDoc.id, ...orgDoc.data() } as Organizer;
      }
      // Increment view count (fire and forget)
      adminDb
        .collection("events")
        .doc(event.id)
        .update({ viewCount: (event.viewCount ?? 0) + 1 })
        .catch(() => { });
    }
  } catch {
    // Firebase not configured
  }

  if (!event) notFound();

  const clientTicketTypes: TicketTypeClient[] = ticketTypes.map((tt) => ({
    id: tt.id,
    name: tt.name,
    description: tt.description,
    priceKobo: tt.priceKobo,
    quantity: tt.quantity,
    soldCount: tt.soldCount,
    minPerOrder: tt.minPerOrder,
    maxPerOrder: tt.maxPerOrder,
    isFree: tt.isFree,
  }));

  const startDate = formatDateLong(event.startDate);
  const startTime = formatTime(event.startDate);
  const endTime = formatTime(event.endDate);
  const isPhysical = event.venueType === "physical";

  return (
    <div className="pb-32">
      <EventDetailHero event={event} />

      <div className="max-w-2xl mx-auto px-4 py-5 space-y-6">
        {/* Title + category */}
        <div>
          <span className="text-xs bg-surface px-2.5 py-1 rounded-full font-medium">
            {event.category}
          </span>
          <h1 className="text-2xl font-bold mt-2 leading-tight">{event.title}</h1>
        </div>

        {/* Organizer */}
        {organizer && (
          <div className="flex items-center gap-3">
            {organizer.logo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={organizer.logo}
                alt={organizer.name}
                className="w-10 h-10 rounded-full object-cover border border-border"
              />
            ) : (
              <div className="w-10 h-10 rounded-full bg-surface border border-border flex items-center justify-center text-sm font-bold">
                {organizer.name[0]}
              </div>
            )}
            <div>
              <p className="text-sm font-semibold">{organizer.name}</p>
              <p className="text-xs text-text-secondary">Organizer</p>
            </div>
          </div>
        )}

        {/* Date/Time/Venue */}
        <div className="border border-border rounded-2xl divide-y divide-border bg-white dark:bg-black">
          <div className="flex items-start gap-3 p-4">
            <span className="text-xl mt-0.5">📅</span>
            <div>
              <p className="text-sm font-semibold">{startDate}</p>
              <p className="text-xs text-text-secondary">
                {startTime} — {endTime} {event.timezone}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3 p-4">
            <span className="text-xl mt-0.5">{isPhysical ? "📍" : "💻"}</span>
            <div>
              <p className="text-sm font-semibold">
                {isPhysical
                  ? event.venueName ?? "Venue TBA"
                  : "Online Event"}
              </p>
              {isPhysical && event.venueAddress && (
                <p className="text-xs text-text-secondary">
                  {event.venueAddress}
                  {event.venueCity ? `, ${event.venueCity}` : ""}
                </p>
              )}
              {!isPhysical && event.onlineLink && (
                <p className="text-xs text-text-secondary truncate max-w-xs">
                  {event.onlineLink}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Map */}
        {isPhysical && (
          <EventMap
            lat={event.venueCoords?.lat}
            lng={event.venueCoords?.lng}
            venueName={event.venueName}
            venueAddress={event.venueAddress}
          />
        )}

        {/* Description */}
        {event.description && (
          <div>
            <h2 className="text-base font-bold mb-3">About this event</h2>
            <div
              className="prose prose-sm dark:prose-invert max-w-none text-sm leading-relaxed"
              dangerouslySetInnerHTML={{ __html: event.description }}
            />
          </div>
        )}

        {/* Tags */}
        {event.tags.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {event.tags.map((tag) => (
              <span
                key={tag}
                className="text-xs border border-border rounded-full px-3 py-1 text-text-secondary"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        {/* Ticket selector */}
        <div>
          <h2 className="text-base font-bold mb-3">Tickets</h2>
          {clientTicketTypes.length === 0 ? (
            <p className="text-sm text-text-secondary">
              No tickets available yet.
            </p>
          ) : (
            <TicketSelector
              ticketTypes={clientTicketTypes}
              eventId={event.id}
            />
          )}
        </div>

        {/* Actions: share, add to calendar, save */}
        <EventActions event={event} />

        {/* Refund policy */}
        {event.refundPolicy && (
          <div className="border border-border rounded-2xl p-4 bg-white dark:bg-black">
            <h3 className="text-sm font-semibold mb-1">Refund Policy</h3>
            <p className="text-xs text-text-secondary">{event.refundPolicy}</p>
          </div>
        )}
      </div>
    </div>
  );
}
