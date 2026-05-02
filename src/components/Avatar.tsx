import { cn } from "@/lib/utils";

type Size = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_CLASSES: Record<Size, string> = {
  xs: "w-7 h-7 text-[11px]",
  sm: "w-9 h-9 text-sm",
  md: "w-10 h-10 text-sm",
  lg: "w-16 h-16 text-2xl",
  xl: "w-20 h-20 text-3xl",
};

export function Avatar({
  url,
  name,
  size = "md",
  className,
  rounded = "full",
}: {
  url?: string | null;
  name: string;
  size?: Size;
  className?: string;
  rounded?: "full" | "2xl";
}) {
  const initial = (name?.[0] || "?").toUpperCase();
  return (
    <div
      className={cn(
        "shrink-0 grid place-items-center overflow-hidden bg-amber-light text-amber font-semibold",
        rounded === "full" ? "rounded-full" : "rounded-2xl",
        SIZE_CLASSES[size],
        className,
      )}
    >
      {url ? (
        <img
          src={url}
          alt={name}
          className="w-full h-full object-cover"
          referrerPolicy="no-referrer"
          onError={(e) => {
            // If the remote avatar fails (e.g. Google revoked the URL), fall back to initials.
            const t = e.currentTarget;
            t.style.display = "none";
            const parent = t.parentElement;
            if (parent && !parent.querySelector("[data-fallback]")) {
              const span = document.createElement("span");
              span.dataset.fallback = "true";
              span.textContent = initial;
              parent.appendChild(span);
            }
          }}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}
