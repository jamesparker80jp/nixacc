import { useMemo } from "react";
import { X } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import type { Category, ToolWithCategory } from "@shared/schema";

interface CategoryFilterProps {
  categories: Category[];
  selectedCategory: string | null;
  onSelect: (slug: string | null) => void;
  tools: ToolWithCategory[];
}

export default function CategoryFilter({ categories, selectedCategory, onSelect, tools }: CategoryFilterProps) {
  const countMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const tool of tools) {
      const slug = tool.category?.slug;
      if (slug) {
        map[slug] = (map[slug] || 0) + 1;
      }
    }
    return map;
  }, [tools]);

  return (
    <div data-testid="category-filter">
      <AnimatePresence mode="wait">
        {selectedCategory ? (
          <motion.div
            key="selected"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
          >
            <button
              type="button"
              className="inline-flex items-center gap-2 text-sm font-semibold text-primary bg-primary/8 border border-primary/20 rounded-lg px-4 py-2 transition-all hover:bg-primary/12 hover:border-primary/30 shadow-sm"
              onClick={() => onSelect(null)}
              data-testid="filter-category-clear"
            >
              {categories.find((c) => c.slug === selectedCategory)?.name ?? selectedCategory}
              <span className="text-primary/50 text-xs font-normal">{countMap[selectedCategory] || 0}</span>
              <X className="w-3.5 h-3.5 opacity-60" />
            </button>
          </motion.div>
        ) : (
          <motion.div
            key="grid"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-x-4 gap-y-0"
          >
            {categories.map((cat) => {
              const count = countMap[cat.slug] || 0;
              return (
                <motion.button
                  key={cat.id}
                  type="button"
                  className="flex items-baseline gap-1 text-left text-[15px] leading-tight py-[5px] text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap overflow-hidden"
                  onClick={() => onSelect(cat.slug)}
                  whileHover={{ x: 2 }}
                  transition={{ duration: 0.15 }}
                  data-testid={`filter-category-${cat.slug}`}
                >
                  <span className="truncate">{cat.name}</span>
                  {count > 0 && <span className="text-[15px] text-muted-foreground/60 flex-shrink-0">({count})</span>}
                </motion.button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
