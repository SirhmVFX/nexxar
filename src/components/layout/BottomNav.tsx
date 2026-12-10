"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Compass,
  Search,
  Ticket,
  Bookmark,
  User,
  CalendarDays,
  ScanLine,
  Users,
} from "lucide-react";
import { cn } from "@/lib/utils";

type BottomNavVariant = "attendee" | "volunteer" | "organizer";

interface NavItem {
  href: string;
  label: string;
  icon: React.ElementType;
}

const attendeeItems: NavItem[] = [
  { href: "/", label: "Explore", icon: Compass },
  { href: "/search", label: "Search", icon: Search },
  { href: "/tickets", label: "Tickets", icon: Ticket },
  { href: "/saved", label: "Saved", icon: Bookmark },
  { href: "/profile", label: "Profile", icon: User },
];

const volunteerItems: NavItem[] = [
  { href: "/volunteer/events", label: "Events", icon: CalendarDays },
  { href: "/volunteer/scan", label: "Scan", icon: ScanLine },
  { href: "/volunteer/guests", label: "Guests", icon: Users },
];

const organizerItems: NavItem[] = [
  { href: "/organizer/dashboard", label: "Dashboard", icon: Compass },
  { href: "/organizer/events", label: "Events", icon: CalendarDays },
  { href: "/organizer/finance", label: "Finance", icon: Ticket },
  { href: "/organizer/team", label: "Team", icon: Users },
];

const variantItems: Record<BottomNavVariant, NavItem[]> = {
  attendee: attendeeItems,
  volunteer: volunteerItems,
  organizer: organizerItems,
};

interface BottomNavProps {
  variant: BottomNavVariant;
}

export function BottomNav({ variant }: BottomNavProps) {
  const pathname = usePathname();
  const items = variantItems[variant];

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 bg-white dark:bg-black border-t border-[#e5e5e5] dark:border-[#262626] safe-area-pb">
      <div className="flex items-stretch h-16">
        {items.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href || pathname.startsWith(href + "/");
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-0.5 min-h-[44px] transition-colors",
                isActive
                  ? "text-black dark:text-white"
                  : "text-[#6b6b6b] dark:text-[#a3a3a3]"
              )}
              aria-current={isActive ? "page" : undefined}
            >
              <Icon
                size={22}
                strokeWidth={isActive ? 2.5 : 1.75}
                aria-hidden="true"
              />
              <span className="text-[10px] font-medium leading-tight">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
