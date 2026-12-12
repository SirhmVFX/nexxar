"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { db } from "@/lib/firebase/client";
import {
  doc,
  collection,
  query,
  where,
  onSnapshot,
  orderBy,
  limit,
} from "firebase/firestore";
import { Users, CheckCircle } from "lucide-react";

interface EventSummary {
  title: string;
  checkedInCount: number;
  soldCount: number;
}

interface RecentScan {
  id: string;
  attendeeName: string;
  ticketTypeName: string;
  volunteerName: string;
  gate?: string;
  result: string;
  scannedAt: string;
}

export default function OrganizerCheckinPage() {
  const params = useParams();
  const eventId = params.eventId as string;

  const [event, setEvent] = useState<EventSummary | null>(null);
  const [recentScans, setRecentScans] = useState<RecentScan[]>([]);

  // Real-time event counter
  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, "events", eventId), (snap) => {
      if (!snap.exists()) return;
      const d = snap.data();
      setEvent({
        title: d.title as string,
        checkedInCount: (d.checkedInCount as number) ?? 0,
        soldCount: (d.soldCount as number) ?? 0,
      });
    });
    return () => unsubscribe();
  }, [eventId]);

  // Real-time recent scans
  useEffect(() => {
    const unsubscribe = onSnapshot(
      query(
        collection(db, "checkins"),
        where("eventId", "==", eventId),
        orderBy("scannedAt", "desc"),
        limit(20)
      ),
      (snap) => {
        setRecentScans(
          snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              attendeeName: data.attendeeName as string,
              ticketTypeName: data.ticketTypeName as string,
              volunteerName: data.volunteerName as string,
              gate: data.gate as string | undefined,
              result: data.result as string,
              scannedAt: data.scannedAt?.toDate
                ? (data.scannedAt.toDate() as Date).toLocaleTimeString()
                : "",
            };
          })
        );
      }
    );
    return () => unsubscribe();
  }, [eventId]);

  const checkInPct = event?.soldCount
    ? Math.min(100, ((event.checkedInCount ?? 0) / event.soldCount) * 100)
    : 0;

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <h1 className="text-xl font-bold">{event?.title ?? "Check-in Monitor"}</h1>

      {/* Live counter */}
      <div className="bg-black text-white rounded-2xl p-6 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <Users className="w-6 h-6" />
          <span className="text-sm font-medium">Checked In</span>
        </div>
        <div className="text-5xl font-black">{event?.checkedInCount ?? 0}</div>
        <div className="text-gray-400 text-sm mt-1">
          out of {event?.soldCount ?? 0} tickets sold
        </div>
        <div className="mt-4 w-full h-2 bg-white/10 rounded-full overflow-hidden">
          <div
            className="h-full bg-green-400 transition-all"
            style={{ width: `${checkInPct}%` }}
          />
        </div>
        <div className="text-xs text-gray-400 mt-1">{checkInPct.toFixed(1)}% attendance</div>
      </div>

      {/* Recent scans */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Recent Scans</h2>
        <div className="space-y-2">
          {recentScans.length === 0 && (
            <p className="text-gray-400 text-sm text-center py-8">
              No scans yet. Scans appear here in real time.
            </p>
          )}
          {recentScans.map((scan) => (
            <div
              key={scan.id}
              className="flex items-center gap-3 border border-gray-200 rounded-xl p-3"
            >
              <CheckCircle
                className={`w-5 h-5 flex-shrink-0 ${scan.result === "success"
                    ? "text-green-500"
                    : scan.result === "already_used"
                      ? "text-amber-500"
                      : "text-red-500"
                  }`}
              />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sm">{scan.attendeeName}</p>
                <p className="text-xs text-gray-400">{scan.ticketTypeName}</p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-xs text-gray-500">{scan.scannedAt}</p>
                {scan.gate && (
                  <p className="text-xs text-gray-400">Gate {scan.gate}</p>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
