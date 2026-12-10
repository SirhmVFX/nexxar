import React from "react";

export function LoadingScreen() {
  return (
    <div className="flex flex-col min-h-dvh bg-white dark:bg-black p-4 gap-4">
      {/* Top bar skeleton */}
      <div className="h-12 w-full rounded-xl bg-[#f5f5f5] dark:bg-[#0a0a0a] animate-pulse" />
      {/* Hero skeleton */}
      <div className="h-48 w-full rounded-xl bg-[#f5f5f5] dark:bg-[#0a0a0a] animate-pulse" />
      {/* Cards skeleton */}
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: 4 }).map((_, i) => (
          <div
            key={i}
            className="h-32 rounded-xl bg-[#f5f5f5] dark:bg-[#0a0a0a] animate-pulse"
          />
        ))}
      </div>
    </div>
  );
}
