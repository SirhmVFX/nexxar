"use client";

import { useState } from "react";
import { useForm, useFieldArray } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CloudinaryUpload } from "@/components/common/CloudinaryUpload";
import { useAuth } from "@/lib/auth/useAuth";
import {
  CheckCircle,
  Plus,
  Trash2,
  ChevronRight,
  ChevronLeft,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { RichTextEditor } from "@/components/common/RichTextEditor";

// ---- Categories ----
const CATEGORIES = [
  "Music",
  "Arts & Culture",
  "Food & Drink",
  "Sports",
  "Tech",
  "Business",
  "Education",
  "Health & Wellness",
  "Fashion",
  "Comedy",
  "Film",
  "Religion",
  "Networking",
  "Other",
];

const TIMEZONES = [
  "Africa/Lagos",
  "Africa/Accra",
  "Africa/Nairobi",
  "Africa/Cairo",
  "Europe/London",
  "Europe/Paris",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Asia/Dubai",
];

// ---- Schemas ----
const ticketTypeSchema = z.object({
  name: z.string().min(1, "Name required"),
  description: z.string().optional(),
  priceNGN: z.number().min(0, "Price must be 0 or more"),
  quantity: z.number().min(1, "Quantity must be at least 1"),
  minPerOrder: z.number().min(1).default(1),
  maxPerOrder: z.number().min(1).default(10),
  salesStart: z.string().optional(),
  salesEnd: z.string().optional(),
  isHidden: z.boolean().default(false),
  accessCode: z.string().optional(),
  isComplementary: z.boolean().default(false),
});

const wizardSchema = z.object({
  // Step 1: Basics
  title: z.string().min(3, "Title must be at least 3 characters"),
  category: z.string().min(1, "Category required"),
  tags: z.string().optional(), // comma-separated
  // Step 2: Details
  description: z.string().optional(),
  startDate: z.string().min(1, "Start date required"),
  endDate: z.string().min(1, "End date required"),
  timezone: z.string().default("Africa/Lagos"),
  venueType: z.enum(["physical", "online"]).default("physical"),
  venueName: z.string().optional(),
  venueAddress: z.string().optional(),
  venueCity: z.string().optional(),
  onlineLink: z.string().url().optional().or(z.literal("")),
  // Step 3: Tickets
  ticketTypes: z.array(ticketTypeSchema).min(1, "Add at least one ticket type"),
  // Step 4: Settings
  customSlug: z.string().optional(),
  refundPolicy: z.string().optional(),
  ageRestriction: z.number().optional(),
  maxTicketsPerOrder: z.number().min(1).default(10),
  salesStart: z.string().optional(),
  salesEnd: z.string().optional(),
  terms: z.string().optional(),
  visibility: z.enum(["public", "private", "password"]).default("public"),
  feeBearerPolicy: z.enum(["buyer", "organizer"]).default("buyer"),
  publishNow: z.boolean().default(false),
});

type WizardForm = z.infer<typeof wizardSchema>;

const STEPS = [
  { label: "Basics" },
  { label: "Details" },
  { label: "Tickets" },
  { label: "Settings" },
  { label: "Review" },
];

function StepIndicator({ current }: { current: number }) {
  return (
    <div className="flex items-center justify-center gap-1 mb-8 overflow-x-auto">
      {STEPS.map((step, idx) => {
        const done = idx < current;
        const active = idx === current;
        return (
          <div key={step.label} className="flex items-center shrink-0">
            <div
              className={`flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold transition-colors
                ${done ? "bg-black text-white dark:bg-white dark:text-black" : ""}
                ${active ? "bg-black text-white dark:bg-white dark:text-black ring-2 ring-offset-2 ring-black dark:ring-white" : ""}
                ${!done && !active ? "bg-surface border border-border text-text-secondary" : ""}
              `}
            >
              {done ? <CheckCircle className="w-3.5 h-3.5" /> : idx + 1}
            </div>
            {idx < STEPS.length - 1 && (
              <div
                className={`w-6 h-0.5 mx-0.5 ${done ? "bg-black dark:bg-white" : "bg-border"}`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

export function EventCreationWizard() {
  const { user } = useAuth();
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [coverImage, setCoverImage] = useState("");
  const [galleryImages, setGalleryImages] = useState<string[]>([]);
  const [organizerId, setOrganizerId] = useState("");

  const form = useForm<WizardForm>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(wizardSchema) as any,
    defaultValues: {
      timezone: "Africa/Lagos",
      venueType: "physical",
      visibility: "public",
      feeBearerPolicy: "buyer",
      maxTicketsPerOrder: 10,
      ticketTypes: [
        {
          name: "General Admission",
          priceNGN: 0,
          quantity: 100,
          minPerOrder: 1,
          maxPerOrder: 10,
          isHidden: false,
          isComplementary: false,
        },
      ],
    },
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "ticketTypes",
  });

  async function getToken() {
    return user?.getIdToken() ?? "";
  }

  async function fetchOrganizerIdIfNeeded() {
    if (organizerId) return organizerId;
    if (!user) return "";
    const token = await getToken();
    const res = await fetch("/api/organizers/me", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return "";
    const data = await res.json();
    setOrganizerId(data.id ?? "");
    return data.id ?? "";
  }

  async function handleSubmit(publishNow: boolean) {
    const valid = await form.trigger();
    if (!valid) return;

    setLoading(true);
    setError("");
    try {
      const token = await getToken();
      const orgId = await fetchOrganizerIdIfNeeded();
      if (!orgId) {
        setError("No organizer account found. Please complete onboarding first.");
        return;
      }

      const values = form.getValues();
      const tags = values.tags
        ? values.tags.split(",").map((t) => t.trim()).filter(Boolean)
        : [];

      const res = await fetch("/api/events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...values,
          organizerId: orgId,
          coverImage,
          gallery: galleryImages,
          tags,
          status: publishNow ? "published" : "draft",
          ticketTypes: values.ticketTypes.map((tt, idx) => ({
            ...tt,
            sortOrder: idx,
          })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Failed to create event");

      if (publishNow) {
        // Publish the event
        await fetch(`/api/events/${json.id}/publish`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
      }

      router.push(`/organizer/events/${json.id}`);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : "An error occurred");
    } finally {
      setLoading(false);
    }
  }

  async function goNext() {
    const fieldsToValidate: (keyof WizardForm)[][] = [
      ["title", "category"],
      ["startDate", "endDate"],
      ["ticketTypes"],
      [],
      [],
    ];
    const valid = await form.trigger(fieldsToValidate[step] as (keyof WizardForm)[]);
    if (valid) setStep((s) => s + 1);
  }

  const values = form.watch();

  return (
    <div className="min-h-dvh bg-background">
      <div className="max-w-2xl mx-auto px-4 py-8">
        <h1 className="text-2xl font-bold text-center mb-2">Create Event</h1>
        <p className="text-sm text-text-secondary text-center mb-6">
          {STEPS[step].label}
        </p>

        <StepIndicator current={step} />

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-50 dark:bg-red-950 text-red-600 dark:text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* Step 0: Basics */}
        {step === 0 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <Label htmlFor="title">
                Event Title <span className="text-red-500">*</span>
              </Label>
              <Input
                id="title"
                {...form.register("title")}
                placeholder="e.g. Lagos Tech Summit 2025"
              />
              {form.formState.errors.title && (
                <p className="text-xs text-red-500">
                  {form.formState.errors.title.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="category">
                Category <span className="text-red-500">*</span>
              </Label>
              <select
                id="category"
                {...form.register("category")}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white min-h-[44px]"
              >
                <option value="">Select a category</option>
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              {form.formState.errors.category && (
                <p className="text-xs text-red-500">
                  {form.formState.errors.category.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor="tags">Tags (comma-separated)</Label>
              <Input
                id="tags"
                {...form.register("tags")}
                placeholder="e.g. tech, networking, startup"
              />
            </div>

            <div className="space-y-1">
              <Label>Cover Image</Label>
              <CloudinaryUpload
                preset="nexxar_events"
                onUpload={setCoverImage}
                currentUrl={coverImage}
                aspectRatio="16:9"
              />
            </div>

            <div className="space-y-1">
              <Label>Gallery (up to 5 images)</Label>
              <div className="grid grid-cols-3 gap-2">
                {galleryImages.map((url, idx) => (
                  <div key={idx} className="relative aspect-square">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt={`Gallery ${idx + 1}`}
                      className="w-full h-full object-cover rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setGalleryImages((imgs) =>
                          imgs.filter((_, i) => i !== idx)
                        )
                      }
                      className="absolute top-1 right-1 w-6 h-6 bg-black/70 rounded-full flex items-center justify-center"
                    >
                      <Trash2 className="w-3 h-3 text-white" />
                    </button>
                  </div>
                ))}
                {galleryImages.length < 5 && (
                  <CloudinaryUpload
                    preset="nexxar_events"
                    onUpload={(url) => {
                      if (url) setGalleryImages((imgs) => [...imgs, url]);
                    }}
                    aspectRatio="1:1"
                  />
                )}
              </div>
            </div>
          </div>
        )}

        {/* Step 1: Details */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <Label>Description</Label>
              <RichTextEditor
                value={values.description ?? ""}
                onChange={(html) => form.setValue("description", html)}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="startDate">
                  Start Date &amp; Time <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="startDate"
                  type="datetime-local"
                  {...form.register("startDate")}
                />
                {form.formState.errors.startDate && (
                  <p className="text-xs text-red-500">
                    {form.formState.errors.startDate.message}
                  </p>
                )}
              </div>
              <div className="space-y-1">
                <Label htmlFor="endDate">
                  End Date &amp; Time <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="endDate"
                  type="datetime-local"
                  {...form.register("endDate")}
                />
                {form.formState.errors.endDate && (
                  <p className="text-xs text-red-500">
                    {form.formState.errors.endDate.message}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="timezone">Timezone</Label>
              <select
                id="timezone"
                {...form.register("timezone")}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white min-h-[44px]"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <Label>Venue Type</Label>
              <div className="flex gap-3">
                {(["physical", "online"] as const).map((vt) => (
                  <button
                    key={vt}
                    type="button"
                    onClick={() => form.setValue("venueType", vt)}
                    className={`flex-1 py-2.5 rounded-xl border text-sm font-medium transition-colors
                      ${values.venueType === vt ? "border-black dark:border-white bg-black dark:bg-white text-white dark:text-black" : "border-border bg-background"}`}
                  >
                    {vt === "physical" ? "Physical" : "Online"}
                  </button>
                ))}
              </div>
            </div>

            {values.venueType === "physical" && (
              <div className="space-y-3">
                <div className="space-y-1">
                  <Label htmlFor="venueName">Venue Name</Label>
                  <Input
                    id="venueName"
                    {...form.register("venueName")}
                    placeholder="e.g. Eko Hotel & Suites"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="venueAddress">Address</Label>
                  <Input
                    id="venueAddress"
                    {...form.register("venueAddress")}
                    placeholder="Street address"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="venueCity">City</Label>
                  <Input
                    id="venueCity"
                    {...form.register("venueCity")}
                    placeholder="e.g. Lagos"
                  />
                </div>
              </div>
            )}

            {values.venueType === "online" && (
              <div className="space-y-1">
                <Label htmlFor="onlineLink">Online Link</Label>
                <Input
                  id="onlineLink"
                  type="url"
                  {...form.register("onlineLink")}
                  placeholder="https://zoom.us/j/..."
                />
              </div>
            )}
          </div>
        )}

        {/* Step 2: Tickets */}
        {step === 2 && (
          <div className="space-y-5">
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-semibold">Ticket Types</h2>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  append({
                    name: "",
                    priceNGN: 0,
                    quantity: 100,
                    minPerOrder: 1,
                    maxPerOrder: 10,
                    isHidden: false,
                    isComplementary: false,
                  })
                }
              >
                <Plus className="w-4 h-4 mr-1" /> Add Type
              </Button>
            </div>

            {form.formState.errors.ticketTypes?.message && (
              <p className="text-xs text-red-500">
                {form.formState.errors.ticketTypes.message}
              </p>
            )}

            {fields.map((field, idx) => (
              <div
                key={field.id}
                className="border border-border rounded-2xl p-4 space-y-3 bg-white dark:bg-black"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm font-semibold">
                    Ticket {idx + 1}
                  </p>
                  {fields.length > 1 && (
                    <button
                      type="button"
                      onClick={() => remove(idx)}
                      className="text-text-secondary hover:text-red-500 transition-colors"
                      aria-label="Remove ticket type"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1 col-span-2">
                    <Label>Name *</Label>
                    <Input
                      {...form.register(`ticketTypes.${idx}.name`)}
                      placeholder="e.g. VIP"
                    />
                    {form.formState.errors.ticketTypes?.[idx]?.name && (
                      <p className="text-xs text-red-500">
                        {form.formState.errors.ticketTypes[idx]?.name?.message}
                      </p>
                    )}
                  </div>

                  <div className="space-y-1">
                    <Label>Price (₦)</Label>
                    <Input
                      type="number"
                      min={0}
                      step={100}
                      {...form.register(`ticketTypes.${idx}.priceNGN`, {
                        valueAsNumber: true,
                      })}
                      placeholder="0"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label>Quantity</Label>
                    <Input
                      type="number"
                      min={1}
                      {...form.register(`ticketTypes.${idx}.quantity`, {
                        valueAsNumber: true,
                      })}
                      placeholder="100"
                    />
                  </div>

                  <div className="space-y-1">
                    <Label>Min / Order</Label>
                    <Input
                      type="number"
                      min={1}
                      {...form.register(`ticketTypes.${idx}.minPerOrder`, {
                        valueAsNumber: true,
                      })}
                    />
                  </div>

                  <div className="space-y-1">
                    <Label>Max / Order</Label>
                    <Input
                      type="number"
                      min={1}
                      {...form.register(`ticketTypes.${idx}.maxPerOrder`, {
                        valueAsNumber: true,
                      })}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <Label>Description</Label>
                  <Input
                    {...form.register(`ticketTypes.${idx}.description`)}
                    placeholder="What's included?"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <Label>Sales Start</Label>
                    <Input
                      type="datetime-local"
                      {...form.register(`ticketTypes.${idx}.salesStart`)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Sales End</Label>
                    <Input
                      type="datetime-local"
                      {...form.register(`ticketTypes.${idx}.salesEnd`)}
                    />
                  </div>
                </div>

                <div className="flex items-center gap-4 text-sm">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      {...form.register(`ticketTypes.${idx}.isHidden`)}
                      className="rounded"
                    />
                    Hidden ticket
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      {...form.register(`ticketTypes.${idx}.isComplementary`)}
                      className="rounded"
                    />
                    Complementary
                  </label>
                </div>

                {form.watch(`ticketTypes.${idx}.isHidden`) && (
                  <div className="space-y-1">
                    <Label>Access Code</Label>
                    <Input
                      {...form.register(`ticketTypes.${idx}.accessCode`)}
                      placeholder="Secret code to unlock"
                    />
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Step 3: Settings */}
        {step === 3 && (
          <div className="space-y-5">
            <div className="space-y-1">
              <Label htmlFor="customSlug">Custom URL Slug</Label>
              <Input
                id="customSlug"
                {...form.register("customSlug")}
                placeholder="auto-generated from title"
              />
              <p className="text-xs text-text-secondary">
                nexxar.app/events/your-slug
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="refundPolicy">Refund Policy</Label>
              <textarea
                id="refundPolicy"
                {...form.register("refundPolicy")}
                rows={3}
                placeholder="Describe your refund policy..."
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="maxTicketsPerOrder">Max Tickets / Order</Label>
                <Input
                  id="maxTicketsPerOrder"
                  type="number"
                  min={1}
                  {...form.register("maxTicketsPerOrder", {
                    valueAsNumber: true,
                  })}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="ageRestriction">Age Restriction</Label>
                <Input
                  id="ageRestriction"
                  type="number"
                  min={0}
                  {...form.register("ageRestriction", { valueAsNumber: true })}
                  placeholder="0 = none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Sales Start</Label>
                <Input
                  type="datetime-local"
                  {...form.register("salesStart")}
                />
              </div>
              <div className="space-y-1">
                <Label>Sales End</Label>
                <Input type="datetime-local" {...form.register("salesEnd")} />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Visibility</Label>
              <div className="flex gap-2">
                {(["public", "private", "password"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => form.setValue("visibility", v)}
                    className={`flex-1 py-2 rounded-xl border text-sm font-medium capitalize transition-colors
                      ${values.visibility === v ? "border-black dark:border-white bg-black dark:bg-white text-white dark:text-black" : "border-border bg-background"}`}
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label>Fee Bearer</Label>
              <div className="flex gap-3">
                {(["buyer", "organizer"] as const).map((fb) => (
                  <button
                    key={fb}
                    type="button"
                    onClick={() => form.setValue("feeBearerPolicy", fb)}
                    className={`flex-1 py-2.5 rounded-xl border text-sm font-medium capitalize transition-colors
                      ${values.feeBearerPolicy === fb ? "border-black dark:border-white bg-black dark:bg-white text-white dark:text-black" : "border-border bg-background"}`}
                  >
                    {fb === "buyer" ? "Buyer pays fees" : "I absorb fees"}
                  </button>
                ))}
              </div>
              <p className="text-xs text-text-secondary">
                Platform fee: 20% of ticket price
              </p>
            </div>

            <div className="space-y-1">
              <Label htmlFor="terms">Terms &amp; Conditions</Label>
              <textarea
                id="terms"
                {...form.register("terms")}
                rows={3}
                placeholder="Any additional terms..."
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white resize-none"
              />
            </div>
          </div>
        )}

        {/* Step 4: Review */}
        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-base font-semibold">Review Your Event</h2>

            {/* Preview card */}
            <div className="border border-border rounded-2xl overflow-hidden bg-white dark:bg-black">
              {coverImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={coverImage}
                  alt="Cover"
                  className="w-full aspect-[16/9] object-cover"
                />
              ) : (
                <div className="w-full aspect-[16/9] bg-surface flex items-center justify-center">
                  <span className="text-4xl">🎟️</span>
                </div>
              )}
              <div className="p-4 space-y-2">
                <span className="text-xs bg-surface px-2 py-0.5 rounded-full">
                  {values.category}
                </span>
                <h3 className="text-lg font-bold">{values.title}</h3>
                <p className="text-sm text-text-secondary">
                  {values.startDate
                    ? new Date(values.startDate).toLocaleString("en-NG", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })
                    : "Date TBA"}
                </p>
                <p className="text-sm text-text-secondary">
                  {values.venueType === "physical"
                    ? [values.venueName, values.venueCity]
                      .filter(Boolean)
                      .join(", ") || "Venue TBA"
                    : "Online Event"}
                </p>
              </div>
            </div>

            {/* Ticket summary */}
            <div className="border border-border rounded-2xl p-4 space-y-2 bg-white dark:bg-black">
              <h3 className="text-sm font-semibold">
                Tickets ({values.ticketTypes?.length ?? 0} types)
              </h3>
              {values.ticketTypes?.map((tt, idx) => (
                <div key={idx} className="flex justify-between text-sm">
                  <span>{tt.name || `Ticket ${idx + 1}`}</span>
                  <span>
                    {tt.priceNGN === 0 ? "Free" : `₦${tt.priceNGN?.toLocaleString()}`} ×{" "}
                    {tt.quantity}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                disabled={loading}
                onClick={() => handleSubmit(false)}
              >
                {loading ? "Saving..." : "Save as Draft"}
              </Button>
              <Button
                type="button"
                className="flex-1"
                disabled={loading}
                onClick={() => handleSubmit(true)}
              >
                {loading ? "Publishing..." : "Publish Now"}
              </Button>
            </div>
          </div>
        )}

        {/* Navigation */}
        {step < 4 && (
          <div className="flex gap-3 mt-6">
            {step > 0 && (
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={() => setStep((s) => s - 1)}
              >
                <ChevronLeft className="w-4 h-4 mr-1" /> Back
              </Button>
            )}
            <Button
              type="button"
              className="flex-1"
              onClick={goNext}
            >
              Next <ChevronRight className="w-4 h-4 ml-1" />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
