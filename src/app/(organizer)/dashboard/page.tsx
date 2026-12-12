"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { db } from "@/lib/firebase/client";
import {
  collection,
  query,
  where,
  getDocs,
  orderBy,
  limit,
} from "firebase/firestore";
import { useAuth } from "@/lib/auth/useAuth";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import {
  TrendingUp,
  Ticket,
  DollarSign,
  PlusCircle,
  List,
  BarChart2,
} from "lucide-react";
import Link from "next/link";

type DateFilter = "today" | "7d" | "30d" | "all";

interface KPIs {
  grossSalesKobo: number;
  ticketsSold: number;
  platformFeeKobo: number;
  netEarningsKobo: number;
  totalCapacity: number;
}

interface RecentEvent {
  id: string;
  title: string;
  startDate: string;
  soldCount: number;
  totalCapacity: number;
  status: string;
}

function formatNGN(kobo: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
}

export default function OrganizerDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [dateFilter, setDateFilter] = useState<DateFilter>("all");
  const [kpis, setKpis] = useState<KPIs>({
    grossSalesKobo: 0,
    ticketsSold: 0,
    platformFeeKobo: 0,
    netEarningsKobo: 0,
    totalCapacity: 0,
  });
  const [recentEvents, setRecentEvents] = useState<RecentEvent[]>([]);
  const [organizerId, setOrganizerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/sign-in"); return; }

    async function load() {
      setLoading(true);
      try {
        // Get organizer ID for current user
        const orgSnap = await getDocs(
          query(collection(db, "organizers"), where("ownerUid", "==", user!.uid), limit(1))
        );
        if (orgSnap.empty) { router.push("/onboarding"); return; }

        const orgId = orgSnap.docs[0].id;
        setOrganizerId(orgId);

        // Date boundary
        const now = new Date();
        let since: Date | null = null;
        if (dateFilter === "today") {
          since = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        } else if (dateFilter === "7d") {
          since = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        } else if (dateFilter === "30d") {
          since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        }

        // Fetch paid orders
        let ordersQuery = query(
          collection(db, "orders"),
          where("organizerId", "==", orgId),
          where("status", "==", "paid")
        );

        const ordersSnap = await getDocs(ordersQuery);
        let gross = 0;
        let sold = 0;
        let fee = 0;

        for (const orderDoc of ordersSnap.docs) {
          const data = orderDoc.data();
          const createdAt = data.createdAt?.toDate?.() as Date | undefined;
          if (since && createdAt && createdAt < since) continue;

          gross += (data.subtotalKobo as number) ?? 0;
          sold += (data.items as Array<{ quantity: number }>).reduce(
            (sum, item) => sum + item.quantity,
            0
          );
          fee += (data.platformFeeKobo as number) ?? 0;
        }

        setKpis({
          grossSalesKobo: gross,
          ticketsSold: sold,
          platformFeeKobo: fee,
          netEarningsKobo: gross - fee,
          totalCapacity: 0,
        });

        // Recent events
        const eventsSnap = await getDocs(
          query(
            collection(db, "events"),
            where("organizerId", "==", orgId),
            orderBy("createdAt", "desc"),
            limit(5)
          )
        );

        setRecentEvents(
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
            };
          })
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [user, authLoading, router, dateFilter]);

  if (authLoading || loading) return <LoadingScreen />;

  const filters: { label: string; value: DateFilter }[] = [
    { label: "Today", value: "today" },
    { label: "7 days", value: "7d" },
    { label: "30 days", value: "30d" },
    { label: "All time", value: "all" },
  ];

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <Link
          href="/organizer/events/new"
          className="flex items-center gap-1 bg-black text-white px-3 py-2 rounded-xl text-sm font-semibold"
        >
          <PlusCircle className="w-4 h-4" />
          New Event
        </Link>
      </div>

      {/* Date filter */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {filters.map((f) => (
          <button
            key={f.value}
            onClick={() => setDateFilter(f.value)}
            className={`flex-shrink-0 px-4 py-1.5 rounded-full text-sm font-medium transition-colors ${
              dateFilter === f.value
                ? "bg-black text-white"
                : "bg-gray-100 text-gray-600"
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* KPI cards */}
      <div className="grid grid-cols-2 gap-3">
        <KPICard
          icon={<DollarSign className="w-5 h-5" />}
          label="Gross Sales"
          value={formatNGN(kpis.grossSalesKobo)}
          accent="bg-green-50"
        />
        <KPICard
          icon={<Ticket className="w-5 h-5" />}
          label="Tickets Sold"
          value={String(kpis.ticketsSold)}
          accent="bg-blue-50"
        />
        <KPICard
          icon={<BarChart2 className="w-5 h-5" />}
          label="Platform Fee"
          value={formatNGN(kpis.platformFeeKobo)}
          accent="bg-yellow-50"
        />
        <KPICard
          icon={<TrendingUp className="w-5 h-5" />}
          label="Net Earnings"
          value={formatNGN(kpis.netEarningsKobo)}
          accent="bg-purple-50"
        />
      </div>

      {/* Quick actions */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Quick Actions</h2>
        <div className="grid grid-cols-2 gap-3">
          <Link
            href="/organizer/events/new"
            className="flex items-center gap-2 border border-gray-200 rounded-xl p-3 text-sm font-medium hover:bg-gray-50"
          >
            <PlusCircle className="w-4 h-4" />
            Create Event
          </Link>
          <Link
            href={organizerId ? `/organizer/events` : "#"}
            className="flex items-center gap-2 border border-gray-200 rounded-xl p-3 text-sm font-medium hover:bg-gray-50"
          >
            <List className="w-4 h-4" />
            View Orders
          </Link>
        </div>
      </div>

      {/* Recent events */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Recent Events</h2>
        <div className="space-y-2">
          {recentEvents.length === 0 && (
            <p className="text-gray-500 text-sm">No events yet.</p>
          )}
          {recentEvents.map((event) => (
            <Link
              key={event.id}
              href={`/organizer/events/${event.id}`}
              className="flex items-center justify-between border border-gray-200 rounded-xl p-3 hover:bg-gray-50"
            >
              <div className="min-w-0">
                <p className="font-medium text-sm truncate">{event.title}</p>
                <p className="text-xs text-gray-400">{event.startDate}</p>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <span className="text-sm font-semibold">{event.soldCount}</span>
                <span className="text-xs text-gray-400">sold</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full ${
                    event.status === "published"
                      ? "bg-green-100 text-green-700"
                      : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {event.status}
                </span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}

function KPICard({
  icon,
  label,
  value,
  accent,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  accent: string;
}) {
  return (
    <div className={`${accent} rounded-2xl p-4`}>
      <div className="text-gray-500 mb-2">{icon}</div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="text-lg font-bold mt-0.5 truncate">{value}</p>
    </div>
  );
}
