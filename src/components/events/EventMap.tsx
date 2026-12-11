"use client";

interface EventMapProps {
  lat?: number;
  lng?: number;
  venueName?: string;
  venueAddress?: string;
}

export function EventMap({ lat, lng, venueName, venueAddress }: EventMapProps) {
  if (!lat || !lng) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-4 text-sm text-text-secondary">
        {venueAddress ?? venueName ?? "Venue TBA"}
      </div>
    );
  }

  const mapUrl = `https://maps.googleapis.com/maps/api/staticmap?center=${lat},${lng}&zoom=15&size=600x200&markers=color:black%7C${lat},${lng}&scale=2`;

  return (
    <div className="rounded-2xl overflow-hidden border border-border">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={mapUrl}
        alt={venueName ?? "Event location"}
        className="w-full object-cover"
        style={{ aspectRatio: "3/1" }}
      />
      {(venueName ?? venueAddress) && (
        <div className="p-3 bg-white dark:bg-black">
          {venueName && (
            <p className="text-sm font-semibold">{venueName}</p>
          )}
          {venueAddress && (
            <p className="text-xs text-text-secondary mt-0.5">{venueAddress}</p>
          )}
        </div>
      )}
    </div>
  );
}
