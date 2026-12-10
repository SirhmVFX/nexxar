"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { cn } from "@/lib/utils";

interface TopBarProps {
  title?: string;
  showBack?: boolean;
  actions?: React.ReactNode;
  className?: string;
}

export function TopBar({
  title,
  showBack = false,
  actions,
  className,
}: TopBarProps) {
  const router = useRouter();

  return (
    <header
      className={cn(
        "flex items-center gap-3 px-4 py-3 bg-white dark:bg-black border-b border-[#e5e5e5] dark:border-[#262626] safe-area-pt sticky top-0 z-10",
        className
      )}
    >
      {showBack && (
        <button
          onClick={() => router.back()}
          className="flex items-center justify-center w-11 h-11 -ml-2 rounded-xl text-black dark:text-white hover:bg-[#f5f5f5] dark:hover:bg-[#0a0a0a] transition-colors"
          aria-label="Go back"
        >
          <ArrowLeft size={20} />
        </button>
      )}
      {title && (
        <h1 className="flex-1 text-base font-semibold text-black dark:text-white truncate">
          {title}
        </h1>
      )}
      {actions && <div className="flex items-center gap-1 ml-auto">{actions}</div>}
    </header>
  );
}
