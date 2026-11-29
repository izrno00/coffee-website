import { centsToFreeShipping, formatCents, toCents } from "@/lib/pricing";
import { CheckIcon } from "@/components/ui/icons";

type FreeShippingProgressProps = {
  subtotalCents: number;
  threshold: number;
};

/** "$12.00 away from free shipping" with a progress bar (PRD 3.3, UI-rules A9). */
export function FreeShippingProgress({ subtotalCents, threshold }: FreeShippingProgressProps) {
  const remaining = centsToFreeShipping(subtotalCents, threshold);
  const percent = Math.min(100, (subtotalCents / toCents(threshold)) * 100);

  return (
    <div>
      <p className="flex items-center gap-2 text-small">
        {remaining > 0 ? (
          <span>
            You&apos;re <strong className="font-semibold tabular-nums">{formatCents(remaining)}</strong>{" "}
            away from free shipping
          </span>
        ) : (
          <>
            <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent text-on-inverse">
              <CheckIcon className="size-3.5" />
            </span>
            <span className="font-semibold">Your order ships free</span>
          </>
        )}
      </p>
      <div aria-hidden="true" className="mt-3 h-2 overflow-hidden rounded-full bg-background">
        <div
          className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
