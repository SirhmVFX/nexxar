import Image from "next/image";
import Link from "next/link";
import type { Event } from "@/lib/db/types";
import { Timestamp } from "firebase-admin/firestore";

interface EventCardProps {
  event: Event;
}

function formatDate(ts: Timestamp | { _seconds: number } | null | undefined): string {
  if (!ts) return "";
  const date =
    typeof (ts as Timestamp).toDate === "function"
      ? (ts as Timestamp).toDate()
      : new Date((ts as { _seconds: number })._seconds * 1000);
  return date.toLocaleDateString("en-NG", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatPrice(priceKobo: number | undefined): string {
  if (!priceKobo || priceKobo === 0) return "Free";
  return `₦${(priceKobo / 100).toLocaleString("en-NG")}`;
}

export function EventCard({ event }: EventCardProps) {
  return (
    <Link
      href={`/events/${event.slug}`}
      className="group block rounded-2xl overflow-hidden border border-border bg-white dark:bg-black hover:shadow-lg transition-shadow"
    >
      <div className="relative aspect-[16/9] bg-surface overflow-hidden">
        {event.coverImage ? (
          <Image
            src={event.coverImage}
            alt={event.title}
            fill
            className="object-cover group-hover:scale-105 transition-transform duration-300"
            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          />
        ) : (
          <div className="w-full h-full bg-surface flex items-center justify-center">
            <span className="text-4xl">🎟️</span>
          </div>
        )}
        <div className="absolute top-2 left-2">
          <span className="bg-black/80 text-white text-xs font-medium px-2 py-1 rounded-full">
            {event.category}
          </span>
        </div>
      </div>
      <div className="p-3">
        <p className="text-xs text-text-secondary mb-1">
          {formatDate(event.startDate)}
        </p>
        <h3 className="font-semibold text-sm leading-snug line-clamp-2 mb-2">
          {event.title}
        </h3>
        <div className="flex items-center justify-between">
          <span className="text-xs text-text-secondary truncate">
            {event.venueCity ?? event.venueName ?? "Online"}
          </span>
          <span className="text-xs font-semibold shrink-0 ml-2">
            {formatPrice(undefined)}
          </span>
        </div>
      </div>
    </Link>
  );
}
