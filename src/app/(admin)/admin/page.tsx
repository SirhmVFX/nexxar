"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/client";
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit,
  Timestamp,
} from "firebase/firestore";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import { DollarSign, Ticket, Users, Calendar } from "lucide-react";
import Link from "next/link";

interface AdminKPIs {
  gmvKobo: number;
  platformRevenueKobo: number;
  activeEvents: number;
  newUsers30d: number;
}

interface RecentOrder {
  id: string;
  attendeeEmail: string;
  totalKobo: number;
  status: string;
  createdAt: string;
}

function formatNGN(kobo: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
}

export default function AdminOverviewPage() {
  const [kpis, setKpis] = useState<AdminKPIs>({
    gmvKobo: 0,
    platformRevenueKobo: 0,
    activeEvents: 0,
    newUsers30d: 0,
  });
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const thirtyDaysAgo = Timestamp.fromDate(
          new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
        );

        // GMV from paid orders
        const ordersSnap = await getDocs(
          query(collection(db, "orders"), where("status", "==", "paid"))
        );
        let gmv = 0;
        for (const d of ordersSnap.docs) {
          gmv += (d.data().subtotalKobo as number) ?? 0;
        }

        // Platform revenue from ledger
        const feeSnap = await getDocs(
          query(collection(db, "ledger"), where("type", "==", "platform_fee"))
        );
        let platformRevenue = 0;
        for (const d of feeSnap.docs) {
          platformRevenue += Math.abs((d.data().amountKobo as number) ?? 0);
        }

        // Active events
        const eventsSnap = await getDocs(
          query(collection(db, "events"), where("status", "==", "published"))
        );

        // New users in last 30d
        const usersSnap = await getDocs(
          query(collection(db, "users"), where("createdAt", ">=", thirtyDaysAgo))
        );

        setKpis({
          gmvKobo: gmv,
          platformRevenueKobo: platformRevenue,
          activeEvents: eventsSnap.size,
          newUsers30d: usersSnap.size,
        });

        // Recent orders
        const recentSnap = await getDocs(
          query(collection(db, "orders"), orderBy("createdAt", "desc"), limit(10))
        );
        setRecentOrders(
          recentSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              attendeeEmail: (data.guestEmail as string) ?? "",
              totalKobo: (data.totalKobo as number) ?? 0,
              status: data.status as string,
              createdAt: data.createdAt?.toDate
                ? (data.createdAt.toDate() as Date).toLocaleDateString("en-NG", {
                  day: "numeric",
                  month: "short",
                })
                : "",
            };
          })
        );
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  if (loading) return <LoadingScreen />;

  return (
    <div className="p-4 max-w-4xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Admin Overview</h1>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-3">
        <KPICard icon={<DollarSign className="w-5 h-5" />} label="GMV" value={formatNGN(kpis.gmvKobo)} accent="bg-green-50" />
        <KPICard icon={<Ticket className="w-5 h-5" />} label="Platform Revenue" value={formatNGN(kpis.platformRevenueKobo)} accent="bg-blue-50" />
        <KPICard icon={<Calendar className="w-5 h-5" />} label="Active Events" value={String(kpis.activeEvents)} accent="bg-yellow-50" />
        <KPICard icon={<Users className="w-5 h-5" />} label="New Users (30d)" value={String(kpis.newUsers30d)} accent="bg-purple-50" />
      </div>

      {/* Quick links */}
      <div className="flex gap-2 flex-wrap">
        {[
          { href: "/admin/organizers", label: "Organizers" },
          { href: "/admin/events", label: "Events" },
          { href: "/admin/orders", label: "Orders" },
          { href: "/admin/settings", label: "Settings" },
        ].map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="px-4 py-2 border border-gray-200 rounded-xl text-sm font-medium hover:bg-gray-50"
          >
            {l.label}
          </Link>
        ))}
      </div>

      {/* Recent orders */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Recent Orders</h2>
        <div className="border border-gray-200 rounded-xl overflow-hidden">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Order ID</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Email</th>
                <th className="text-right px-3 py-2 font-medium text-gray-500">Amount</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Status</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {recentOrders.map((o) => (
                <tr key={o.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-mono text-xs text-gray-500">{o.id.substring(0, 8)}…</td>
                  <td className="px-3 py-2">{o.attendeeEmail}</td>
                  <td className="px-3 py-2 text-right font-semibold">{formatNGN(o.totalKobo)}</td>
                  <td className="px-3 py-2">
                    <span className={`text-xs px-2 py-0.5 rounded-full ${o.status === "paid" ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-500"}`}>
                      {o.status}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-xs text-gray-400">{o.createdAt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function KPICard({ icon, label, value, accent }: { icon: React.ReactNode; label: string; value: string; accent: string }) {
  return (
    <div className={`${accent} rounded-2xl p-4`}>
      <div className="text-gray-500 mb-2">{icon}</div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-lg font-bold mt-0.5">{value}</p>
    </div>
  );
}
