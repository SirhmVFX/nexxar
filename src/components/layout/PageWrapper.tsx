"use client";

import React from "react";
import { cn } from "@/lib/utils";

interface PageWrapperProps {
  children: React.ReactNode;
  withBottomNav?: boolean;
  className?: string;
}

export function PageWrapper({
  children,
  withBottomNav = false,
  className,
}: PageWrapperProps) {
  return (
    <div
      className={cn(
        "flex flex-col min-h-dvh bg-white dark:bg-black",
        withBottomNav && "pb-16 safe-area-pb",
        className
      )}
    >
      {children}
    </div>
  );
}
