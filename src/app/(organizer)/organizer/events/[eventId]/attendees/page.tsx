"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { db } from "@/lib/firebase/client";
import { collection, query, where, getDocs } from "firebase/firestore";
import { Download, Search } from "lucide-react";
import { LoadingScreen } from "@/components/common/LoadingScreen";

interface AttendeeRow {
  id: string;
  attendeeName: string;
  attendeeEmail: string;
  ticketTypeName: string;
  status: string;
  checkInTime?: string;
}

export default function AttendeesPage() {
  const params = useParams();
  const eventId = params.eventId as string;

  const [attendees, setAttendees] = useState<AttendeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, "tickets"), where("eventId", "==", eventId))
        );
        setAttendees(
          snap.docs.map((d) => {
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
          })
        );
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [eventId]);

  const handleExport = () => {
    window.open(`/api/events/${eventId}/export/attendees`, "_blank");
  };

  const filtered = attendees.filter((a) => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      a.attendeeName.toLowerCase().includes(q) ||
      a.attendeeEmail.toLowerCase().includes(q) ||
      a.ticketTypeName.toLowerCase().includes(q)
    );
  });

  if (loading) return <LoadingScreen />;

  return (
    <div className="p-4 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-bold">Attendees</h1>
        <button
          onClick={handleExport}
          className="flex items-center gap-1.5 bg-black text-white px-3 py-2 rounded-xl text-sm font-semibold"
        >
          <Download className="w-4 h-4" />
          Export CSV
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, ticket type…"
          className="w-full border border-gray-200 rounded-xl pl-9 pr-4 py-2.5 text-sm outline-none focus:border-black"
        />
      </div>

      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="text-left px-3 py-2 font-medium text-gray-500">Name</th>
              <th className="text-left px-3 py-2 font-medium text-gray-500 hidden sm:table-cell">Email</th>
              <th className="text-left px-3 py-2 font-medium text-gray-500">Ticket</th>
              <th className="text-left px-3 py-2 font-medium text-gray-500">Status</th>
              <th className="text-left px-3 py-2 font-medium text-gray-500 hidden sm:table-cell">Check-in</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {filtered.map((a) => (
              <tr key={a.id} className="hover:bg-gray-50">
                <td className="px-3 py-2 font-medium">{a.attendeeName}</td>
                <td className="px-3 py-2 text-gray-500 hidden sm:table-cell">{a.attendeeEmail}</td>
                <td className="px-3 py-2 text-gray-500 text-xs">{a.ticketTypeName}</td>
                <td className="px-3 py-2">
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full ${a.status === "valid"
                        ? "bg-green-100 text-green-700"
                        : a.status === "used"
                          ? "bg-gray-100 text-gray-500"
                          : "bg-red-100 text-red-600"
                      }`}
                  >
                    {a.status === "valid" ? "Valid" : a.status === "used" ? "Used" : a.status}
                  </span>
                </td>
                <td className="px-3 py-2 text-xs text-gray-400 hidden sm:table-cell">
                  {a.checkInTime ?? "—"}
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={5} className="text-center py-10 text-gray-400">
                  No attendees found
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="text-xs text-gray-400 mt-2 text-right">{attendees.length} total</p>
    </div>
  );
}
