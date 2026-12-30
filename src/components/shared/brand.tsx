import { cn } from "@/lib/utils";

export const Gem = ({ className }: { className?: string }) => (
  <svg viewBox="0 0 32 32" aria-hidden className={cn("size-8", className)} fill="none" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round">
    <path d="M9.5 7h13l5.5 7.2L16 27 4 14.2zM4 14.2h24M11.5 14.2 16 27l4.5-12.8M9.5 7l2 7.2L16 7l4.5 7.2 2-7.2" />
  </svg>
);
export function Logo({ name = "Chandni Jewellers", logo, tagline = true, className }: { name?: string; logo?: string; tagline?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {logo ? <img src={logo} alt="" className="size-9 rounded object-contain" /> : <Gem className="text-gold" />}
      <span className="min-w-0">
        <span className="block truncate font-display text-[15.5px] uppercase leading-tight tracking-[.03em]">{name}</span>
        {tagline && <span className="block text-[11px] leading-tight text-muted">Jewellery Business Management</span>}
      </span>
    </span>
  );
}
