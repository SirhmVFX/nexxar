import React from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { Sidebar } from "@/components/layout/Sidebar";
import { PageWrapper } from "@/components/layout/PageWrapper";

export default function OrganizerLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh">
      {/* Sidebar visible on desktop only */}
      <div className="hidden md:flex md:w-64 md:flex-shrink-0">
        <Sidebar variant="organizer" />
      </div>
      <PageWrapper withBottomNav className="flex-1 md:overflow-y-auto">
        <main className="flex-1">{children}</main>
        {/* Bottom nav visible on mobile only */}
        <div className="md:hidden">
          <BottomNav variant="organizer" />
        </div>
      </PageWrapper>
    </div>
  );
}
