"use client";

import { useEffect, useState } from "react";
import { db } from "@/lib/firebase/client";
import { collection, getDocs, query, orderBy } from "firebase/firestore";
import { LoadingScreen } from "@/components/common/LoadingScreen";
import { toast } from "sonner";

interface OrganizerRow {
  id: string;
  name: string;
  contactEmail: string;
  status: string;
  kycStatus: string;
  createdAt: string;
  eventCount: number;
  gmvKobo: number;
}

function formatNGN(kobo: number) {
  return new Intl.NumberFormat("en-NG", { style: "currency", currency: "NGN" }).format(kobo / 100);
}

export default function AdminOrganizersPage() {
  const [organizers, setOrganizers] = useState<OrganizerRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const snap = await getDocs(
          query(collection(db, "organizers"), orderBy("createdAt", "desc"))
        );
        setOrganizers(
          snap.docs.map((d) => ({
            id: d.id,
            name: d.data().name as string,
            contactEmail: d.data().contactEmail as string,
            status: d.data().status as string,
            kycStatus: d.data().kycStatus as string,
            createdAt: d.data().createdAt?.toDate
              ? (d.data().createdAt.toDate() as Date).toLocaleDateString("en-NG", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })
              : "",
            eventCount: 0,
            gmvKobo: 0,
          }))
        );
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const handleAction = async (id: string, status: "active" | "suspended" | "banned") => {
    try {
      const res = await fetch(`/api/admin/organizers/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (res.ok) {
        toast.success(`Organizer ${status}`);
        setOrganizers((prev) =>
          prev.map((o) => (o.id === id ? { ...o, status } : o))
        );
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
      <h1 className="text-2xl font-bold mb-6">Organizers</h1>

      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[640px]">
            <thead className="bg-gray-50 border-b border-gray-200">
              <tr>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Name</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Email</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Status</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">KYC</th>
                <th className="text-left px-3 py-2 font-medium text-gray-500">Joined</th>
                <th className="px-3 py-2 font-medium text-gray-500">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {organizers.map((org) => (
                <tr key={org.id} className="hover:bg-gray-50">
                  <td className="px-3 py-2 font-medium">{org.name}</td>
                  <td className="px-3 py-2 text-gray-500">{org.contactEmail}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${org.status === "active"
                          ? "bg-green-100 text-green-700"
                          : org.status === "suspended"
                            ? "bg-yellow-100 text-yellow-700"
                            : "bg-red-100 text-red-600"
                        }`}
                    >
                      {org.status}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full ${org.kycStatus === "approved"
                          ? "bg-green-100 text-green-700"
                          : "bg-gray-100 text-gray-500"
                        }`}
                    >
                      {org.kycStatus}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-gray-400 text-xs">{org.createdAt}</td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1">
                      {org.status !== "active" && (
                        <button
                          onClick={() => void handleAction(org.id, "active")}
                          className="text-xs px-2 py-1 bg-green-50 text-green-700 rounded hover:bg-green-100"
                        >
                          Approve
                        </button>
                      )}
                      {org.status === "active" && (
                        <button
                          onClick={() => void handleAction(org.id, "suspended")}
                          className="text-xs px-2 py-1 bg-yellow-50 text-yellow-700 rounded hover:bg-yellow-100"
                        >
                          Suspend
                        </button>
                      )}
                      {org.status !== "banned" && (
                        <button
                          onClick={() => void handleAction(org.id, "banned")}
                          className="text-xs px-2 py-1 bg-red-50 text-red-600 rounded hover:bg-red-100"
                        >
                          Ban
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
