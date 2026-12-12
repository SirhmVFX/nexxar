import React from "react";
import { cn } from "@/lib/utils";

interface NexxarLogoProps {
  /** Size variant */
  size?: "sm" | "md" | "lg" | "xl";
  /** Whether to show only the N mark or the full wordmark */
  variant?: "mark" | "wordmark";
  /** Additional class names */
  className?: string;
  /** Force a specific colour scheme; defaults to auto (black on light, white on dark) */
  scheme?: "dark" | "light" | "auto";
}

const sizeMap = {
  sm: { mark: 24, text: "text-base" },
  md: { mark: 32, text: "text-xl" },
  lg: { mark: 40, text: "text-2xl" },
  xl: { mark: 56, text: "text-4xl" },
};

/** N-mark SVG — bold geometric N with a crossing diagonal */
function NMark({ size, fill }: { size: number; fill: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Background square */}
      <rect width="40" height="40" rx="10" fill={fill === "#ffffff" ? "#000000" : "#ffffff"} />
      {/* Bold N letterform */}
      <path
        d="M9 31V9h4.5l13.5 15.6V9H31v22h-4.5L13 15.4V31H9z"
        fill={fill}
      />
    </svg>
  );
}

export function NexxarLogo({
  size = "md",
  variant = "wordmark",
  className,
  scheme = "auto",
}: NexxarLogoProps) {
  const { mark, text } = sizeMap[size];

  const fillClass =
    scheme === "dark"
      ? "text-white"
      : scheme === "light"
      ? "text-black"
      : "text-black dark:text-white";

  const svgFill =
    scheme === "dark" ? "#ffffff" : scheme === "light" ? "#000000" : "currentColor";

  if (variant === "mark") {
    return (
      <span
        className={cn("inline-flex items-center", fillClass, className)}
        aria-label="Nexxar"
      >
        <NMark size={mark} fill={scheme === "dark" ? "#ffffff" : "#000000"} />
      </span>
    );
  }

  return (
    <span
      className={cn("inline-flex items-center gap-2", fillClass, className)}
      aria-label="Nexxar"
    >
      <NMark size={mark} fill={scheme === "dark" ? "#ffffff" : scheme === "light" ? "#000000" : "#000000"} />
      <span
        className={cn(
          "font-bold tracking-tight leading-none",
          text,
          scheme === "dark"
            ? "text-white"
            : scheme === "light"
            ? "text-black"
            : "text-black dark:text-white"
        )}
        style={{ fontFamily: "var(--font-geist-sans, ui-sans-serif, system-ui, sans-serif)" }}
      >
        NEXXAR
      </span>
    </span>
  );
}

/** Standalone wordmark-only (no mark icon), for tight spaces */
export function NexxarWordmark({
  size = "md",
  className,
  scheme = "auto",
}: Omit<NexxarLogoProps, "variant">) {
  const { text } = sizeMap[size];
  return (
    <span
      className={cn(
        "font-bold tracking-tight leading-none",
        text,
        scheme === "dark"
          ? "text-white"
          : scheme === "light"
          ? "text-black"
          : "text-black dark:text-white",
        className
      )}
      style={{ fontFamily: "var(--font-geist-sans, ui-sans-serif, system-ui, sans-serif)" }}
      aria-label="Nexxar"
    >
      NEXXAR
    </span>
  );
}
