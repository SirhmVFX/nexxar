"use client";

import { useRouter, usePathname } from "next/navigation";
import { useState } from "react";
import { SlidersHorizontal, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

interface SearchFiltersProps {
  categories: string[];
  currentCategory?: string;
  currentCity?: string;
  currentFree?: boolean;
  currentQ?: string;
}

export function SearchFilters({
  categories,
  currentCategory,
  currentCity,
  currentFree,
  currentQ,
}: SearchFiltersProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [category, setCategory] = useState(currentCategory ?? "");
  const [city, setCity] = useState(currentCity ?? "");
  const [free, setFree] = useState(currentFree ?? false);

  const activeFilterCount = [currentCategory, currentCity, currentFree].filter(
    Boolean
  ).length;

  function applyFilters() {
    const params = new URLSearchParams();
    if (currentQ) params.set("q", currentQ);
    if (category) params.set("category", category);
    if (city) params.set("city", city);
    if (free) params.set("free", "1");
    router.push(`${pathname}?${params.toString()}`);
    setOpen(false);
  }

  function clearFilters() {
    setCategory("");
    setCity("");
    setFree(false);
    const params = new URLSearchParams();
    if (currentQ) params.set("q", currentQ);
    router.push(`${pathname}?${params.toString()}`);
    setOpen(false);
  }

  return (
    <>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setOpen(true)}
          className="relative"
        >
          <SlidersHorizontal className="w-4 h-4 mr-2" />
          Filters
          {activeFilterCount > 0 && (
            <span className="absolute -top-1 -right-1 w-4 h-4 bg-black dark:bg-white text-white dark:text-black text-xs rounded-full flex items-center justify-center">
              {activeFilterCount}
            </span>
          )}
        </Button>

        {/* Active filter chips */}
        <div className="flex gap-2 overflow-x-auto scrollbar-none">
          {currentCategory && (
            <FilterChip
              label={currentCategory}
              onRemove={() => {
                setCategory("");
                const p = new URLSearchParams();
                if (currentQ) p.set("q", currentQ);
                if (currentCity) p.set("city", currentCity);
                if (currentFree) p.set("free", "1");
                router.push(`${pathname}?${p.toString()}`);
              }}
            />
          )}
          {currentCity && (
            <FilterChip
              label={currentCity}
              onRemove={() => {
                setCity("");
                const p = new URLSearchParams();
                if (currentQ) p.set("q", currentQ);
                if (currentCategory) p.set("category", currentCategory);
                if (currentFree) p.set("free", "1");
                router.push(`${pathname}?${p.toString()}`);
              }}
            />
          )}
          {currentFree && (
            <FilterChip
              label="Free"
              onRemove={() => {
                setFree(false);
                const p = new URLSearchParams();
                if (currentQ) p.set("q", currentQ);
                if (currentCategory) p.set("category", currentCategory);
                if (currentCity) p.set("city", currentCity);
                router.push(`${pathname}?${p.toString()}`);
              }}
            />
          )}
        </div>
      </div>

      {/* Filter sheet */}
      {open && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div
            className="absolute inset-0 bg-black/50"
            onClick={() => setOpen(false)}
          />
          <div className="relative bg-white dark:bg-black rounded-t-3xl sm:rounded-3xl w-full sm:max-w-md p-6 space-y-5 max-h-[85dvh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">Filters</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-surface"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full rounded-xl border border-border bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white min-h-[44px]"
              >
                <option value="">All categories</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-sm font-medium">City</label>
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                placeholder="e.g. Lagos"
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={free}
                onClick={() => setFree((f) => !f)}
                className={`relative inline-flex h-6 w-11 rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-black dark:focus:ring-white
                  ${free ? "bg-black dark:bg-white" : "bg-border"}`}
              >
                <span
                  className={`inline-block w-4 h-4 bg-white dark:bg-black rounded-full shadow transform transition-transform top-1 absolute
                    ${free ? "translate-x-6" : "translate-x-1"}`}
                />
              </button>
              <span className="text-sm font-medium">Free events only</span>
            </div>

            <div className="flex gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={clearFilters}
              >
                Clear all
              </Button>
              <Button type="button" className="flex-1" onClick={applyFilters}>
                Apply
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function FilterChip({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-1 bg-black dark:bg-white text-white dark:text-black text-xs font-medium px-2.5 py-1 rounded-full shrink-0">
      {label}
      <button
        type="button"
        onClick={onRemove}
        className="hover:opacity-70"
        aria-label={`Remove ${label} filter`}
      >
        <X className="w-3 h-3" />
      </button>
    </span>
  );
}
