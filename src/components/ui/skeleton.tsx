import * as React from "react";
import { cn } from "@/lib/utils";

function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-pulse rounded-xl bg-[#f5f5f5] dark:bg-[#0a0a0a]",
        className
      )}
      {...props}
    />
  );
}

export { Skeleton };
