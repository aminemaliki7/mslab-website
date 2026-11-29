import Link from "next/link";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

/**
 * Back-office buttons (ADR-029). Same API as components/ui/button.tsx so admin screens swap the
 * import only, but a work-tool look: sentence case, 6 px radius, compact height on desktop and
 * 44 px touch targets on touch screens (WCAG 2.5.5). No scale animation.
 */
type Variant = "primary" | "secondary" | "accent" | "ghost" | "danger" | "inverse" | "inverseGhost";
type Size = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] text-center font-medium sm:whitespace-nowrap " +
  "transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-offset-2";

const variants: Record<Variant, string> = {
  /** The one action that matters on the screen. */
  primary: "bg-primary text-on-primary hover:bg-primary-hover shadow-[0_1px_0_rgb(16_24_40/0.06)]",
  secondary: "border border-line-strong bg-bg text-fg hover:bg-surface",
  accent: "bg-accent-soft text-accent hover:bg-accent-soft/70",
  ghost: "text-fg hover:bg-surface-strong",
  danger: "border border-danger/30 bg-bg text-danger hover:bg-danger-soft",
  inverse: "border border-white/40 text-white hover:bg-white/10",
  inverseGhost: "text-white hover:bg-white/10",
};

const sizes: Record<Size, string> = {
  sm: "min-h-8 px-3 text-[0.8125rem] pointer-coarse:min-h-11",
  md: "min-h-9 px-3.5 text-sm pointer-coarse:min-h-11",
  lg: "min-h-11 px-5 text-sm",
};

export function buttonClasses(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

type ButtonProps = ComponentProps<"button"> & { variant?: Variant; size?: Size };
type ButtonLinkProps = ComponentProps<typeof Link> & { variant?: Variant; size?: Size };

export function Button({ variant, size, className, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={buttonClasses(variant, size, className)} {...props} />;
}

export function ButtonLink({ variant, size, className, ...props }: ButtonLinkProps) {
  return <Link className={buttonClasses(variant, size, className)} {...props} />;
}
