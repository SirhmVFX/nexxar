import React from "react";
import Link from "next/link";
import { NexxarLogo } from "@/components/nexxar-logo";

export const dynamic = "force-dynamic";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-white dark:bg-black">
      {/* Top bar with logo */}
      <header className="px-5 py-4 border-b border-[#e5e5e5] dark:border-[#262626]">
        <Link href="/" aria-label="Nexxar home">
          <NexxarLogo size="sm" />
        </Link>
      </header>

      {/* Centered content */}
      <div className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-sm">{children}</div>
      </div>
    </div>
  );
}
