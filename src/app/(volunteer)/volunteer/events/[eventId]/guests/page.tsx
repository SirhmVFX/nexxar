"use client";

import { use, useState, useEffect, useCallback } from "react";
import { db } from "@/lib/firebase/client";
import { collection, query, where, getDocs } from "firebase/firestore";
import { Search, ArrowLeft } from "lucide-react";
import Link from "next/link";
import { Skeleton } from "@/components/ui/skeleton";

interface Guest {
  id: string;
  attendeeName: string;
  attendeeEmail: string;
  ticketTypeName: string;
  status: string;
}

export default function GuestsPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = use(params);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, "tickets"), where("eventId", "==", eventId))
        );
        setGuests(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              attendeeName: (data.attendeeName as string) ?? "",
              attendeeEmail: (data.attendeeEmail as string) ?? "",
              ticketTypeName: (data.ticketTypeName as string) ?? "",
              status: (data.status as string) ?? "valid",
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
  }, [eventId]);

  const filtered = q
    ? guests.filter(
      (g) =>
        g.attendeeName.toLowerCase().includes(q.toLowerCase()) ||
        g.attendeeEmail.toLowerCase().includes(q.toLowerCase())
    )
    : guests;

  return (
    <div className="max-w-lg mx-auto pb-24">
      {/* Header */}
      <div className="sticky top-0 bg-white dark:bg-black border-b border-border z-10 px-4 py-3">
        <div className="flex items-center gap-3 mb-3">
          <Link
            href={`/volunteer/events/${eventId}/scan`}
            className="w-9 h-9 rounded-xl border border-border flex items-center justify-center"
            aria-label="Back to scanner"
          >
            <ArrowLeft size={18} />
          </Link>
          <h1 className="text-lg font-bold">Guest List</h1>
          {!loading && (
            <span className="ml-auto text-xs text-text-secondary">
              {guests.length} guests
            </span>
          )}
        </div>
        {/* Search */}
        <div className="relative">
          <Search
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-text-secondary"
          />
          <input
            type="search"
            placeholder="Search by name or email…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full pl-9 pr-4 py-2.5 text-sm border border-border rounded-xl bg-surface outline-none focus:border-black dark:focus:border-white transition-colors"
          />
        </div>
      </div>

      {/* List */}
      <div className="px-4 pt-3 space-y-2">
        {loading ? (
          <>
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="border border-border rounded-xl p-3 flex gap-3">
                <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </>
        ) : filtered.length === 0 ? (
          <div className="text-center py-16 space-y-2">
            <p className="text-4xl">🔍</p>
            <p className="font-semibold text-sm">
              {q ? `No results for "${q}"` : "No guests yet"}
            </p>
            {q && (
              <button
                onClick={() => setQ("")}
                className="text-xs text-text-secondary underline"
              >
                Clear search
              </button>
            )}
          </div>
        ) : (
          filtered.map((guest) => (
            <div
              key={guest.id}
              className="border border-border rounded-xl p-3 flex items-center gap-3"
            >
              <div className="w-10 h-10 rounded-full bg-surface border border-border flex items-center justify-center font-bold text-sm shrink-0">
                {guest.attendeeName[0]?.toUpperCase() ?? "?"}
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-sm truncate">{guest.attendeeName}</p>
                <p className="text-xs text-text-secondary truncate">{guest.attendeeEmail}</p>
                <p className="text-xs text-text-secondary">{guest.ticketTypeName}</p>
              </div>
              <span
                className={`text-xs px-2 py-0.5 rounded-full font-medium shrink-0 ${guest.status === "valid"
                    ? "bg-green-100 text-green-700"
                    : guest.status === "used"
                      ? "bg-[#f5f5f5] text-text-secondary"
                      : "bg-red-100 text-red-600"
                  }`}
              >
                {guest.status}
              </span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
