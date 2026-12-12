"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { LoadingScreen } from "@/components/common/LoadingScreen";

interface PlatformSettings {
  platformFeeRate: number;
  feeBearerPolicy: "buyer" | "organizer";
  currency: string;
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<PlatformSettings>({
    platformFeeRate: 0.2,
    feeBearerPolicy: "buyer",
    currency: "NGN",
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      setLoading(true);
      try {
        const res = await fetch("/api/admin/settings");
        if (res.ok) {
          const data = (await res.json()) as PlatformSettings;
          setSettings(data);
        }
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      if (res.ok) toast.success("Settings saved");
      else toast.error("Save failed");
    } catch {
      toast.error("Save failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingScreen />;

  return (
    <div className="p-4 max-w-xl mx-auto space-y-6">
      <h1 className="text-2xl font-bold">Platform Settings</h1>

      <div className="space-y-4 border border-gray-200 rounded-2xl p-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Platform Fee Rate
          </label>
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="0"
              max="1"
              step="0.01"
              value={settings.platformFeeRate}
              onChange={(e) =>
                setSettings((s) => ({ ...s, platformFeeRate: parseFloat(e.target.value) || 0 }))
              }
              className="w-28 border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-black"
            />
            <span className="text-sm text-gray-500">
              = {(settings.platformFeeRate * 100).toFixed(0)}% of ticket price
            </span>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">
            Fee Bearer
          </label>
          <select
            value={settings.feeBearerPolicy}
            onChange={(e) =>
              setSettings((s) => ({
                ...s,
                feeBearerPolicy: e.target.value as "buyer" | "organizer",
              }))
            }
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-black"
          >
            <option value="buyer">Buyer pays fee</option>
            <option value="organizer">Organizer absorbs fee</option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Currency</label>
          <input
            type="text"
            value={settings.currency}
            onChange={(e) => setSettings((s) => ({ ...s, currency: e.target.value }))}
            className="w-24 border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none focus:border-black"
          />
        </div>
      </div>

      <button
        onClick={() => void handleSave()}
        disabled={saving}
        className="w-full bg-black text-white py-3 rounded-xl font-semibold text-sm disabled:opacity-50"
      >
        {saving ? "Saving…" : "Save Settings"}
      </button>
    </div>
  );
}
