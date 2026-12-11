"use client";

import Image from "next/image";
import type { Event } from "@/lib/db/types";

interface EventDetailHeroProps {
  event: Event;
}

export function EventDetailHero({ event }: EventDetailHeroProps) {
  return (
    <div className="relative w-full aspect-[16/9] max-h-96 bg-surface overflow-hidden">
      {event.coverImage ? (
        <Image
          src={event.coverImage}
          alt={event.title}
          fill
          priority
          className="object-cover"
          sizes="100vw"
        />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <span className="text-6xl">🎟️</span>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
    </div>
  );
}
