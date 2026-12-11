"use client";

import { useState, useEffect } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAuth } from "@/lib/auth/useAuth";
import { CloudinaryUpload } from "@/components/common/CloudinaryUpload";
import { CheckCircle, ChevronRight, Building2, Banknote, Eye, PartyPopper } from "lucide-react";
import Link from "next/link";

// ---- Types ----
interface NigerianBank {
  name: string;
  code: string;
}

// ---- Step schemas ----
const profileSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  bio: z.string().optional(),
  website: z.string().url("Must be a valid URL").optional().or(z.literal("")),
  instagram: z.string().optional(),
  twitter: z.string().optional(),
  contactEmail: z.string().email("Valid email required"),
  contactPhone: z.string().optional(),
});

const bankSchema = z.object({
  bankCode: z.string().min(1, "Select a bank"),
  accountNumber: z.string().length(10, "Account number must be 10 digits"),
});

type ProfileForm = z.infer<typeof profileSchema>;
type BankForm = z.infer<typeof bankSchema>;

// ---- Steps indicator ----
const STEPS = [
  { label: "Profile", icon: Building2 },
  { label: "Bank Details", icon: Banknote },
  { label: "Review", icon: Eye },
  { label: "Done", icon: PartyPopper },
];

function StepIndicator({ current }: { current: number }) {
  return (
    <div className="flex items-center justify-center gap-1 mb-8">
      {STEPS.map((step, idx) => {
        const done = idx < current;
        const active = idx === current;
        return (
          <div key={step.label} className="flex items-center">
            <div
              className={`flex items-center justify-center w-8 h-8 rounded-full text-xs font-bold transition-colors
                ${done ? "bg-black text-white dark:bg-white dark:text-black" : ""}
                ${active ? "bg-black text-white dark:bg-white dark:text-black ring-2 ring-offset-2 ring-black dark:ring-white" : ""}
                ${!done && !active ? "bg-surface border border-border text-text-secondary" : ""}
              `}
            >
              {done ? (
                <CheckCircle className="w-4 h-4" />
              ) : (
                <span>{idx + 1}</span>
              )}
            </div>
            {idx < STEPS.length - 1 && (
              <div
                className={`w-8 h-0.5 mx-0.5 transition-colors ${done ? "bg-black dark:bg-white" : "bg-border"}`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

// ---- Main wizard ----
export function OrganizerOnboardingWizard() {
  const { user } = useAuth();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Shared state across steps
  const [logoUrl, setLogoUrl] = useState("");
  const [bannerUrl, setBannerUrl] = useState("");
  const [organizerId, setOrganizerId] = useState("");
  const [banks, setBanks] = useState<NigerianBank[]>([]);
  const [accountName, setAccountName] = useState("");
  const [verifyingBank, setVerifyingBank] = useState(false);
  const [bankError, setBankError] = useState("");

  const profileForm = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: { contactEmail: user?.email ?? "" },
  });

  const bankForm = useForm<BankForm>({
    resolver: zodResolver(bankSchema),
  });

  // Fetch Nigerian banks on mount
  useEffect(() => {
    fetch("/api/organizers/banks")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.banks)) setBanks(d.banks);
      })
      .catch(() => {});
  }, []);

  async function getToken() {
    return user?.getIdToken() ?? "";
  }

  // ---- Step 1: Profile ----
  async function onProfileSubmit(data: ProfileForm) {
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      const res = await fetch("/api/organizers", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ ...data, logo: logoUrl, banner: bannerUrl }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to save profile");
      setOrganizerId(json.id);
      setStep(1);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  }

  // ---- Step 2: Bank verification ----
  async function verifyAccount() {
    const { bankCode, accountNumber } = bankForm.getValues();
    if (!bankCode || accountNumber.length !== 10) return;
    setVerifyingBank(true);
    setBankError("");
    setAccountName("");
    try {
      const res = await fetch(
        `/api/organizers/verify-bank?account_number=${accountNumber}&bank_code=${bankCode}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Could not verify account");
      setAccountName(data.accountName);
    } catch (e: unknown) {
      setBankError(e instanceof Error ? e.message : "Verification failed");
    } finally {
      setVerifyingBank(false);
    }
  }

  async function onBankSubmit(data: BankForm) {
    if (!accountName) {
      setBankError("Please verify your account number first");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      const profileData = profileForm.getValues();
      const res = await fetch("/api/organizers/create-subaccount", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          organizerId,
          businessName: profileData.name,
          bankCode: data.bankCode,
          accountNumber: data.accountNumber,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create subaccount");
      setStep(2);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  }

  const profileData = profileForm.getValues();

  return (
    <div className="min-h-dvh bg-background">
      <div className="max-w-lg mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-center mb-2">
          Set up your organizer account
        </h1>
        <p className="text-sm text-text-secondary text-center mb-6">
          Complete these steps to start selling tickets
        </p>

        <StepIndicator current={step} />

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* Step 0: Profile */}
        {step === 0 && (
          <form
            onSubmit={profileForm.handleSubmit(onProfileSubmit)}
            className="space-y-4"
          >
            <h2 className="text-lg font-semibold">Your Profile</h2>

            <div className="space-y-1">
              <Label>Logo</Label>
              <CloudinaryUpload
                preset="nexxar_organizers"
                onUpload={setLogoUrl}
                currentUrl={logoUrl}
                aspectRatio="1:1"
              />
            </div>

            <div className="space-y-1">
              <Label>Banner Image</Label>
              <CloudinaryUpload
                preset="nexxar_organizers"
                onUpload={setBannerUrl}
                currentUrl={bannerUrl}
                aspectRatio="16:9"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="name">
                Organizer Name <span className="text-red-500">*</span>
              </Label>
              <Input
                id="name"
                {...profileForm.register("name")}
                placeholder="e.g. Lagos Events Co."
              />
              {profileForm.formState.errors.name && (
                <p className="text-xs text-red-500">
                  {profileForm.formState.errors.name.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="bio">Bio</Label>
              <textarea
                id="bio"
                {...profileForm.register("bio")}
                rows={3}
                placeholder="Tell attendees about your events..."
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white resize-none"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="contactEmail">
                Contact Email <span className="text-red-500">*</span>
              </Label>
              <Input
                id="contactEmail"
                type="email"
                {...profileForm.register("contactEmail")}
                placeholder="hello@yourorg.com"
              />
              {profileForm.formState.errors.contactEmail && (
                <p className="text-xs text-red-500">
                  {profileForm.formState.errors.contactEmail.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="contactPhone">Contact Phone</Label>
              <Input
                id="contactPhone"
                type="tel"
                {...profileForm.register("contactPhone")}
                placeholder="+234 800 000 0000"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="website">Website</Label>
              <Input
                id="website"
                type="url"
                {...profileForm.register("website")}
                placeholder="https://yoursite.com"
              />
              {profileForm.formState.errors.website && (
                <p className="text-xs text-red-500">
                  {profileForm.formState.errors.website.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="instagram">Instagram</Label>
                <Input
                  id="instagram"
                  {...profileForm.register("instagram")}
                  placeholder="@username"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="twitter">Twitter / X</Label>
                <Input
                  id="twitter"
                  {...profileForm.register("twitter")}
                  placeholder="@username"
                />
              </div>
            </div>

            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Saving..." : "Continue"}
              {!loading && <ChevronRight className="ml-1 w-4 h-4" />}
            </Button>
          </form>
        )}

        {/* Step 1: Bank Details */}
        {step === 1 && (
          <form
            onSubmit={bankForm.handleSubmit(onBankSubmit)}
            className="space-y-4"
          >
            <h2 className="text-lg font-semibold">Bank Details</h2>
            <p className="text-sm text-text-secondary">
              We use this to pay you. Your bank account is verified via Paystack.
            </p>

            <div className="space-y-1">
              <Label htmlFor="bankCode">
                Bank <span className="text-red-500">*</span>
              </Label>
              <select
                id="bankCode"
                {...bankForm.register("bankCode")}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white min-h-[44px]"
              >
                <option value="">Select a bank</option>
                {banks.map((b) => (
                  <option key={b.code} value={b.code}>
                    {b.name}
                  </option>
                ))}
              </select>
              {bankForm.formState.errors.bankCode && (
                <p className="text-xs text-red-500">
                  {bankForm.formState.errors.bankCode.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="accountNumber">
                Account Number <span className="text-red-500">*</span>
              </Label>
              <Input
                id="accountNumber"
                type="text"
                inputMode="numeric"
                maxLength={10}
                {...bankForm.register("accountNumber")}
                placeholder="0000000000"
                onBlur={verifyAccount}
              />
              {bankForm.formState.errors.accountNumber && (
                <p className="text-xs text-red-500">
                  {bankForm.formState.errors.accountNumber.message}
                </p>
              )}
              {verifyingBank && (
                <p className="text-xs text-text-secondary">Verifying…</p>
              )}
              {accountName && !verifyingBank && (
                <p className="text-xs text-valid font-semibold">
                  ✓ {accountName}
                </p>
              )}
              {bankError && (
                <p className="text-xs text-red-500">{bankError}</p>
              )}
            </div>

            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setStep(0)}
              >
                Back
              </Button>
              <Button type="submit" className="flex-1" disabled={loading}>
                {loading ? "Saving..." : "Continue"}
              </Button>
            </div>
          </form>
        )}

        {/* Step 2: Review */}
        {step === 2 && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold">Review Your Details</h2>

            <div className="border border-border rounded-2xl p-4 space-y-3 bg-white dark:bg-black">
              <h3 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">
                Profile
              </h3>
              {logoUrl && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={logoUrl}
                  alt="Logo"
                  className="w-16 h-16 rounded-full object-cover border border-border"
                />
              )}
              <div className="grid grid-cols-2 gap-2 text-sm">
                <span className="text-text-secondary">Name</span>
                <span className="font-medium">{profileData.name}</span>
                <span className="text-text-secondary">Email</span>
                <span className="font-medium">{profileData.contactEmail}</span>
                {profileData.contactPhone && (
                  <>
                    <span className="text-text-secondary">Phone</span>
                    <span className="font-medium">{profileData.contactPhone}</span>
                  </>
                )}
                {profileData.website && (
                  <>
                    <span className="text-text-secondary">Website</span>
                    <span className="font-medium truncate">{profileData.website}</span>
                  </>
                )}
              </div>
              <button
                type="button"
                className="text-xs underline text-text-secondary"
                onClick={() => setStep(0)}
              >
                Edit profile
              </button>
            </div>

            <div className="border border-border rounded-2xl p-4 space-y-3 bg-white dark:bg-black">
              <h3 className="text-sm font-semibold text-text-secondary uppercase tracking-wide">
                Bank Details
              </h3>
              <div className="text-sm">
                <p className="font-medium">{accountName}</p>
                <p className="text-text-secondary">
                  {banks.find((b) => b.code === bankForm.getValues().bankCode)
                    ?.name}
                </p>
              </div>
              <button
                type="button"
                className="text-xs underline text-text-secondary"
                onClick={() => setStep(1)}
              >
                Edit bank details
              </button>
            </div>

            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setStep(1)}
              >
                Back
              </Button>
              <Button
                type="button"
                className="flex-1"
                onClick={() => setStep(3)}
              >
                Confirm
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Done */}
        {step === 3 && (
          <div className="text-center space-y-6 py-8">
            <div className="w-20 h-20 rounded-full bg-black dark:bg-white flex items-center justify-center mx-auto">
              <PartyPopper className="w-10 h-10 text-white dark:text-black" />
            </div>
            <div>
              <h2 className="text-2xl font-bold mb-2">You&apos;re all set!</h2>
              <p className="text-text-secondary text-sm">
                Your organizer account is ready. Create your first event to
                start selling tickets.
              </p>
            </div>
            <Link href="/organizer/events/new">
              <Button className="w-full">Create Your First Event</Button>
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
