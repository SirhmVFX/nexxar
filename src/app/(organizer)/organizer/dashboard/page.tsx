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
} from "firebase/firestore";
import { useAuth } from "@/lib/auth/useAuth";
import Link from "next/link";
import {
  Ticket,
  DollarSign,
  Users,
  CalendarDays,
  ArrowRight,
  TrendingUp,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";

function formatNGN(kobo: number) {
  return new Intl.NumberFormat("en-NG", {
    style: "currency",
    currency: "NGN",
    maximumFractionDigits: 0,
  }).format(kobo / 100);
}

interface DashboardKPIs {
  revenueKobo: number;
  ticketsSold: number;
  activeEvents: number;
  totalAttendees: number;
}

interface RecentEvent {
  id: string;
  title: string;
  startDate: string;
  soldCount: number;
  status: string;
}

function KPISkeleton() {
  return (
    <div className="rounded-2xl border border-border p-4 space-y-2">
      <Skeleton className="h-3 w-20" />
      <Skeleton className="h-7 w-32" />
      <Skeleton className="h-3 w-16" />
    </div>
  );
}

export default function OrganizerDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const [kpis, setKpis] = useState<DashboardKPIs | null>(null);
  const [events, setEvents] = useState<RecentEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [organizerId, setOrganizerId] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading || !user) return;

    async function load() {
      setLoading(true);
      try {
        // Find organizer record
        const orgSnap = await getDocs(
          query(
            collection(db, "organizers"),
            where("ownerUid", "==", user!.uid),
            limit(1)
          )
        );
        if (orgSnap.empty) {
          setLoading(false);
          return;
        }
        const orgId = orgSnap.docs[0].id;
        setOrganizerId(orgId);

        // Events
        const eventsSnap = await getDocs(
          query(
            collection(db, "events"),
            where("organizerId", "==", orgId),
            orderBy("startDate", "desc"),
            limit(5)
          )
        );

        const eventList: RecentEvent[] = eventsSnap.docs.map((d) => {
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
            status: data.status as string,
          };
        });
        setEvents(eventList);

        // Revenue from orders
        const ordersSnap = await getDocs(
          query(
            collection(db, "orders"),
            where("organizerId", "==", orgId),
            where("status", "==", "paid")
          )
        );
        let revenue = 0;
        let tickets = 0;
        for (const d of ordersSnap.docs) {
          const data = d.data();
          revenue += (data.subtotalKobo as number) ?? 0;
          const items = (data.items as Array<{ quantity: number }>) ?? [];
          tickets += items.reduce((s, item) => s + (item.quantity ?? 0), 0);
        }

        setKpis({
          revenueKobo: revenue,
          ticketsSold: tickets,
          activeEvents: eventList.filter((e) => e.status === "published").length,
          totalAttendees: tickets,
        });
      } catch {
        // Firebase not available
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [user, authLoading]);

  const kpiCards = [
    {
      icon: DollarSign,
      label: "Revenue",
      value: kpis ? formatNGN(kpis.revenueKobo) : "₦0",
    },
    {
      icon: Ticket,
      label: "Tickets Sold",
      value: kpis ? String(kpis.ticketsSold) : "0",
    },
    {
      icon: CalendarDays,
      label: "Active Events",
      value: kpis ? String(kpis.activeEvents) : "0",
    },
    {
      icon: Users,
      label: "Attendees",
      value: kpis ? String(kpis.totalAttendees) : "0",
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-8">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-sm text-text-secondary mt-0.5">
            Welcome back{user?.displayName ? `, ${user.displayName.split(" ")[0]}` : ""}
          </p>
        </div>
        <Link href="/organizer/events/new">
          <Button size="sm">
            + New Event
          </Button>
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3">
        {loading
          ? [1, 2, 3, 4].map((i) => <KPISkeleton key={i} />)
          : kpiCards.map(({ icon: Icon, label, value }) => (
            <div
              key={label}
              className="rounded-2xl border border-border bg-white dark:bg-black p-4"
            >
              <div className="flex items-center gap-2 text-text-secondary mb-3">
                <Icon size={15} />
                <span className="text-xs font-medium">{label}</span>
              </div>
              <p className="text-2xl font-bold leading-none">{value}</p>
            </div>
          ))}
      </div>

      {/* Quick links */}
      <div className="grid grid-cols-2 gap-3">
        <Link
          href="/organizer/events/new"
          className="flex items-center justify-between p-4 bg-black text-white rounded-2xl"
        >
          <div>
            <p className="font-semibold text-sm">New Event</p>
            <p className="text-xs text-white/60 mt-0.5">Create & publish</p>
          </div>
          <ArrowRight size={18} className="text-white/60" />
        </Link>
        <Link
          href="/organizer/finance"
          className="flex items-center justify-between p-4 border border-border rounded-2xl"
        >
          <div>
            <p className="font-semibold text-sm">Finance</p>
            <p className="text-xs text-text-secondary mt-0.5">Payouts & revenue</p>
          </div>
          <ArrowRight size={18} className="text-text-secondary" />
        </Link>
      </div>

      {/* Recent Events */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold">Recent Events</h2>
          <Link href="/organizer/events" className="text-xs text-text-secondary hover:underline">
            View all
          </Link>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="border border-border rounded-2xl p-4 flex gap-3">
                <Skeleton className="w-12 h-12 rounded-xl shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : events.length === 0 ? (
          <div className="text-center py-12 border border-border rounded-2xl space-y-3">
            <div className="text-4xl">🗓️</div>
            <p className="font-semibold text-sm">No events yet</p>
            <p className="text-xs text-text-secondary">
              Create your first event to start selling tickets.
            </p>
            <Link href="/organizer/events/new">
              <Button className="mt-2">Create Event</Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {events.map((event) => (
              <Link
                key={event.id}
                href={`/organizer/events/${event.id}`}
                className="flex items-center justify-between p-4 border border-border rounded-2xl hover:bg-surface transition-colors"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm truncate">{event.title}</p>
                  <p className="text-xs text-text-secondary mt-0.5">
                    📅 {event.startDate}
                  </p>
                </div>
                <div className="flex items-center gap-3 shrink-0 ml-3">
                  <div className="text-right">
                    <p className="text-sm font-bold">{event.soldCount}</p>
                    <p className="text-xs text-text-secondary">sold</p>
                  </div>
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full font-medium ${event.status === "published"
                        ? "bg-green-100 text-green-700"
                        : event.status === "draft"
                          ? "bg-[#f5f5f5] text-text-secondary"
                          : "bg-[#f5f5f5] text-text-secondary"
                      }`}
                  >
                    {event.status}
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {/* Revenue trend placeholder */}
      {kpis && kpis.revenueKobo > 0 && (
        <div className="border border-border rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp size={16} className="text-text-secondary" />
            <h3 className="text-sm font-semibold">Revenue</h3>
          </div>
          <p className="text-2xl font-bold">{formatNGN(kpis.revenueKobo)}</p>
          <p className="text-xs text-text-secondary mt-1">Total from paid orders</p>
        </div>
      )}
    </div>
  );
}
