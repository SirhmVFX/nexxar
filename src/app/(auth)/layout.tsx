import React from "react";

export const dynamic = "force-dynamic";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-white dark:bg-black px-4">
      <div className="w-full max-w-sm">{children}</div>
    </div>
  );
}
