import React from "react";
import { BottomNav } from "@/components/layout/BottomNav";
import { PageWrapper } from "@/components/layout/PageWrapper";

export default function AttendeeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <PageWrapper withBottomNav>
      <main className="flex-1 overflow-y-auto">{children}</main>
      <BottomNav variant="attendee" />
    </PageWrapper>
  );
}
