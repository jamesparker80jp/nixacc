import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export default function SearchBar({ value, onChange, placeholder = "Search AI tools..." }: SearchBarProps) {
  return (
    <div className="relative max-w-2xl w-full group" data-testid="search-bar">
      <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-muted-foreground/70 pointer-events-none transition-colors group-focus-within:text-primary" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="pl-11 pr-10 bg-card border-border/80 h-12 text-sm rounded-2xl shadow-md focus:shadow-lg focus:border-primary/40 transition-all duration-200"
        data-testid="input-search"
      />
      {value && (
        <button
          onClick={() => onChange("")}
          className="absolute right-4 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors p-0.5 rounded-full hover:bg-muted"
          data-testid="button-clear-search"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
