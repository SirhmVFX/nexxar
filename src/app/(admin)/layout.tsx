import React from "react";
import { Sidebar } from "@/components/layout/Sidebar";
import { PageWrapper } from "@/components/layout/PageWrapper";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh">
      <div className="w-64 flex-shrink-0">
        <Sidebar variant="admin" />
      </div>
      <PageWrapper className="flex-1 overflow-y-auto">
        <main className="flex-1">{children}</main>
      </PageWrapper>
    </div>
  );
}
