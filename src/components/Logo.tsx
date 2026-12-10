import Image from "next/image";
import { cn } from "@/lib/utils";
import iconSrc from "@/logo/fiveplate-icon.png";
import markLight from "@/logo/fiveplate-mark-light.png";
import markDark from "@/logo/fiveplate-mark-dark.png";

/*
 * Brand mark. The plate orbited by five nodes — one per agent.
 *
 * `variant="icon"`  → the pulse-gradient tile with onPulse strokes; carries its
 *                     own background, safe on any surface (nav bars, dark slabs).
 * `variant="theme"` → swaps the porcelain mark in light mode for the graphite
 *                     mark in dark mode via CSS, so it always sits naturally
 *                     on the page background.
 */
export function Logo({
  size = 32,
  variant = "icon",
  className,
}: {
  size?: number;
  variant?: "icon" | "theme";
  className?: string;
}) {
  const rounded = size >= 48 ? "rounded-2xl" : "rounded-lg";
  if (variant === "icon") {
    return (
      <Image
        src={iconSrc}
        alt="fiveplate"
        width={size}
        height={size}
        className={cn(rounded, className)}
        priority
      />
    );
  }
  return (
    <span className={cn("relative inline-block", className)} style={{ width: size, height: size }}>
      <Image src={markLight} alt="fiveplate" width={size} height={size} className={cn(rounded, "dark:hidden")} priority />
      <Image src={markDark} alt="" aria-hidden width={size} height={size} className={cn(rounded, "hidden dark:block absolute inset-0")} priority />
    </span>
  );
}
