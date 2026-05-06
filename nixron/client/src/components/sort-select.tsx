import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { UIStrings } from "@/lib/ui-translations";

export type SortOption = "newest" | "most-upvoted" | "name-asc" | "name-desc";

interface SortSelectProps {
  value: SortOption;
  onChange: (value: SortOption) => void;
  t?: UIStrings;
}

export default function SortSelect({ value, onChange, t }: SortSelectProps) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as SortOption)}>
      <SelectTrigger className="w-[200px] bg-card border-border/60 text-sm h-11 rounded-xl shadow-sm" data-testid="select-sort">
        <SelectValue placeholder={t?.sortBy ?? "Sort by..."} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="newest" data-testid="option-sort-newest">{t?.newestFirst ?? "Newest First"}</SelectItem>
        <SelectItem value="most-upvoted" data-testid="option-sort-upvoted">{t?.mostUpvoted ?? "Most Upvoted"}</SelectItem>
        <SelectItem value="name-asc" data-testid="option-sort-name-asc">{t?.nameAZ ?? "Name (A-Z)"}</SelectItem>
        <SelectItem value="name-desc" data-testid="option-sort-name-desc">{t?.nameZA ?? "Name (Z-A)"}</SelectItem>
      </SelectContent>
    </Select>
  );
}
