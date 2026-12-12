"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/client";
import {
  collection,
  collectionGroup,
  query,
  where,
  getDocs,
  doc,
  getDoc,
} from "firebase/firestore";
import { useAuth } from "@/lib/auth/useAuth";
import { useRouter } from "next/navigation";
import { Calendar, MapPin, Clock, ChevronRight } from "lucide-react";
import { LoadingScreen } from "@/components/common/LoadingScreen";

interface VolunteerEvent {
  eventId: string;
  title: string;
  startDate: string;
  venueName: string;
  gate: string | null;
  shiftStart: string | null;
  shiftEnd: string | null;
  role: string;
}

export default function VolunteerEventsPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [events, setEvents] = useState<VolunteerEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.push("/sign-in");
      return;
    }

    async function load() {
      setLoading(true);
      try {
        // Query all volunteer subcollections for this user
        const volunteerQuery = query(
          collectionGroup(db, "volunteers"),
          where("userId", "==", user!.uid)
        );
        const snap = await getDocs(volunteerQuery);

        const results: VolunteerEvent[] = [];
        for (const volunteerDoc of snap.docs) {
          const eventId = volunteerDoc.ref.parent.parent?.id;
          if (!eventId) continue;

          const volunteerData = volunteerDoc.data();
          const eventRef = doc(collection(db, "events"), eventId);
          const eventSnap = await getDoc(eventRef);
          if (!eventSnap.exists()) continue;

          const eventData = eventSnap.data();
          results.push({
            eventId,
            title: eventData.title as string,
            startDate: eventData.startDate?.toDate
              ? (eventData.startDate.toDate() as Date).toLocaleDateString("en-NG", {
                  weekday: "short",
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "",
            venueName: (eventData.venueName as string) ?? "",
            gate: (volunteerData.gate as string) ?? null,
            shiftStart: (volunteerData.shiftStart as string) ?? null,
            shiftEnd: (volunteerData.shiftEnd as string) ?? null,
            role: (volunteerData.role as string) ?? "scanner",
          });
        }

        setEvents(results);
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [user, authLoading, router]);

  if (loading || authLoading) return <LoadingScreen />;

  return (
    <div className="min-h-dvh bg-black text-white pb-safe">
      <header className="sticky top-0 bg-black/90 backdrop-blur-sm border-b border-white/10 px-4 py-4 z-10">
        <h1 className="text-xl font-bold">My Events</h1>
        <p className="text-xs text-gray-400 mt-0.5">Events you&apos;re assigned to</p>
      </header>

      <div className="p-4 space-y-3">
        {events.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <p>No events assigned yet.</p>
          </div>
        ) : (
          events.map((event) => (
            <button
              key={event.eventId}
              onClick={() => router.push(`/events/${event.eventId}/scan`)}
              className="w-full bg-white/5 border border-white/10 rounded-2xl p-4 text-left flex items-center gap-3 active:scale-95 transition-transform"
            >
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{event.title}</p>
                <div className="flex items-center gap-1 mt-1 text-xs text-gray-400">
                  <Calendar className="w-3 h-3 flex-shrink-0" />
                  <span>{event.startDate}</span>
                </div>
                {event.venueName && (
                  <div className="flex items-center gap-1 mt-0.5 text-xs text-gray-400">
                    <MapPin className="w-3 h-3 flex-shrink-0" />
                    <span className="truncate">{event.venueName}</span>
                  </div>
                )}
                {(event.gate ?? event.shiftStart) && (
                  <div className="flex items-center gap-1 mt-0.5 text-xs text-gray-400">
                    <Clock className="w-3 h-3 flex-shrink-0" />
                    <span>
                      {event.gate ? `Gate ${event.gate}` : ""}
                      {event.gate && event.shiftStart ? " · " : ""}
                      {event.shiftStart ? `${event.shiftStart}–${event.shiftEnd ?? ""}` : ""}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs bg-white/10 px-2 py-0.5 rounded-full capitalize">
                  {event.role}
                </span>
                <ChevronRight className="w-4 h-4 text-gray-500" />
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
}
