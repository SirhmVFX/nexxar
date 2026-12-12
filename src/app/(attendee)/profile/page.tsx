"use client";

import { useAuth } from "@/lib/auth/useAuth";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Ticket,
  LogOut,
  ChevronRight,
  Settings,
  HelpCircle,
  FileText,
  Shield,
  User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

export default function ProfilePage() {
  const { user, loading, signOut } = useAuth();
  const router = useRouter();

  async function handleSignOut() {
    await signOut();
    router.replace("/");
  }

  if (loading) {
    return (
      <div className="max-w-lg mx-auto px-4 py-8 space-y-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-surface animate-pulse" />
          <div className="space-y-2">
            <div className="h-4 w-32 bg-surface animate-pulse rounded" />
            <div className="h-3 w-48 bg-surface animate-pulse rounded" />
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
        <div className="text-5xl">👤</div>
        <h1 className="text-xl font-bold">Sign in to view your profile</h1>
        <p className="text-sm text-text-secondary">
          Access your tickets, order history, and settings.
        </p>
        <div className="flex flex-col gap-3 max-w-xs mx-auto mt-4">
          <Link href="/sign-in">
            <Button className="w-full">Sign In</Button>
          </Link>
          <Link href="/sign-up">
            <Button variant="outline" className="w-full">
              Create Account
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  const initials = user.displayName
    ? user.displayName
      .split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase()
      .slice(0, 2)
    : (user.email?.[0] ?? "U").toUpperCase();

  const sections = [
    {
      title: "Account",
      items: [
        {
          icon: Ticket,
          label: "My Tickets",
          href: "/tickets",
        },
      ],
    },
    {
      title: "Support",
      items: [
        { icon: HelpCircle, label: "Help & FAQ", href: "#" },
        { icon: FileText, label: "Terms & Conditions", href: "#" },
        { icon: Shield, label: "Privacy Policy", href: "#" },
      ],
    },
  ];

  return (
    <div className="max-w-lg mx-auto px-4 py-6 pb-28 space-y-6">
      <h1 className="text-2xl font-bold">Profile</h1>

      {/* User card */}
      <div className="bg-black text-white rounded-3xl p-5 flex items-center gap-4">
        <Avatar className="w-14 h-14 shrink-0">
          <AvatarImage src={user.photoURL ?? undefined} alt={user.displayName ?? "User"} />
          <AvatarFallback className="bg-white/10 text-white font-bold text-lg">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-base truncate">
            {user.displayName ?? "Attendee"}
          </p>
          <p className="text-sm text-white/60 truncate">{user.email}</p>
        </div>
        <button
          className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0"
          aria-label="Edit profile"
        >
          <Settings size={16} className="text-white" />
        </button>
      </div>

      {/* Nav sections */}
      {sections.map((section) => (
        <div key={section.title}>
          <p className="text-xs font-semibold text-text-secondary uppercase tracking-wide mb-2 px-1">
            {section.title}
          </p>
          <div className="border border-border rounded-2xl divide-y divide-border overflow-hidden">
            {section.items.map(({ icon: Icon, label, href }) => (
              <Link
                key={label}
                href={href}
                className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface transition-colors"
              >
                <Icon size={18} className="text-text-secondary shrink-0" />
                <span className="flex-1 text-sm font-medium">{label}</span>
                <ChevronRight size={16} className="text-text-secondary" />
              </Link>
            ))}
          </div>
        </div>
      ))}

      {/* Sign out */}
      <Button
        variant="outline"
        className="w-full text-red-600 border-red-200 hover:bg-red-50 hover:border-red-300"
        onClick={() => void handleSignOut()}
      >
        <LogOut size={16} className="mr-2" />
        Sign Out
      </Button>
    </div>
  );
}
