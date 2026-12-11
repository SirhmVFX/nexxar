"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { db } from "@/lib/firebase/client";
import { collection, query, where, getDocs, orderBy } from "firebase/firestore";
import { useAuth } from "@/lib/auth/useAuth";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

interface TicketWithEvent {
  id: string;
  ticketTypeName: string;
  attendeeName: string;
  status: string;
  eventId: string;
  issuedAt: { _seconds: number } | null;
  // Enriched from event
  eventName?: string;
  eventCoverImage?: string;
  eventStartDate?: { _seconds: number } | null;
}

function TicketCardSkeleton() {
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

function TicketCard({ ticket }: { ticket: TicketWithEvent }) {
  const eventDate = ticket.eventStartDate?._seconds
    ? new Date(ticket.eventStartDate._seconds * 1000).toLocaleDateString("en-NG", {
      day: "numeric",
      month: "short",
      year: "numeric",
    })
    : "";

  const statusColor =
    ticket.status === "valid"
      ? "valid"
      : ticket.status === "used"
        ? "secondary"
        : "invalid";

  return (
    <Link href={`/tickets/${ticket.id}`}>
      <div className="border border-border rounded-2xl p-4 flex gap-3 hover:bg-surface transition-colors active:scale-[0.98]">
        {ticket.eventCoverImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={ticket.eventCoverImage}
            alt={ticket.eventName ?? "Event"}
            className="w-16 h-16 rounded-xl object-cover shrink-0"
          />
        ) : (
          <div className="w-16 h-16 rounded-xl bg-surface border border-border shrink-0 flex items-center justify-center text-2xl">
            🎫
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm truncate">{ticket.eventName ?? "Event"}</p>
          <p className="text-xs text-text-secondary mt-0.5">{ticket.ticketTypeName}</p>
          {eventDate && (
            <p className="text-xs text-text-secondary mt-0.5">📅 {eventDate}</p>
          )}
        </div>
        <div className="shrink-0">
          <Badge variant={statusColor as "valid" | "invalid" | "default" | "outline" | "secondary" | "attention"} className="text-xs capitalize">
            {ticket.status}
          </Badge>
        </div>
      </div>
    </Link>
  );
}

export default function TicketsPage() {
  const { user } = useAuth();
  const [tickets, setTickets] = useState<TicketWithEvent[]>([]);
  const [loading, setLoading] = useState(true);

  const loadTickets = useCallback(async () => {
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const q = query(
        collection(db, "tickets"),
        where("userId", "==", user.uid),
        orderBy("issuedAt", "desc")
      );
      const snap = await getDocs(q);
      const rawTickets = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as TicketWithEvent);

      // Enrich with event data
      const eventIds = [...new Set(rawTickets.map((t) => t.eventId))];
      const eventDataMap = new Map<string, { title: string; coverImage: string; startDate: { _seconds: number } | null }>();

      await Promise.all(
        eventIds.map(async (eventId) => {
          try {
            const { getDoc, doc } = await import("firebase/firestore");
            const eSnap = await getDoc(doc(db, "events", eventId));
            if (eSnap.exists()) {
              const d = eSnap.data();
              eventDataMap.set(eventId, {
                title: (d.title as string) ?? "",
                coverImage: (d.coverImage as string) ?? "",
                startDate: (d.startDate as { _seconds: number } | null) ?? null,
              });
            }
          } catch {
            // non-critical
          }
        })
      );

      const enriched = rawTickets.map((t) => {
        const ed = eventDataMap.get(t.eventId);
        return {
          ...t,
          eventName: ed?.title,
          eventCoverImage: ed?.coverImage,
          eventStartDate: ed?.startDate ?? null,
        };
      });

      setTickets(enriched);
    } catch (err) {
      console.error("Failed to load tickets:", err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadTickets();
  }, [loadTickets]);

  const now = Date.now() / 1000;
  const upcoming = tickets.filter(
    (t) => !t.eventStartDate || (t.eventStartDate._seconds ?? 0) >= now
  );
  const past = tickets.filter(
    (t) => t.eventStartDate && (t.eventStartDate._seconds ?? 0) < now
  );

  return (
    <div className="max-w-lg mx-auto px-4 py-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">My Tickets</h1>
        <button
          onClick={loadTickets}
          disabled={loading}
          className="text-sm text-text-secondary hover:text-foreground transition-colors"
          aria-label="Refresh tickets"
        >
          ↻ Refresh
        </button>
      </div>

      <Tabs defaultValue="upcoming">
        <TabsList className="w-full mb-4">
          <TabsTrigger value="upcoming" className="flex-1">
            Upcoming
          </TabsTrigger>
          <TabsTrigger value="past" className="flex-1">
            Past
          </TabsTrigger>
        </TabsList>

        <TabsContent value="upcoming">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => <TicketCardSkeleton key={i} />)}
            </div>
          ) : upcoming.length === 0 ? (
            <div className="text-center py-16 space-y-2">
              <p className="text-4xl">🎫</p>
              <p className="font-semibold">No upcoming tickets</p>
              <p className="text-sm text-text-secondary">
                Find an event and grab your tickets.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {upcoming.map((t) => <TicketCard key={t.id} ticket={t} />)}
            </div>
          )}
        </TabsContent>

        <TabsContent value="past">
          {loading ? (
            <div className="space-y-3">
              {[1, 2].map((i) => <TicketCardSkeleton key={i} />)}
            </div>
          ) : past.length === 0 ? (
            <div className="text-center py-16 space-y-2">
              <p className="text-4xl">📋</p>
              <p className="font-semibold">No past tickets</p>
            </div>
          ) : (
            <div className="space-y-3">
              {past.map((t) => <TicketCard key={t.id} ticket={t} />)}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
