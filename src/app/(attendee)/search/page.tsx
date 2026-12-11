import { Suspense } from "react";
import { searchEvents } from "@/lib/db/events";
import { EventCard } from "@/components/events/EventCard";
import { EventCardSkeleton } from "@/components/events/EventCardSkeleton";
import { SearchFilters } from "@/components/search/SearchFilters";
import type { Event } from "@/lib/db/types";

const CATEGORIES = [
  "Music",
  "Arts & Culture",
  "Food & Drink",
  "Sports",
  "Tech",
  "Business",
  "Education",
  "Health & Wellness",
  "Fashion",
  "Comedy",
  "Film",
  "Religion",
  "Networking",
  "Other",
];

async function SearchResults({
  q,
  category,
  city,
  free,
}: {
  q: string;
  category?: string;
  city?: string;
  free?: boolean;
}) {
  let events: Event[] = [];
  try {
    events = await searchEvents(q, { category, city, free });
  } catch {
    // Firebase not configured during build
  }

  if (events.length === 0) {
    return (
      <div className="text-center py-16 text-text-secondary">
        <div className="text-5xl mb-4">🔍</div>
        <p className="font-medium text-sm">No events found</p>
        <p className="text-xs mt-1">
          {q ? `No results for "${q}"` : "Try a different search or filter"}
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {events.map((event) => (
        <EventCard key={event.id} event={event} />
      ))}
    </div>
  );
}

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; city?: string; free?: string }>;
}) {
  const params = await searchParams;
  const q = params.q ?? "";
  const category = params.category;
  const city = params.city;
  const free = params.free === "1";

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 pb-24">
      <h1 className="text-xl font-bold mb-4">
        {q ? `Results for "${q}"` : "Browse Events"}
      </h1>

      {/* Filters */}
      <SearchFilters
        categories={CATEGORIES}
        currentCategory={category}
        currentCity={city}
        currentFree={free}
        currentQ={q}
      />

      <div className="mt-6">
        <Suspense
          fallback={
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[...Array(4)].map((_, i) => (
                <EventCardSkeleton key={i} />
              ))}
            </div>
          }
        >
          <SearchResults q={q} category={category} city={city} free={free} />
        </Suspense>
      </div>
    </div>
  );
}
