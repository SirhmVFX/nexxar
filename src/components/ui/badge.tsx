import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default:
          "bg-black text-white dark:bg-white dark:text-black",
        outline:
          "border border-[#e5e5e5] dark:border-[#262626] text-black dark:text-white",
        secondary:
          "bg-[#f5f5f5] dark:bg-[#0a0a0a] text-[#6b6b6b] dark:text-[#a3a3a3]",
        valid: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
        invalid: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
        attention: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
