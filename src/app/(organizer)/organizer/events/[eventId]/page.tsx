"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { db } from "@/lib/firebase/client";
import {
  collection,
  query,
  where,
  getDocs,
  doc,
  onSnapshot,
} from "firebase/firestore";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
} from "recharts";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import Link from "next/link";

interface TicketTypeStat {
  name: string;
  sold: number;
  capacity: number;
}

interface DaySale {
  date: string;
  count: number;
}

interface PromoUsage {
  code: string;
  usedCount: number;
  usageLimit: number;
}

interface EventSummary {
  title: string;
  checkedInCount: number;
  soldCount: number;
  totalCapacity: number;
  status: string;
}

export default function EventManagePage() {
  const params = useParams();
  const eventId = params.eventId as string;

  const [event, setEvent] = useState<EventSummary | null>(null);
  const [ticketStats, setTicketStats] = useState<TicketTypeStat[]>([]);
  const [salesOverTime, setSalesOverTime] = useState<DaySale[]>([]);
  const [promoUsage, setPromoUsage] = useState<PromoUsage[]>([]);
  const [loading, setLoading] = useState(true);

  // Real-time event listener
  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, "events", eventId), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      setEvent({
        title: d.title as string,
        checkedInCount: (d.checkedInCount as number) ?? 0,
        soldCount: (d.soldCount as number) ?? 0,
        totalCapacity: (d.totalCapacity as number) ?? 0,
        status: d.status as string,
      });
    });
    return () => unsubscribe();
  }, [eventId]);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        // Ticket type sales
        const ttSnap = await getDocs(
          collection(db, "events", eventId, "ticketTypes")
        );
        setTicketStats(
          ttSnap.docs.map((d) => ({
            name: d.data().name as string,
            sold: (d.data().soldCount as number) ?? 0,
            capacity: (d.data().quantity as number) ?? 0,
          }))
        );

        // Orders for sales over time
        const ordersSnap = await getDocs(
          query(
            collection(db, "orders"),
            where("eventId", "==", eventId),
            where("status", "==", "paid")
          )
        );

        const countByDay = new Map<string, number>();
        for (const orderDoc of ordersSnap.docs) {
          const data = orderDoc.data();
          const date = data.createdAt?.toDate
            ? (data.createdAt.toDate() as Date).toLocaleDateString("en-NG", {
              day: "numeric",
              month: "short",
            })
            : "";
          if (!date) continue;
          const qty = (data.items as Array<{ quantity: number }>).reduce(
            (s, i) => s + i.quantity,
            0
          );
          countByDay.set(date, (countByDay.get(date) ?? 0) + qty);
        }

        setSalesOverTime(
          Array.from(countByDay.entries()).map(([date, count]) => ({ date, count }))
        );

        // Promo codes
        const promoSnap = await getDocs(
          query(collection(db, "promoCodes"), where("eventId", "==", eventId))
        );
        setPromoUsage(
          promoSnap.docs.map((d) => ({
            code: d.data().code as string,
            usedCount: (d.data().usedCount as number) ?? 0,
            usageLimit: (d.data().usageLimit as number) ?? 0,
          }))
        );
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [eventId]);

  if (loading) return <LoadingScreen />;

  const checkInPct = event?.soldCount
    ? Math.min(100, ((event.checkedInCount ?? 0) / event.soldCount) * 100)
    : 0;

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{event?.title ?? "Event"}</h1>
        <span
          className={`text-xs px-2 py-0.5 rounded-full font-medium ${event?.status === "published"
              ? "bg-green-100 text-green-700"
              : "bg-gray-100 text-gray-600"
            }`}
        >
          {event?.status}
        </span>
      </div>

      {/* Quick links */}
      <div className="flex gap-2 overflow-x-auto text-sm">
        {[
          { label: "Orders", href: `/organizer/events/${eventId}/orders` },
          { label: "Attendees", href: `/organizer/events/${eventId}/attendees` },
          { label: "Check-in", href: `/organizer/events/${eventId}/checkin` },
          { label: "Promo Codes", href: `/organizer/events/${eventId}/promo-codes` },
        ].map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="flex-shrink-0 px-3 py-1.5 bg-gray-100 rounded-lg hover:bg-gray-200 font-medium"
          >
            {l.label}
          </Link>
        ))}
      </div>

      {/* Check-in progress */}
      <div className="bg-gray-50 rounded-2xl p-4">
        <div className="flex justify-between text-sm mb-2">
          <span className="font-medium">Check-in Progress</span>
          <span className="text-gray-500">
            {event?.checkedInCount ?? 0} / {event?.soldCount ?? 0}
          </span>
        </div>
        <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-black rounded-full transition-all"
            style={{ width: `${checkInPct}%` }}
          />
        </div>
        <p className="text-xs text-gray-400 mt-1">{checkInPct.toFixed(1)}% checked in</p>
      </div>

      {/* Sales by ticket type */}
      {ticketStats.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-3">Sales by Ticket Type</h2>
          <ResponsiveContainer width="100%" height={200}>
            <BarChart data={ticketStats} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <XAxis dataKey="name" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Bar dataKey="sold" fill="#000" radius={[4, 4, 0, 0]} name="Sold" />
              <Bar dataKey="capacity" fill="#e5e7eb" radius={[4, 4, 0, 0]} name="Capacity" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Sales over time */}
      {salesOverTime.length > 1 && (
        <div>
          <h2 className="text-lg font-semibold mb-3">Sales Over Time</h2>
          <ResponsiveContainer width="100%" height={180}>
            <LineChart data={salesOverTime} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 11 }} />
              <Tooltip />
              <Line type="monotone" dataKey="count" stroke="#000" strokeWidth={2} dot={false} name="Tickets" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Promo code usage */}
      {promoUsage.length > 0 && (
        <div>
          <h2 className="text-lg font-semibold mb-3">Promo Code Usage</h2>
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50">
                <tr>
                  <th className="text-left px-3 py-2 font-medium text-gray-500">Code</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-500">Used</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-500">Limit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {promoUsage.map((p) => (
                  <tr key={p.code}>
                    <td className="px-3 py-2 font-mono">{p.code}</td>
                    <td className="px-3 py-2 text-right">{p.usedCount}</td>
                    <td className="px-3 py-2 text-right text-gray-400">
                      {p.usageLimit === 0 ? "∞" : p.usageLimit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
