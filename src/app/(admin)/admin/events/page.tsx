"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, query, orderBy } from "firebase/firestore";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import { toast } from "sonner";

interface EventRow {
  id: string;
  title: string;
  organizerId: string;
  status: string;
  soldCount: number;
  totalCapacity: number;
  startDate: string;
}

export default function AdminEventsPage() {
  const [events, setEvents] = useState<EventRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, "events"), orderBy("createdAt", "desc"))
        );
        setEvents(
          snap.docs.map((d) => ({
            id: d.id,
            title: d.data().title as string,
            organizerId: d.data().organizerId as string,
            status: d.data().status as string,
            soldCount: (d.data().soldCount as number) ?? 0,
            totalCapacity: (d.data().totalCapacity as number) ?? 0,
            startDate: d.data().startDate?.toDate
              ? (d.data().startDate.toDate() as Date).toLocaleDateString("en-NG", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })
              : "",
          }))
        );
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const updateStatus = async (id: string, status: string) => {
    try {
      const res = await fetch(`/api/events/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        toast.success(`Event ${status}`);
        setEvents((prev) => prev.map((e) => (e.id === id ? { ...e, status } : e)));
      } else {
        toast.error("Action failed");
      }
    } catch {
      toast.error("Action failed");
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="p-4 max-w-5xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">All Events</h1>

      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[600px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Title</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Date</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Status</th>
                <th className="text-right px-3 py-2 font-medium text-gray-500">Sold</th>
                <th className="px-3 py-2 font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {events.map((event) => (
                <tr key={event.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-medium max-w-[200px] truncate">{event.title}</td>
                  <td className="px-3 py-2 text-gray-400 text-xs">{event.startDate}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${event.status === "published"
                          ? "bg-green-100 text-green-700"
                          : event.status === "paused"
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-gray-100 text-gray-500"
                        }`}
                    >
                      {event.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    {event.soldCount} / {event.totalCapacity}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      {event.status !== "published" && (
                        <button
                          onClick={() => void updateStatus(event.id, "published")}
                          className="text-xs px-2 py-1 bg-green-50 text-green-700 rounded"
                        >
                          Approve
                        </button>
                      )}
                      {event.status === "published" && (
                        <button
                          onClick={() => void updateStatus(event.id, "paused")}
                          className="text-xs px-2 py-1 bg-yellow-50 text-yellow-700 rounded"
                        >
                          Suspend
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
