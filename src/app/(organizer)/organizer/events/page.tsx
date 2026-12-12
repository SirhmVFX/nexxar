"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/client";
import { collection, query, where, getDocs, orderBy } from "firebase/firestore";
import { useAuth } from "@/lib/auth/useAuth";
import Link from "next/link";
import { Plus, CalendarDays, Users, TrendingUp } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

interface EventRow {
  id: string;
  title: string;
  startDate: string;
  soldCount: number;
  totalCapacity: number;
  status: string;
  coverImage?: string;
}

function EventCardSkeleton() {
  return (
    <div className="border border-border rounded-2xl p-4 flex gap-3">
      <Skeleton className="w-16 h-16 rounded-xl shrink-0" />
      <div className="flex-1 space-y-2">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <Skeleton className="h-3 w-1/3" />
      </div>
    </div>
  );
}

export default function OrganizerEventsListPage() {
  const { user, loading: authLoading } = useAuth();
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [organizerId, setOrganizerId] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;

    async function load() {
      setLoading(true);
      try {
        // Find organizer
        const orgSnap = await getDocs(
          query(collection(db, "organizers"), where("ownerUid", "==", user!.uid))
        );
        if (orgSnap.empty) {
          setLoading(false);
          return;
        }
        const orgId = orgSnap.docs[0].id;
        setOrganizerId(orgId);

        const eventsSnap = await getDocs(
          query(
            collection(db, "events"),
            where("organizerId", "==", orgId),
            orderBy("startDate", "desc")
          )
        );

        setEvents(
          eventsSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              title: data.title as string,
              startDate: data.startDate?.toDate
                ? (data.startDate.toDate() as Date).toLocaleDateString("en-NG", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
                : "",
              soldCount: (data.soldCount as number) ?? 0,
              totalCapacity: (data.totalCapacity as number) ?? 0,
              status: data.status as string,
              coverImage: data.coverImage as string | undefined,
            };
          })
        );
      } catch {
        // Firebase not available
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [user, authLoading]);

  return (
    <div className="max-w-2xl mx-auto px-4 py-6 space-y-5">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">My Events</h1>
        <Link href="/organizer/events/new">
          <Button size="sm" className="gap-1">
            <Plus size={16} />
            New
          </Button>
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <EventCardSkeleton key={i} />)}
        </div>
      ) : events.length === 0 ? (
        <div className="text-center py-16 border border-border rounded-2xl space-y-3">
          <div className="text-5xl">🗓️</div>
          <p className="font-semibold">No events yet</p>
          <p className="text-sm text-text-secondary">
            Create your first event to start selling tickets.
          </p>
          <Link href="/organizer/events/new">
            <Button className="mt-2">
              <Plus size={16} className="mr-1.5" />
              Create Event
            </Button>
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((event) => {
            const pct = event.totalCapacity
              ? Math.min(100, (event.soldCount / event.totalCapacity) * 100)
              : 0;
            return (
              <Link
                key={event.id}
                href={`/organizer/events/${event.id}`}
                className="block border border-border rounded-2xl overflow-hidden hover:border-black dark:hover:border-white transition-colors"
              >
                <div className="flex gap-3 p-4">
                  {event.coverImage ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={event.coverImage}
                      alt={event.title}
                      className="w-16 h-16 rounded-xl object-cover shrink-0"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-xl bg-surface border border-border shrink-0 flex items-center justify-center text-2xl">
                      🗓️
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-sm truncate">{event.title}</p>
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${event.status === "published"
                            ? "bg-green-100 text-green-700"
                            : event.status === "draft"
                              ? "bg-[#f5f5f5] text-text-secondary"
                              : "bg-[#f5f5f5] text-text-secondary"
                          }`}
                      >
                        {event.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 mt-1">
                      <span className="flex items-center gap-1 text-xs text-text-secondary">
                        <CalendarDays size={11} />
                        {event.startDate}
                      </span>
                      <span className="flex items-center gap-1 text-xs text-text-secondary">
                        <Users size={11} />
                        {event.soldCount}
                        {event.totalCapacity > 0 && ` / ${event.totalCapacity}`}
                      </span>
                    </div>
                    {/* Sales progress */}
                    <div className="mt-2 w-full h-1.5 bg-surface rounded-full overflow-hidden">
                      <div
                        className="h-full bg-black dark:bg-white rounded-full"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
