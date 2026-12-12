"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  CalendarDays,
  Wallet,
  Settings,
  Users,
  ShieldCheck,
  List,
  ReceiptText,
  Banknote,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { NexxarLogo } from "@/components/nexxar-logo";

type SidebarVariant = "organizer" | "admin";

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
}

const organizerItems: NavItem[] = [
  { href: "/organizer/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/organizer/events", label: "Events", icon: CalendarDays },
  { href: "/organizer/finance", label: "Finance", icon: Wallet },
  { href: "/organizer/team", label: "Team", icon: Users },
  { href: "/organizer/settings", label: "Settings", icon: Settings },
];

const adminItems: NavItem[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard },
  { href: "/admin/organizers", label: "Organizers", icon: ShieldCheck },
  { href: "/admin/events", label: "Events", icon: CalendarDays },
  { href: "/admin/orders", label: "Orders", icon: List },
  { href: "/admin/refunds", label: "Refunds", icon: ReceiptText },
  { href: "/admin/payouts", label: "Payouts", icon: Banknote },
  { href: "/admin/settings", label: "Settings", icon: Settings },
];

const variantItems: Record<SidebarVariant, NavItem[]> = {
  organizer: organizerItems,
  admin: adminItems,
};

const variantTitles: Record<SidebarVariant, string> = {
  organizer: "Organizer",
  admin: "Admin",
};

interface SidebarProps {
  variant: SidebarVariant;
}

export function Sidebar({ variant }: SidebarProps) {
  const pathname = usePathname();
  const items = variantItems[variant];

  return (
    <aside className="flex flex-col h-full bg-white dark:bg-black border-r border-[#e5e5e5] dark:border-[#262626] w-64">
      <div className="px-6 py-5 border-b border-[#e5e5e5] dark:border-[#262626]">
        <div className="flex items-center gap-2">
          <NexxarLogo size="sm" />
          <span className="text-xs font-normal text-[#6b6b6b] dark:text-[#a3a3a3]">
            {variantTitles[variant]}
          </span>
        </div>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1">
        {items.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors min-h-[44px]",
                isActive
                  ? "bg-black text-white dark:bg-white dark:text-black"
                  : "text-[#6b6b6b] dark:text-[#a3a3a3] hover:bg-[#f5f5f5] dark:hover:bg-[#0a0a0a] hover:text-black dark:hover:text-white"
              )}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon size={18} aria-hidden="true" />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
