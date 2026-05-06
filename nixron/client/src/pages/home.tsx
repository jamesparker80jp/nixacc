import { useState, useMemo, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, Link, useSearch } from "wouter";
import { Search, X } from "lucide-react";
import ToolCard from "@/components/tool-card";
import ToolCardSkeleton from "@/components/tool-card-skeleton";
import CategoryFilter from "@/components/category-filter";
import PricingFilter from "@/components/pricing-filter";
import SearchBar from "@/components/search-bar";
import SortSelect, { type SortOption } from "@/components/sort-select";
import { useSEO } from "@/hooks/use-seo";
import { useLocale } from "@/hooks/use-locale";
import { getUIStrings } from "@/lib/ui-translations";
import type { ToolWithCategory, Category } from "@shared/schema";
import NotFound from "@/pages/not-found";
import { isSupportedLocale } from "@/hooks/use-locale";

export default function Home() {
  const params = useParams<{ locale?: string }>();

  if (params.locale && !isSupportedLocale(params.locale)) {
    return <NotFound />;
  }

  const { locale, localePath } = useLocale(params);
  const t = getUIStrings(locale);
  const searchString = useSearch();
  const isInitialMount = useRef(true);

  const initParams = useMemo(() => new URLSearchParams(searchString), []);

  const TOOLS_PER_PAGE = 32;
  const [search, setSearch] = useState(() => initParams.get("q") ?? "");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(() => initParams.get("category"));
  const [selectedTag, setSelectedTag] = useState<string | null>(() => initParams.get("tag"));
  const [selectedPricing, setSelectedPricing] = useState<string | null>(() => initParams.get("pricing"));
  const [visibleCount, setVisibleCount] = useState(TOOLS_PER_PAGE);
  const validSorts: SortOption[] = ["newest", "most-upvoted", "name-asc", "name-desc"];
  const [sort, setSort] = useState<SortOption>(() => {
    const s = initParams.get("sort") as SortOption;
    return s && validSorts.includes(s) ? s : "newest";
  });

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    const p = new URLSearchParams();
    if (selectedCategory) p.set("category", selectedCategory);
    if (selectedTag) p.set("tag", selectedTag);
    if (selectedPricing) p.set("pricing", selectedPricing);
    if (sort && sort !== "newest") p.set("sort", sort);
    if (search.trim()) p.set("q", search.trim());
    const qs = p.toString();
    const base = localePath || "/";
    const target = qs ? `${base}?${qs}` : base;
    window.history.replaceState(null, "", target);
  }, [selectedCategory, selectedTag, selectedPricing, sort, search, localePath]);

  useEffect(() => {
    setVisibleCount(TOOLS_PER_PAGE);
  }, [search, selectedCategory, selectedTag, selectedPricing, sort]);

  const homeJsonLd = useMemo(() => {
    const base = typeof window !== "undefined" ? window.location.origin : "";
    return {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebSite",
          "name": "Nixron",
          "url": base,
          "description": t.heroSubtitle,
          "potentialAction": {
            "@type": "SearchAction",
            "target": `${base}${localePath}/?q={search_term_string}`,
            "query-input": "required name=search_term_string",
          },
        },
        {
          "@type": "Organization",
          "name": "Nixron",
          "url": base,
        },
      ],
    };
  }, [localePath, t]);

  useSEO({
    title: `Nixron - ${t.discoverBestAITools}`,
    description: `Nixron ${t.heroSubtitle}`,
    canonical: localePath || "/",
    jsonLd: homeJsonLd,
  });

  const { data: tools, isLoading: toolsLoading } = useQuery<ToolWithCategory[]>({
    queryKey: ["/api/tools"],
  });

  const { data: categories, isLoading: categoriesLoading } = useQuery<Category[]>({
    queryKey: ["/api/categories", locale],
    queryFn: async () => {
      const url = locale ? `/api/categories?locale=${locale}` : "/api/categories";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch categories");
      return res.json();
    },
  });

  const { data: allTags } = useQuery<{ name: string; slug: string; count: number }[]>({
    queryKey: ["/api/tags", locale],
    queryFn: async () => {
      const url = locale ? `/api/tags?locale=${locale}` : "/api/tags";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch tags");
      return res.json();
    },
  });

  const handleCategorySelect = (slug: string | null) => {
    setSelectedCategory(slug);
    setSelectedTag(null);
  };

  const relatedTags = useMemo(() => {
    if (!selectedCategory || !tools) return [];
    const categoryTools = tools.filter((tl) => tl.category?.slug === selectedCategory);
    const translatedNameLookup = new Map((allTags ?? []).map((t) => [t.slug, t.name]));
    const tagMap = new Map<string, { name: string; slug: string; count: number }>();
    for (const tool of categoryTools) {
      if (tool.specificCategories) {
        for (const tag of tool.specificCategories) {
          const slug = tag.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").trim();
          if (!tagMap.has(slug)) {
            tagMap.set(slug, { name: translatedNameLookup.get(slug) || tag, slug, count: 0 });
          }
          tagMap.get(slug)!.count++;
        }
      }
    }
    return Array.from(tagMap.values())
      .sort((a, b) => b.count - a.count);
  }, [selectedCategory, tools, allTags]);


  const filtered = useMemo(() => {
    if (!tools) return [];
    let result = [...tools];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (tl) =>
          tl.name.toLowerCase().includes(q) ||
          tl.tagline.toLowerCase().includes(q) ||
          tl.description.toLowerCase().includes(q)
      );
    }

    if (selectedCategory) {
      result = result.filter((tl) => tl.category?.slug === selectedCategory);
    }

    if (selectedTag) {
      result = result.filter((tl) =>
        tl.specificCategories?.some((t) => {
          const slug = t.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").trim();
          return slug === selectedTag;
        })
      );
    }

    if (selectedPricing) {
      result = result.filter((tl) => tl.pricingType === selectedPricing);
    }

    switch (sort) {
      case "newest":
        result.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
        break;
      case "most-upvoted":
        result.sort((a, b) => b.upvotes - a.upvotes);
        break;
      case "name-asc":
        result.sort((a, b) => a.name.localeCompare(b.name));
        break;
      case "name-desc":
        result.sort((a, b) => b.name.localeCompare(a.name));
        break;
    }

    return result;
  }, [tools, search, selectedCategory, selectedTag, selectedPricing, sort]);

  return (
    <main className="min-h-screen">
      <section className="relative overflow-hidden bg-gradient-to-b from-primary/[0.04] via-background to-background pt-12 sm:pt-16 pb-10 sm:pb-14" data-testid="hero-section">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,hsl(var(--primary)/0.08),transparent_70%)] pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 text-center">
          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-bold mb-4 sm:mb-5 tracking-tight text-foreground leading-[1.1]">
            {t.discoverBestAITools}
          </h1>
          <p className="text-muted-foreground text-sm sm:text-base md:text-lg max-w-2xl mx-auto mb-8 sm:mb-10 leading-relaxed">
            <span className="text-primary font-semibold">Nixron</span> {t.heroSubtitle}
          </p>
          <div className="flex justify-center">
            <SearchBar value={search} onChange={setSearch} placeholder={t.searchPlaceholder} />
          </div>
        </div>
      </section>

      <section className="border-y border-border/40 bg-muted/20" data-testid="filters-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5">
          <div className="space-y-4">
            {!categoriesLoading && categories && (
              <CategoryFilter
                categories={categories}
                selectedCategory={selectedCategory}
                onSelect={handleCategorySelect}
                tools={tools ?? []}
              />
            )}
            {selectedCategory && relatedTags.length > 0 && (
              <div className="border-t border-border/30 pt-3" data-testid="tag-drill-down">
                <div className="flex flex-wrap gap-2">
                  {relatedTags.map((tag) => (
                    <button
                      key={tag.slug}
                      onClick={() => setSelectedTag(selectedTag === tag.slug ? null : tag.slug)}
                      className={`inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-full border transition-colors ${
                        selectedTag === tag.slug
                          ? "bg-primary text-primary-foreground border-primary"
                          : "border-border/60 bg-card hover:bg-muted text-foreground"
                      }`}
                      data-testid={`button-tag-filter-${tag.slug}`}
                    >
                      {tag.name}
                      <span className={`text-xs ${selectedTag === tag.slug ? "text-primary-foreground/70" : "text-muted-foreground"}`}>({tag.count})</span>
                      {selectedTag === tag.slug && <X className="w-3 h-3 ml-0.5" />}
                    </button>
                  ))}
                </div>
              </div>
            )}
            <div className="border-t border-border/30 pt-3">
              <PricingFilter selectedPricing={selectedPricing} onSelect={setSelectedPricing} t={t} />
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
        <div className="flex items-center justify-between mb-5">
          <p className="text-xs sm:text-sm text-muted-foreground tracking-wide" data-testid="text-tool-count">
            {t.showing} <span className="font-semibold text-foreground">{filtered.length}</span>{" "}
            {t.of} <span className="font-semibold text-foreground">{tools?.length ?? 0}</span> {t.totalTools}
          </p>
          <SortSelect value={sort} onChange={setSort} t={t} />
        </div>

        {toolsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {Array.from({ length: 8 }).map((_, i) => (
              <ToolCardSkeleton key={i} />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center py-24" data-testid="empty-state">
            <div className="w-16 h-16 rounded-2xl bg-muted/60 flex items-center justify-center mx-auto mb-5">
              <Search className="w-7 h-7 text-muted-foreground/50" />
            </div>
            <h3 className="text-lg font-semibold mb-2">{t.noToolsFound}</h3>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              {t.tryAdjusting}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-5" data-testid="tools-grid">
              {filtered.slice(0, visibleCount).map((tool) => (
                <ToolCard key={tool.id} tool={tool} locale={locale} />
              ))}
            </div>
            {visibleCount < filtered.length && (
              <div className="flex justify-center mt-10">
                <button
                  type="button"
                  className="px-8 py-3 rounded-lg border border-border bg-card text-sm font-medium text-foreground hover:bg-muted transition-colors shadow-sm"
                  onClick={() => setVisibleCount((c) => c + TOOLS_PER_PAGE)}
                  data-testid="load-more-button"
                >
                  Load More Tools ({filtered.length - visibleCount} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
