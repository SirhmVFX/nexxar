"use client";
export const dynamic = 'force-dynamic';

import React, { useState } from "react";
import Link from "next/link";
import { sendEmailVerification } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";

export default function VerifyEmailPage() {
  const [resent, setResent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleResend() {
    if (!auth.currentUser) {
      setError("No session found. Please sign in again.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await sendEmailVerification(auth.currentUser);
      setResent(true);
    } catch {
      setError("Failed to resend. Please try again in a moment.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6 text-center">
      <div className="flex items-center justify-center w-14 h-14 mx-auto rounded-full bg-black dark:bg-white">
        <svg
          className="text-white dark:text-black"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <rect x="2" y="4" width="20" height="16" rx="2" />
          <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
        </svg>
      </div>

      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-black dark:text-white">Verify your email</h1>
        <p className="text-sm text-[#6b6b6b] dark:text-[#a3a3a3]">
          We sent a verification link to your email address. Click it to activate your account.
        </p>
      </div>

      {error && (
        <p className="text-xs text-red-600 bg-red-50 dark:bg-red-950 px-3 py-2 rounded-lg">
          {error}
        </p>
      )}

      {resent ? (
        <p className="text-sm text-[#6b6b6b] dark:text-[#a3a3a3]">
          Verification email resent. Please check your inbox.
        </p>
      ) : (
        <Button
          variant="outline"
          className="w-full"
          onClick={handleResend}
          disabled={loading}
        >
          {loading && <Spinner size={16} className="mr-2" />}
          Resend verification email
        </Button>
      )}

      <p className="text-sm text-[#6b6b6b] dark:text-[#a3a3a3]">
        <Link
          href="/sign-in"
          className="font-medium text-black dark:text-white underline-offset-4 hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </div>
  );
}
