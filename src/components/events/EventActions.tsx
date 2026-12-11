"use client";

import { useState } from "react";
import { Share2, Calendar, Bookmark, Check, Copy, QrCode } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Event } from "@/lib/db/types";
import type { Timestamp } from "firebase-admin/firestore";

function toDate(ts: Timestamp | { _seconds: number } | null | undefined): Date | null {
  if (!ts) return null;
  if (typeof (ts as Timestamp).toDate === "function") {
    return (ts as Timestamp).toDate();
  }
  return new Date((ts as { _seconds: number })._seconds * 1000);
}

function formatICSDate(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
}

interface EventActionsProps {
  event: Event;
}

export function EventActions({ event }: EventActionsProps) {
  const [copied, setCopied] = useState(false);

  const eventUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/events/${event.slug}`
      : `/events/${event.slug}`;

  async function handleShare() {
    if (navigator.share) {
      try {
        await navigator.share({
          title: event.title,
          url: eventUrl,
        });
        return;
      } catch {
        // Fall through to copy
      }
    }
    await navigator.clipboard.writeText(eventUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  function handleAddToCalendar() {
    const start = toDate(event.startDate);
    const end = toDate(event.endDate);
    if (!start || !end) return;

    const description = event.description.replace(/<[^>]+>/g, "");
    const location = event.venueAddress
      ? `${event.venueName ?? ""} ${event.venueAddress}`.trim()
      : event.onlineLink ?? "";

    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Nexxar//EN",
      "BEGIN:VEVENT",
      `DTSTART:${formatICSDate(start)}`,
      `DTEND:${formatICSDate(end)}`,
      `SUMMARY:${event.title}`,
      `DESCRIPTION:${description.replace(/\n/g, "\\n")}`,
      `LOCATION:${location}`,
      `URL:${eventUrl}`,
      "END:VEVENT",
      "END:VCALENDAR",
    ].join("\r\n");

    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${event.slug}.ics`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="border border-border rounded-2xl p-4 bg-white dark:bg-black">
      <h3 className="text-sm font-semibold mb-3">Share &amp; Save</h3>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={handleShare}>
          {copied ? (
            <>
              <Check className="w-4 h-4 mr-1.5 text-valid" />
              Copied!
            </>
          ) : (
            <>
              <Share2 className="w-4 h-4 mr-1.5" />
              Share
            </>
          )}
        </Button>

        <Button variant="outline" size="sm" onClick={handleAddToCalendar}>
          <Calendar className="w-4 h-4 mr-1.5" />
          Add to Calendar
        </Button>

        <Button
          variant="outline"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(eventUrl);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          <Copy className="w-4 h-4 mr-1.5" />
          Copy Link
        </Button>
      </div>
    </div>
  );
}
