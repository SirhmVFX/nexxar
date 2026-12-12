"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { db } from "@/lib/firebase/client";
import { collection, query, where, getDocs } from "firebase/firestore";
import { ArrowLeft, Search } from "lucide-react";
import { LoadingScreen } from "@/components/common/LoadingScreen";

interface TicketRow {
  id: string;
  attendeeName: string;
  attendeeEmail: string;
  ticketTypeName: string;
  status: string;
  checkInTime?: string;
}

export default function GuestListPage() {
  const params = useParams();
  const eventId = params.eventId as string;
  const router = useRouter();

  const [tickets, setTickets] = useState<TicketRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [checkinTarget, setCheckinTarget] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, "tickets"), where("eventId", "==", eventId))
        );
        const rows: TicketRow[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            attendeeName: data.attendeeName as string,
            attendeeEmail: data.attendeeEmail as string,
            ticketTypeName: data.ticketTypeName as string,
            status: data.status as string,
            checkInTime: data.checkInTime
              ? (data.checkInTime as { toDate: () => Date }).toDate().toLocaleTimeString()
              : undefined,
          };
        });
        // Sort: valid first, then used, then others
        rows.sort((a, b) => {
          const order: Record<string, number> = { valid: 0, used: 1 };
          return (order[a.status] ?? 2) - (order[b.status] ?? 2);
        });
        setTickets(rows);
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [eventId]);

  const filtered = tickets.filter((t) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      t.attendeeName.toLowerCase().includes(q) ||
      t.attendeeEmail.toLowerCase().includes(q) ||
      t.ticketTypeName.toLowerCase().includes(q)
    );
  });

  const handleCheckin = useCallback(
    async (ticketId: string) => {
      setCheckinTarget(ticketId);
      try {
        const ticket = tickets.find((t) => t.id === ticketId);
        if (!ticket) return;

        // Build qrToken: we need the token from the ticket document
        // For manual checkin, we POST with just ticketId as qrToken and scanMethod=manual
        await fetch("/api/checkin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            qrToken: ticketId,
            eventId,
            scanMethod: "manual",
          }),
        });

        // Refresh the row
        setTickets((prev) =>
          prev.map((t) =>
            t.id === ticketId
              ? { ...t, status: "used", checkInTime: new Date().toLocaleTimeString() }
              : t
          )
        );
      } finally {
        setCheckinTarget(null);
      }
    },
    [eventId, tickets]
  );

  if (loading) return <LoadingScreen />;

  return (
    <div className="min-h-dvh bg-black text-white pb-safe">
      {/* Header */}
      <div className="sticky top-0 bg-black/90 backdrop-blur-sm z-10 px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-3 mb-3">
          <button onClick={() => router.back()}>
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-lg font-bold">Guest List</h1>
          <span className="ml-auto text-xs text-gray-400">{tickets.length} total</span>
        </div>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, email, ticket type…"
            className="w-full bg-white/10 border border-white/20 rounded-xl pl-9 pr-4 py-2.5 text-sm text-white placeholder-gray-500 outline-none focus:border-white/40"
          />
        </div>
      </div>

      {/* Table header */}
      <div className="px-4 py-2 grid grid-cols-12 gap-2 text-xs text-gray-500 uppercase tracking-wide border-b border-white/5">
        <span className="col-span-5">Name</span>
        <span className="col-span-3">Type</span>
        <span className="col-span-2">Status</span>
        <span className="col-span-2 text-right">Time</span>
      </div>

      {/* Rows */}
      <div className="divide-y divide-white/5">
        {filtered.map((ticket) => (
          <div
            key={ticket.id}
            className="px-4 py-3 grid grid-cols-12 gap-2 items-center cursor-pointer hover:bg-white/5 active:bg-white/10"
            onClick={() => {
              if (ticket.status === "valid") void handleCheckin(ticket.id);
            }}
          >
            <div className="col-span-5 min-w-0">
              <p className="text-sm font-medium truncate">{ticket.attendeeName}</p>
              <p className="text-xs text-gray-500 truncate">{ticket.attendeeEmail}</p>
            </div>
            <div className="col-span-3 min-w-0">
              <p className="text-xs text-gray-300 truncate">{ticket.ticketTypeName}</p>
            </div>
            <div className="col-span-2">
              <span
                className={`text-xs px-1.5 py-0.5 rounded ${
                  ticket.status === "valid"
                    ? "bg-green-500/20 text-green-400"
                    : ticket.status === "used"
                    ? "bg-gray-500/20 text-gray-400"
                    : "bg-red-500/20 text-red-400"
                }`}
              >
                {ticket.status === "valid" ? "Valid" : ticket.status === "used" ? "Used" : ticket.status}
              </span>
            </div>
            <div className="col-span-2 text-right">
              {checkinTarget === ticket.id ? (
                <span className="text-xs text-gray-500">…</span>
              ) : (
                <span className="text-xs text-gray-500">{ticket.checkInTime ?? "—"}</span>
              )}
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="text-center py-16 text-gray-500 text-sm">
            No guests found
          </div>
        )}
      </div>
    </div>
  );
}
