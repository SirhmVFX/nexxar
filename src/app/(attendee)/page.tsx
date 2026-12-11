import Link from "next/link";
import { Suspense } from "react";
import { getPublishedEvents, getFeaturedEvents } from "@/lib/db/events";
import { EventCard } from "@/components/events/EventCard";
import { EventCardSkeleton } from "@/components/events/EventCardSkeleton";
import { SearchBar } from "@/components/common/SearchBar";
import type { Event } from "@/lib/db/types";

async function FeaturedEvents() {
  let events: Event[] = [];
  try {
    events = await getFeaturedEvents(8);
  } catch {
    // During build without Firebase configured, show empty state
  }

  if (events.length === 0) return null;

  return (
    <section>
      <div className="flex items-center justify-between mb-3 px-4">
        <h2 className="text-base font-bold">Featured</h2>
        <Link
          href="/search?sort=popular"
          className="text-xs text-text-secondary hover:underline"
        >
          See all
        </Link>
      </div>
      <div className="flex gap-3 overflow-x-auto px-4 pb-2 snap-x snap-mandatory scrollbar-none">
        {events.map((event) => (
          <div
            key={event.id}
            className="shrink-0 w-[280px] snap-start"
          >
            <EventCard event={event} />
          </div>
        ))}
      </div>
    </section>
  );
}

async function UpcomingEvents() {
  let events: Event[] = [];
  try {
    events = await getPublishedEvents(20);
  } catch {
    // During build without Firebase configured, show empty state
  }

  if (events.length === 0) {
    return (
      <section className="px-4">
        <h2 className="text-base font-bold mb-3">Upcoming Events</h2>
        <div className="text-center py-16 text-text-secondary">
          <p className="text-4xl mb-3">🎟️</p>
          <p className="text-sm font-medium">No events yet</p>
          <p className="text-xs mt-1">Check back soon for new events</p>
        </div>
      </section>
    );
  }

  return (
    <section className="px-4">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-base font-bold">Upcoming Events</h2>
        <Link
          href="/search"
          className="text-xs text-text-secondary hover:underline"
        >
          See all
        </Link>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {events.map((event) => (
          <EventCard key={event.id} event={event} />
        ))}
      </div>
    </section>
  );
}

function EventSkeletons() {
  return (
    <div className="px-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
      {[...Array(4)].map((_, i) => (
        <EventCardSkeleton key={i} />
      ))}
    </div>
  );
}

export default function HomePage() {
  return (
    <div className="pb-24">
      {/* Hero */}
      <div className="bg-black text-white px-4 pt-safe-area-pt pb-8">
        <div className="max-w-2xl mx-auto pt-6">
          <h1 className="text-2xl font-bold mb-1">Discover Events</h1>
          <p className="text-sm text-white/70 mb-5">
            Find amazing events near you
          </p>
          <SearchBar />
        </div>
      </div>

      <div className="max-w-2xl mx-auto space-y-8 mt-6">
        <Suspense
          fallback={
            <div className="flex gap-3 overflow-x-auto px-4 pb-2">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="shrink-0 w-[280px]">
                  <EventCardSkeleton />
                </div>
              ))}
            </div>
          }
        >
          <FeaturedEvents />
        </Suspense>

        <Suspense fallback={<EventSkeletons />}>
          <UpcomingEvents />
        </Suspense>
      </div>
    </div>
  );
}
