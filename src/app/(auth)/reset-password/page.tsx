"use client";
export const dynamic = 'force-dynamic';

import React, { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { sendPasswordResetEmail } from "firebase/auth";
import { auth } from "@/lib/firebase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";

const schema = z.object({
  email: z.string().email("Enter a valid email"),
});

type FormValues = z.infer<typeof schema>;

export default function ResetPasswordPage() {
  const [sent, setSent] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  async function onSubmit(values: FormValues) {
    setAuthError(null);
    try {
      await sendPasswordResetEmail(auth, values.email);
      setSent(true);
    } catch {
      setAuthError("Failed to send reset email. Please try again.");
    }
  }

  if (sent) {
    return (
      <div className="space-y-4 text-center">
        <div className="flex items-center justify-center w-14 h-14 mx-auto rounded-full bg-black dark:bg-white">
          <svg
            className="text-white dark:text-black"
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            aria-hidden="true"
          >
            <path d="M20 6L9 17l-5-5" />
          </svg>
        </div>
        <div className="space-y-1">
          <h2 className="text-xl font-bold text-black dark:text-white">Check your inbox</h2>
          <p className="text-sm text-[#6b6b6b] dark:text-[#a3a3a3]">
            We sent a reset link to{" "}
            <strong className="text-black dark:text-white">{getValues("email")}</strong>
          </p>
        </div>
        <Link href="/sign-in">
          <Button variant="outline" className="w-full">
            Back to sign in
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-black dark:text-white">Reset password</h1>
        <p className="text-sm text-[#6b6b6b] dark:text-[#a3a3a3]">
          Enter your email and we&apos;ll send a reset link
        </p>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            aria-invalid={!!errors.email}
            {...register("email")}
          />
          {errors.email && (
            <p className="text-xs text-red-600">{errors.email.message}</p>
          )}
        </div>

        {authError && (
          <p className="text-xs text-red-600 bg-red-50 dark:bg-red-950 px-3 py-2 rounded-lg">
            {authError}
          </p>
        )}

        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting && <Spinner size={16} className="mr-2" />}
          Send reset link
        </Button>
      </form>

      <p className="text-center text-sm text-[#6b6b6b] dark:text-[#a3a3a3]">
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
