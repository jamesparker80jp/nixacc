import type { UIStrings } from "@/lib/ui-translations";

interface PricingFilterProps {
  selectedPricing: string | null;
  onSelect: (pricing: string | null) => void;
  t?: UIStrings;
}

export default function PricingFilter({ selectedPricing, onSelect, t }: PricingFilterProps) {
  const options = [
    { value: "free", label: t?.free ?? "Free" },
    { value: "freemium", label: t?.freemium ?? "Freemium" },
    { value: "paid", label: t?.paid ?? "Paid" },
    { value: "open-source", label: t?.openSource ?? "Open Source" },
  ];

  return (
    <div className="flex flex-wrap gap-x-8 gap-y-1" data-testid="pricing-filter">
      {options.map((option) => {
        const isSelected = selectedPricing === option.value;
        return (
          <label
            key={option.value}
            className="flex items-center gap-2.5 cursor-pointer py-1.5 group"
            onClick={() => onSelect(isSelected ? null : option.value)}
            data-testid={`filter-pricing-${option.value}`}
          >
            <span
              className={`w-4 h-4 rounded border flex-shrink-0 flex items-center justify-center transition-colors ${
                isSelected
                  ? "bg-primary border-primary"
                  : "border-muted-foreground/40 group-hover:border-muted-foreground"
              }`}
            >
              {isSelected && (
                <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                  <path d="M2.5 6L5 8.5L9.5 3.5" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              )}
            </span>
            <span className={`text-sm transition-colors ${
              isSelected ? "text-foreground font-medium" : "text-muted-foreground group-hover:text-foreground"
            }`}>
              {option.label}
            </span>
          </label>
        );
      })}
    </div>
  );
}
