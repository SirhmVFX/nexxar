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
import { DollarSign, ArrowUpRight } from "lucide-react";

function formatNGN(kobo: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
}

interface PayoutRow {
  id: string;
  amountKobo: number;
  status: string;
  createdAt: string;
  paystackTransferCode?: string;
}

interface FinanceSummary {
  pendingKobo: number;
  paidOutKobo: number;
}

export default function OrganizerFinancePage() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();

  const [summary, setSummary] = useState<FinanceSummary>({ pendingKobo: 0, paidOutKobo: 0 });
  const [payouts, setPayouts] = useState<PayoutRow[]>([]);
  const [organizerId, setOrganizerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) { router.push("/sign-in"); return; }

    async function load() {
      setLoading(true);
      try {
        const orgSnap = await getDocs(
          query(collection(db, "organizers"), where("ownerUid", "==", user!.uid), limit(1))
        );
        if (orgSnap.empty) return;
        const orgId = orgSnap.docs[0].id;
        setOrganizerId(orgId);

        // Ledger summary
        const ledgerSnap = await getDocs(
          query(collection(db, "ledger"), where("organizerId", "==", orgId))
        );

        let pending = 0;
        let paidOut = 0;
        for (const ledgerDoc of ledgerSnap.docs) {
          const data = ledgerDoc.data();
          if (data.type === "sale") pending += data.amountKobo as number;
          if (data.type === "platform_fee") pending -= Math.abs(data.amountKobo as number);
          if (data.type === "payout") paidOut += Math.abs(data.amountKobo as number);
          if (data.type === "refund") pending += data.amountKobo as number; // negative
        }

        setSummary({ pendingKobo: Math.max(0, pending - paidOut), paidOutKobo: paidOut });

        // Payout history
        const payoutsSnap = await getDocs(
          query(
            collection(db, "payouts"),
            where("organizerId", "==", orgId),
            orderBy("createdAt", "desc"),
            limit(20)
          )
        );

        setPayouts(
          payoutsSnap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              amountKobo: data.amountKobo as number,
              status: data.status as string,
              createdAt: data.createdAt?.toDate
                ? (data.createdAt.toDate() as Date).toLocaleDateString("en-NG", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
                : "",
              paystackTransferCode: data.paystackTransferCode as string | undefined,
            };
          })
        );
      } finally {
        setLoading(false);
      }
    }

    void load();
  }, [user, authLoading, router]);

  if (authLoading || loading) return <LoadingScreen />;

  return (
    <div className="p-4 max-w-2xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Finance</h1>

      {/* Summary cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="bg-green-50 rounded-2xl p-4">
          <div className="flex items-center gap-1.5 text-green-600 mb-2">
            <DollarSign className="w-4 h-4" />
            <span className="text-xs font-medium">Balance</span>
          </div>
          <p className="text-xl font-bold">{formatNGN(summary.pendingKobo)}</p>
          <p className="text-xs text-gray-400 mt-0.5">Pending payout</p>
        </div>
        <div className="bg-gray-50 rounded-2xl p-4">
          <div className="flex items-center gap-1.5 text-gray-600 mb-2">
            <ArrowUpRight className="w-4 h-4" />
            <span className="text-xs font-medium">Paid Out</span>
          </div>
          <p className="text-xl font-bold">{formatNGN(summary.paidOutKobo)}</p>
          <p className="text-xs text-gray-400 mt-0.5">Total transferred</p>
        </div>
      </div>

      {/* Payout history */}
      <div>
        <h2 className="text-lg font-semibold mb-3">Payout History</h2>
        {payouts.length === 0 ? (
          <p className="text-gray-400 text-sm">No payouts yet.</p>
        ) : (
          <div className="border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="text-left px-3 py-2 font-medium text-gray-500">Date</th>
                  <th className="text-right px-3 py-2 font-medium text-gray-500">Amount</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-500">Status</th>
                  <th className="text-left px-3 py-2 font-medium text-gray-500 hidden sm:table-cell">Reference</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2">{p.createdAt}</td>
                    <td className="px-3 py-2 text-right font-semibold">{formatNGN(p.amountKobo)}</td>
                    <td className="px-3 py-2">
                      <span
                        className={`text-xs px-2 py-0.5 rounded-full ${p.status === "completed"
                            ? "bg-green-100 text-green-700"
                            : p.status === "initiated"
                              ? "bg-blue-100 text-blue-700"
                              : "bg-gray-100 text-gray-500"
                          }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="px-3 py-2 font-mono text-xs text-gray-400 hidden sm:table-cell">
                      {p.paystackTransferCode ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
