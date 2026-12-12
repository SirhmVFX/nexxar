"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/client";
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
} from "firebase/firestore";
import { useAuth } from "@/lib/auth/useAuth";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";
import { CalendarDays, MapPin, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";

interface AssignedEvent {
  id: string;
  title: string;
  startDate: string;
  venue: string;
  status: string;
}

function EventSkeleton() {
  return (
    <div className="border border-border rounded-2xl p-4 space-y-2">
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-1/2" />
      <Skeleton className="h-3 w-1/3" />
    </div>
  );
}

export default function VolunteerEventsPage() {
  const { user, loading: authLoading } = useAuth();
  const [events, setEvents] = useState<AssignedEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading || !user) return;

    async function load() {
      setLoading(true);
      try {
        // Find volunteer assignments
        const assignmentsSnap = await getDocs(
          query(
            collection(db, "volunteerAssignments"),
            where("volunteerId", "==", user!.uid)
          )
        );

        const eventIds = assignmentsSnap.docs.map(
          (d) => d.data().eventId as string
        );

        if (eventIds.length === 0) {
          setEvents([]);
          setLoading(false);
          return;
        }

        // Load events (batch, max 10 per in() query)
        const batch = eventIds.slice(0, 10);
        const eventsSnap = await getDocs(
          query(
            collection(db, "events"),
            where("__name__", "in", batch),
            orderBy("startDate", "asc")
          )
        );

        setEvents(
          eventsSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              title: data.title as string,
              startDate: data.startDate?.toDate
                ? (data.startDate.toDate() as Date).toLocaleDateString(
                  "en-NG",
                  { weekday: "short", day: "numeric", month: "short" }
                )
                : "",
              venue:
                data.venueType === "physical"
                  ? (data.venueName as string) ??
                  (data.venueCity as string) ??
                  "Venue TBA"
                  : "Online",
              status: data.status as string,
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
    <div className="max-w-lg mx-auto px-4 py-6 space-y-6">
      <div>
        <h1 className="text-2xl font-bold">My Events</h1>
        <p className="text-sm text-text-secondary mt-0.5">
          Events you&apos;re assigned to volunteer at
        </p>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => <EventSkeleton key={i} />)}
        </div>
      ) : events.length === 0 ? (
        <div className="text-center py-16 border border-border rounded-2xl space-y-3">
          <div className="text-5xl">🙋</div>
          <p className="font-semibold text-sm">No events assigned</p>
          <p className="text-xs text-text-secondary">
            An organizer will assign you to events. Check back soon.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((event) => (
            <div
              key={event.id}
              className="border border-border rounded-2xl p-4 space-y-3"
            >
              <div>
                <p className="font-semibold text-sm">{event.title}</p>
                <div className="flex items-center gap-4 mt-1.5">
                  <span className="flex items-center gap-1 text-xs text-text-secondary">
                    <CalendarDays size={12} />
                    {event.startDate}
                  </span>
                  <span className="flex items-center gap-1 text-xs text-text-secondary">
                    <MapPin size={12} />
                    {event.venue}
                  </span>
                </div>
              </div>
              <div className="flex gap-2">
                <Link
                  href={`/volunteer/events/${event.id}/scan`}
                  className="flex-1"
                >
                  <Button className="w-full gap-2" size="sm">
                    <ScanLine size={15} />
                    Scan QR
                  </Button>
                </Link>
                <Link
                  href={`/volunteer/events/${event.id}/guests`}
                  className="flex-1"
                >
                  <Button variant="outline" className="w-full" size="sm">
                    Guest List
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
