"use client";

import React from "react";
import Link from "next/link";
import { useAuth } from "@/lib/auth/useAuth";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { NexxarLogo } from "@/components/nexxar-logo";
import {
  QrCode,
  Zap,
  BarChart2,
  Users,
  Tag,
  FileText,
  Ticket,
  Download,
  ArrowRight,
  CheckCircle,
  X,
  Globe,
  Link as LinkIcon,
} from "lucide-react";

export default function LandingPage() {
  const { user, loading } = useAuth();
  const router = useRouter();

  // Authenticated users go straight to the feed
  useEffect(() => {
    if (!loading && user) {
      router.replace("/explore");
    }
  }, [user, loading, router]);

  // Show nothing while redirecting authenticated user
  if (!loading && user) return null;

  return (
    <div className="bg-white text-black overflow-x-hidden">
      {/* ── NAV ─────────────────────────────────────────── */}
      <header className="sticky top-0 z-50 bg-white/90 backdrop-blur border-b border-[#e5e5e5]">
        <div className="max-w-6xl mx-auto px-5 h-14 flex items-center justify-between">
          <NexxarLogo size="sm" scheme="light" />
          <div className="flex items-center gap-3">
            <Link
              href="/sign-in"
              className="text-sm font-medium text-[#6b6b6b] hover:text-black transition-colors"
            >
              Sign in
            </Link>
            <Link
              href="/sign-up"
              className="text-sm font-semibold bg-black text-white px-4 py-2 rounded-xl hover:bg-[#222] transition-colors"
            >
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* ── HERO ─────────────────────────────────────────── */}
      <section className="relative bg-black text-white min-h-[92vh] flex flex-col items-center justify-center px-5 overflow-hidden">
        {/* Background texture */}
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.03] pointer-events-none"
          style={{
            backgroundImage: `radial-gradient(circle at 1px 1px, white 1px, transparent 0)`,
            backgroundSize: "32px 32px",
          }}
        />
        {/* Gradient blob */}
        <div
          aria-hidden
          className="absolute top-[-20%] right-[-10%] w-[600px] h-[600px] rounded-full opacity-[0.07]"
          style={{
            background: "radial-gradient(circle, white 0%, transparent 70%)",
          }}
        />

        <div className="relative z-10 max-w-3xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 bg-white/10 border border-white/20 px-4 py-1.5 rounded-full text-sm text-white/80 mb-8">
            <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse" />
            Africa&apos;s fastest-growing event platform
          </div>

          <h1 className="text-4xl sm:text-6xl lg:text-7xl font-black leading-[1.05] tracking-tight mb-6">
            Africa&apos;s Smartest
            <br />
            <span className="text-white/60">Ticketing Platform</span>
          </h1>

          <p className="text-lg sm:text-xl text-white/70 max-w-xl mx-auto mb-10 leading-relaxed">
            Create events, sell tickets, and check in guests — all in one
            beautifully simple platform built for African organisers.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/sign-up"
              className="inline-flex items-center justify-center gap-2 bg-white text-black px-7 py-4 rounded-2xl font-bold text-base hover:bg-white/90 transition-colors"
            >
              Create an Event
              <ArrowRight size={18} />
            </Link>
            <Link
              href="/explore"
              className="inline-flex items-center justify-center gap-2 border border-white/30 text-white px-7 py-4 rounded-2xl font-semibold text-base hover:bg-white/10 transition-colors"
            >
              Find Events
            </Link>
          </div>
        </div>

        {/* Mock ticket visual */}
        <div className="relative z-10 mt-16 max-w-sm mx-auto w-full px-4">
          <div className="bg-white rounded-3xl p-5 shadow-2xl">
            <div className="bg-[#f5f5f5] rounded-2xl aspect-[16/7] mb-4 flex items-center justify-center">
              <span className="text-5xl">🎪</span>
            </div>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-bold text-black text-sm">Lagos Tech Summit 2025</p>
                <p className="text-xs text-[#6b6b6b] mt-0.5">Sat, Mar 15 · 10:00 AM</p>
                <p className="text-xs text-[#6b6b6b]">Eko Hotel, Victoria Island</p>
              </div>
              <div className="bg-black rounded-xl p-2 shrink-0">
                <QrCode size={40} className="text-white" />
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-[#e5e5e5] flex items-center justify-between">
              <span className="text-xs font-semibold text-black">VIP Access · ₦15,000</span>
              <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full font-medium">
                Valid
              </span>
            </div>
          </div>
        </div>

        {/* Scroll hint */}
        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1 text-white/40 animate-bounce">
          <div className="w-px h-8 bg-white/20" />
          <span className="text-[10px] tracking-widest uppercase">Scroll</span>
        </div>
      </section>

      {/* ── SOCIAL PROOF BAR ─────────────────────────────── */}
      <section className="bg-[#f5f5f5] border-y border-[#e5e5e5]">
        <div className="max-w-6xl mx-auto px-5 py-4 flex flex-wrap items-center justify-center gap-6 text-sm font-medium text-[#6b6b6b]">
          {[
            "Trusted by 100+ organizers",
            "20,000+ tickets sold",
            "99% scan success rate",
            "Paystack-powered payments",
          ].map((item, i) => (
            <React.Fragment key={item}>
              {i > 0 && (
                <span className="hidden sm:inline text-[#e5e5e5]">·</span>
              )}
              <span>{item}</span>
            </React.Fragment>
          ))}
        </div>
      </section>

      {/* ── HOW IT WORKS ─────────────────────────────────── */}
      <section className="max-w-6xl mx-auto px-5 py-20">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-widest font-semibold text-[#6b6b6b] mb-3">
            For Organisers
          </p>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
            Three steps to your first sold-out event
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
          {[
            {
              step: "01",
              title: "Create",
              desc: "Set up your event in minutes. Add ticket types, set prices, upload a cover image, and publish.",
              icon: "✦",
            },
            {
              step: "02",
              title: "Sell",
              desc: "Share your event link. Buyers pay securely via Paystack. Funds split automatically to your account.",
              icon: "⚡",
            },
            {
              step: "03",
              title: "Check In",
              desc: "Hand volunteers a phone. They scan QR codes at the door. Real-time counts update on your dashboard.",
              icon: "✓",
            },
          ].map((item) => (
            <div key={item.step} className="relative group">
              <div className="bg-black text-white rounded-3xl p-7 h-full flex flex-col gap-4 hover:bg-[#111] transition-colors">
                <span className="text-5xl font-black text-white/10 leading-none">
                  {item.step}
                </span>
                <div className="text-3xl">{item.icon}</div>
                <div>
                  <h3 className="text-xl font-bold mb-2">{item.title}</h3>
                  <p className="text-sm text-white/60 leading-relaxed">{item.desc}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── FEATURES FOR ORGANISERS ──────────────────────── */}
      <section className="bg-[#f5f5f5] py-20">
        <div className="max-w-6xl mx-auto px-5">
          <div className="text-center mb-14">
            <p className="text-xs uppercase tracking-widest font-semibold text-[#6b6b6b] mb-3">
              Organiser Tools
            </p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
              Everything you need to run events
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              {
                icon: QrCode,
                title: "QR Tickets",
                desc: "Unique signed QR codes for every ticket. Instant, tamper-proof, offline-capable.",
              },
              {
                icon: Zap,
                title: "Paystack Splits",
                desc: "Revenue lands in your bank automatically. We take our fee; you keep the rest.",
              },
              {
                icon: BarChart2,
                title: "Real-time Dashboard",
                desc: "Live sales charts, check-in counts, and revenue at a glance.",
              },
              {
                icon: Users,
                title: "Volunteer Check-in",
                desc: "Invite volunteers to scan QR codes. No app install needed — works in the browser.",
              },
              {
                icon: Tag,
                title: "Promo Codes",
                desc: "Percentage or fixed discounts. Set usage limits and expiry dates.",
              },
              {
                icon: FileText,
                title: "PDF Receipts",
                desc: "Branded PDF tickets emailed to every buyer. Downloadable on demand.",
              },
            ].map(({ icon: Icon, title, desc }) => (
              <div
                key={title}
                className="bg-white rounded-2xl p-6 border border-[#e5e5e5] hover:border-black transition-colors"
              >
                <div className="w-10 h-10 bg-black rounded-xl flex items-center justify-center mb-4">
                  <Icon size={18} className="text-white" />
                </div>
                <h3 className="font-bold text-base mb-1">{title}</h3>
                <p className="text-sm text-[#6b6b6b] leading-relaxed">{desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FEATURES FOR ATTENDEES ───────────────────────── */}
      <section className="max-w-6xl mx-auto px-5 py-20">
        <div className="text-center mb-14">
          <p className="text-xs uppercase tracking-widest font-semibold text-[#6b6b6b] mb-3">
            For Attendees
          </p>
          <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
            Your tickets, always in your pocket
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { icon: Ticket, title: "Ticket Wallet", desc: "All your tickets in one place." },
            { icon: Zap, title: "Instant Delivery", desc: "QR code in your inbox seconds after payment." },
            { icon: Users, title: "Transfer", desc: "Send tickets to friends with one tap." },
            { icon: Download, title: "PDF Download", desc: "Save your ticket offline, always accessible." },
            { icon: QrCode, title: "Offline QR", desc: "Scan works even without signal at the door." },
          ].map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="border border-[#e5e5e5] rounded-2xl p-5 text-center hover:border-black transition-colors"
            >
              <Icon size={22} className="mx-auto mb-3 text-black" />
              <h3 className="font-bold text-sm mb-1">{title}</h3>
              <p className="text-xs text-[#6b6b6b] leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── FEE TRANSPARENCY ─────────────────────────────── */}
      <section className="bg-black text-white py-20">
        <div className="max-w-4xl mx-auto px-5">
          <div className="text-center mb-14">
            <p className="text-xs uppercase tracking-widest font-semibold text-white/40 mb-3">
              Pricing
            </p>
            <h2 className="text-3xl sm:text-4xl font-black tracking-tight">
              Simple, honest pricing
            </h2>
            <p className="text-white/60 mt-3 text-base">
              No hidden fees. Free tickets cost you nothing.
            </p>
          </div>

          <div className="grid sm:grid-cols-3 gap-4 mb-12">
            {[
              { label: "Platform fee", value: "20%", note: "per paid ticket" },
              { label: "Free tickets", value: "Free", note: "always" },
              { label: "Paystack fee", value: "~1.5%", note: "passed through" },
            ].map((item) => (
              <div key={item.label} className="border border-white/10 rounded-2xl p-6 text-center">
                <p className="text-3xl font-black mb-1">{item.value}</p>
                <p className="text-xs text-white/40 uppercase tracking-wide">{item.note}</p>
                <p className="text-sm text-white/60 mt-2">{item.label}</p>
              </div>
            ))}
          </div>

          {/* Worked example */}
          <div className="bg-white/5 border border-white/10 rounded-2xl p-6">
            <p className="text-sm font-semibold text-white/60 uppercase tracking-wide mb-5">
              Worked example — ₦10,000 ticket
            </p>
            <div className="space-y-3">
              {[
                { label: "Ticket price", value: "₦10,000", positive: true },
                { label: "Platform fee (20%)", value: "−₦2,000", positive: false },
                { label: "Paystack processing (~1.5%)", value: "−₦150", positive: false },
                { label: "You receive", value: "₦7,850", positive: true, bold: true },
              ].map((row) => (
                <div
                  key={row.label}
                  className={`flex items-center justify-between py-2 ${row.bold ? "border-t border-white/10 pt-4" : ""}`}
                >
                  <span className={`text-sm ${row.bold ? "font-bold" : "text-white/60"}`}>
                    {row.label}
                  </span>
                  <span
                    className={`font-bold text-sm ${row.positive ? "text-white" : "text-white/50"}`}
                  >
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* ── CTA SECTION ──────────────────────────────────── */}
      <section className="bg-white py-24">
        <div className="max-w-2xl mx-auto px-5 text-center">
          <div className="flex justify-center mb-6">
            <NexxarLogo size="lg" scheme="light" />
          </div>
          <h2 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight mb-5">
            Ready to sell your first ticket?
          </h2>
          <p className="text-[#6b6b6b] text-lg mb-8">
            It takes less than 5 minutes to create your first event. No credit card required.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/sign-up"
              className="inline-flex items-center justify-center gap-2 bg-black text-white px-8 py-4 rounded-2xl font-bold text-base hover:bg-[#222] transition-colors"
            >
              Get Started Free
              <ArrowRight size={18} />
            </Link>
            <Link
              href="/explore"
              className="inline-flex items-center justify-center gap-2 border border-[#e5e5e5] text-black px-8 py-4 rounded-2xl font-semibold text-base hover:border-black transition-colors"
            >
              Browse Events
            </Link>
          </div>

          {/* Trust signals */}
          <div className="mt-10 flex flex-wrap items-center justify-center gap-5">
            {[
              "Free to sign up",
              "Paystack-secured payments",
              "Cancel any time",
            ].map((item) => (
              <div key={item} className="flex items-center gap-1.5 text-sm text-[#6b6b6b]">
                <CheckCircle size={14} className="text-green-500" />
                {item}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FOOTER ───────────────────────────────────────── */}
      <footer className="bg-black text-white">
        <div className="max-w-6xl mx-auto px-5 py-14">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-10 pb-10 border-b border-white/10">
            <div className="sm:col-span-2">
              <NexxarLogo size="sm" scheme="dark" className="mb-4" />
              <p className="text-sm text-white/50 leading-relaxed max-w-xs">
                Africa&apos;s smartest ticketing platform. Create events, sell tickets, and check in
                guests — beautifully.
              </p>
              <div className="flex gap-3 mt-5">
                {[
                  { icon: X, href: "#", label: "X (Twitter)" },
                  { icon: Globe, href: "#", label: "Website" },
                  { icon: LinkIcon, href: "#", label: "Link" },
                ].map(({ icon: Icon, href, label }) => (
                  <a
                    key={label}
                    href={href}
                    aria-label={label}
                    className="w-9 h-9 rounded-xl border border-white/10 flex items-center justify-center text-white/50 hover:text-white hover:border-white/30 transition-colors"
                  >
                    <Icon size={16} />
                  </a>
                ))}
              </div>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest font-semibold text-white/30 mb-4">
                Platform
              </p>
              <ul className="space-y-2.5">
                {[
                  { href: "/explore", label: "Browse Events" },
                  { href: "/sign-up", label: "Create an Event" },
                  { href: "/sign-in", label: "Sign In" },
                ].map((link) => (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      className="text-sm text-white/50 hover:text-white transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="text-xs uppercase tracking-widest font-semibold text-white/30 mb-4">
                Company
              </p>
              <ul className="space-y-2.5">
                {[
                  { href: "#", label: "About" },
                  { href: "#", label: "Terms" },
                  { href: "#", label: "Privacy" },
                  { href: "#", label: "Contact" },
                ].map((link) => (
                  <li key={link.label}>
                    <Link
                      href={link.href}
                      className="text-sm text-white/50 hover:text-white transition-colors"
                    >
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/30">
            <p>© {new Date().getFullYear()} Nexxar. All rights reserved.</p>
            <p>Built for African organisers 🌍</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
