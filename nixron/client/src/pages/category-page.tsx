import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { ChevronRight, Trophy, ExternalLink, Check, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import ToolCard from "@/components/tool-card";
import ToolCardSkeleton from "@/components/tool-card-skeleton";
import SearchBar from "@/components/search-bar";
import SortSelect, { type SortOption } from "@/components/sort-select";
import PricingFilter from "@/components/pricing-filter";
import { useSEO } from "@/hooks/use-seo";
import { useLocale, SUPPORTED_LOCALES, LOCALE_META } from "@/hooks/use-locale";
import { getUIStrings } from "@/lib/ui-translations";
import { getPricingColor, formatPricingLabel } from "@/lib/pricing-utils";
import { apiRequest, queryClient } from "@/lib/queryClient";
import type { ToolWithCategory, Category } from "@shared/schema";

export default function CategoryPage() {
  const params = useParams<{ slug: string; locale?: string }>();
  const { locale, isLocalized } = useLocale(params);
  const t = getUIStrings(locale);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortOption>("newest");
  const [selectedPricing, setSelectedPricing] = useState<string | null>(null);

  const { data: category, isLoading: catLoading } = useQuery<Category>({
    queryKey: ["/api/categories", params.slug, locale],
    queryFn: async () => {
      const url = isLocalized
        ? `/api/categories/${params.slug}?locale=${locale}`
        : `/api/categories/${params.slug}`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch category");
      return res.json();
    },
  });

  const { data: tools, isLoading: toolsLoading } = useQuery<ToolWithCategory[]>({
    queryKey: ["/api/categories", params.slug, "tools", locale],
    queryFn: async () => {
      const url = isLocalized
        ? `/api/categories/${params.slug}/tools?locale=${locale}`
        : `/api/categories/${params.slug}/tools`;
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch tools");
      return res.json();
    },
  });

  const localePath = isLocalized && locale ? `/${LOCALE_META[locale].urlSlug}` : "";

  const jsonLd = useMemo(() => {
    if (!category) return undefined;
    const base = window.location.origin;
    return {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "name": `${category.name} ${t.tools}`,
          "description": category.description,
          "url": `${base}${localePath}/category/${category.slug}`,
          "isPartOf": { "@type": "WebSite", "name": "Nixron", "url": base },
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": t.home, "item": `${base}${localePath}/` },
            { "@type": "ListItem", "position": 2, "name": t.categories, "item": `${base}${localePath}/categories` },
            { "@type": "ListItem", "position": 3, "name": category.name, "item": `${base}${localePath}/category/${category.slug}` },
          ],
        },
        ...(tools ? [{
          "@type": "ItemList",
          "name": `${t.best} ${category.name} ${t.tools}`,
          "numberOfItems": tools.length,
          "itemListElement": tools.slice(0, 10).map((tl, i) => ({
            "@type": "ListItem",
            "position": i + 1,
            "name": tl.name,
            "url": `${base}${localePath}/tools/${tl.slug}`,
          })),
        }] : []),
      ],
    };
  }, [category, tools, t, localePath]);

  const hreflangLinks = useMemo(() => {
    if (!category) return undefined;
    const links = [
      { hreflang: "x-default", href: `/category/${category.slug}` },
      { hreflang: "en", href: `/category/${category.slug}` },
      ...SUPPORTED_LOCALES.map((loc) => ({
        hreflang: LOCALE_META[loc].hreflang,
        href: `/${LOCALE_META[loc].urlSlug}/category/${category.slug}`,
      })),
    ];
    return links;
  }, [category]);

  useSEO({
    title: category ? (category.metaTitle || `${category.name} ${t.tools} ${new Date().getFullYear()} | Nixron`) : t.categories,
    description: category?.metaDescription || category?.description || undefined,
    canonical: category ? `${localePath}/category/${category.slug}` : undefined,
    jsonLd,
    hreflangLinks,
  });

  const topTools = useMemo(() => {
    if (!tools) return [];
    return [...tools]
      .filter((tl) => tl.status !== "waitlist" && tl.status !== "research")
      .sort((a, b) => b.upvotes - a.upvotes)
      .slice(0, 3);
  }, [tools]);

  const filtered = useMemo(() => {
    if (!tools) return [];
    let result = [...tools];

    if (search.trim()) {
      const q = search.toLowerCase();
      result = result.filter(
        (tl) =>
          tl.name.toLowerCase().includes(q) ||
          tl.tagline.toLowerCase().includes(q)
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
  }, [tools, search, selectedPricing, sort]);

  const upvoteMutation = useMutation({
    mutationFn: async (toolId: number) => {
      const res = await apiRequest("POST", `/api/tools/${toolId}/upvote`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: ["/api/categories", params.slug, "tools", locale],
      });
    },
  });

  const isLoading = catLoading || toolsLoading;

  const toolLinkPrefix = isLocalized && locale ? `/${LOCALE_META[locale].urlSlug}/tools` : "/tools";

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8" itemScope itemType="https://schema.org/CollectionPage">
      <meta itemProp="url" content={typeof window !== "undefined" ? `${window.location.origin}/category/${category?.slug || ""}` : ""} />
      <nav aria-label="Breadcrumb" className="mb-4 sm:mb-6" data-testid="nav-breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm text-muted-foreground" itemScope itemType="https://schema.org/BreadcrumbList">
          <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
            <Link href={`${localePath}/`} className="hover:text-foreground transition-colors" itemProp="item" data-testid="breadcrumb-home"><span itemProp="name">{t.home}</span></Link>
            <meta itemProp="position" content="1" />
          </li>
          <li><ChevronRight className="w-3.5 h-3.5" /></li>
          <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
            <Link href={`${localePath}/categories`} className="hover:text-foreground transition-colors" itemProp="item" data-testid="breadcrumb-categories"><span itemProp="name">{t.categories}</span></Link>
            <meta itemProp="position" content="2" />
          </li>
          <li><ChevronRight className="w-3.5 h-3.5" /></li>
          <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
            <span className="text-foreground font-medium" aria-current="page" itemProp="name" data-testid="breadcrumb-current">
              {category?.name || t.categories}
            </span>
            <meta itemProp="position" content="3" />
          </li>
        </ol>
      </nav>

      {catLoading ? (
        <header className="mb-8">
          <div className="h-8 w-48 bg-muted rounded-lg animate-pulse mb-2" />
          <div className="h-4 w-96 bg-muted rounded-lg animate-pulse" />
        </header>
      ) : category ? (
        <header className="mb-8" data-testid="category-header">
          <h1 className="text-2xl md:text-3xl font-bold mb-2 p-name" itemProp="name" data-testid="text-category-title">
            {category.name} {t.tools} {new Date().getFullYear()}
          </h1>
          {category.description && (
            <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed p-summary" itemProp="description" data-testid="text-category-description">
              {category.description}
            </p>
          )}
        </header>
      ) : (
        <header className="mb-8">
          <h1 className="text-2xl font-bold">{t.categoryNotFound}</h1>
        </header>
      )}


      {!isLoading && topTools.length >= 2 && (
        <section className="mb-8 sm:mb-10" aria-label={t.topPicksAtAGlance} data-testid="section-top-picks">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            {t.topPicksAtAGlance}
          </h2>

          <div className="sm:hidden space-y-3" data-testid="top-picks-mobile">
            {topTools.map((tool) => (
              <div key={tool.id} className="rounded-xl border border-border/60 bg-card p-4 shadow-sm" data-testid={`card-top-pick-${tool.slug}`}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="min-w-0 flex-1">
                    <Link href={`${toolLinkPrefix}/${tool.slug}`} className="font-semibold text-sm text-foreground hover:text-primary transition-colors" data-testid={`link-top-pick-${tool.slug}`}>
                      {tool.name}
                    </Link>
                    <p className="text-xs text-muted-foreground mt-0.5">{tool.tagline}</p>
                  </div>
                  <a
                    href={tool.websiteUrl}
                    target="_blank"
                    rel="nofollow noopener noreferrer"
                    data-testid={`link-view-${tool.slug}`}
                  >
                    <Badge variant="outline" className="cursor-pointer text-xs gap-1 hover:bg-muted transition-colors shrink-0">
                      {t.view} <ExternalLink className="w-3 h-3" />
                    </Badge>
                  </a>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge className={`border ${getPricingColor(tool.pricingType)} no-default-active-elevate text-xs`}>
                    {formatPricingLabel(tool.pricingType)}
                  </Badge>
                  <span className="text-muted-foreground">·</span>
                  <button
                    onClick={() => upvoteMutation.mutate(tool.id)}
                    disabled={upvoteMutation.isPending}
                    className="flex items-center gap-1 text-muted-foreground hover:text-primary transition-colors disabled:opacity-50"
                    data-testid={`button-upvote-mobile-${tool.slug}`}
                  >▲ {tool.upvotes.toLocaleString()}</button>
                  <span className="text-muted-foreground">·</span>
                  {tool.hasFreeTrialOption ? (
                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><Check className="w-3.5 h-3.5" /> {t.freeTrialAvailable}</span>
                  ) : (
                    <span className="flex items-center gap-1 text-muted-foreground"><X className="w-3.5 h-3.5" /> {t.noFreeTrial}</span>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="hidden sm:block overflow-x-auto rounded-xl border border-border/60 bg-card shadow-sm">
            <table className="w-full text-sm" data-testid="table-top-picks">
              <thead>
                <tr className="border-b border-border/60 bg-muted/30">
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">{t.tool}</th>
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">{t.pricing}</th>
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">{t.freeTrial}</th>
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground hidden md:table-cell">{t.bestFor}</th>
                  <th className="text-left py-3 px-4 font-medium text-muted-foreground">{t.upvotes || "Upvotes"}</th>
                  <th className="text-right py-3 px-4 font-medium text-muted-foreground"></th>
                </tr>
              </thead>
              <tbody>
                {topTools.map((tool, i) => (
                  <tr key={tool.id} className={i < topTools.length - 1 ? "border-b border-border/40" : ""} data-testid={`row-top-pick-${tool.slug}`}>
                    <td className="py-3 px-4">
                      <Link href={`${toolLinkPrefix}/${tool.slug}`} className="font-semibold text-foreground hover:text-primary transition-colors" data-testid={`link-top-pick-${tool.slug}`}>
                        {tool.name}
                      </Link>
                      <p className="text-xs text-muted-foreground mt-0.5">{tool.tagline}</p>
                    </td>
                    <td className="py-3 px-4">
                      <Badge className={`border ${getPricingColor(tool.pricingType)} no-default-active-elevate text-xs`}>
                        {formatPricingLabel(tool.pricingType)}
                      </Badge>
                    </td>
                    <td className="py-3 px-4">
                      {tool.hasFreeTrialOption ? (
                        <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400"><Check className="w-4 h-4" /> {t.yes}</span>
                      ) : (
                        <span className="flex items-center gap-1 text-muted-foreground"><X className="w-4 h-4" /> {t.no}</span>
                      )}
                    </td>
                    <td className="py-3 px-4 hidden md:table-cell text-xs text-muted-foreground">
                      {tool.useCases?.[0] || t.generalUse}
                    </td>
                    <td className="py-3 px-4 text-sm text-muted-foreground">
                      <button
                        onClick={() => upvoteMutation.mutate(tool.id)}
                        disabled={upvoteMutation.isPending}
                        className="flex items-center gap-1 hover:text-primary transition-colors disabled:opacity-50"
                        data-testid={`button-upvote-top-pick-${tool.slug}`}
                      >▲ {tool.upvotes.toLocaleString()}</button>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <a
                        href={tool.websiteUrl}
                        target="_blank"
                        rel="nofollow noopener noreferrer"
                        data-testid={`link-view-${tool.slug}`}
                      >
                        <Badge variant="outline" className="cursor-pointer text-xs gap-1 hover:bg-muted transition-colors">
                          {t.view} <ExternalLink className="w-3 h-3" />
                        </Badge>
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="space-y-3">
          <SearchBar value={search} onChange={setSearch} placeholder={t.searchTools(category?.name ?? "")} />
          <PricingFilter selectedPricing={selectedPricing} onSelect={setSelectedPricing} t={t} />
        </div>
        <SortSelect value={sort} onChange={setSort} t={t} />
      </div>

      <p className="text-sm text-muted-foreground mb-6" data-testid="text-category-tool-count">
        <span className="font-semibold text-foreground">{filtered.length}</span> {t.showingTools}
      </p>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <ToolCardSkeleton key={i} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20" data-testid="empty-state">
          <h3 className="text-lg font-semibold mb-2">{t.noToolsFound}</h3>
          <p className="text-sm text-muted-foreground">
            {t.tryAdjusting}
          </p>
        </div>
      ) : (
        <section aria-label={`${category?.name} ${t.tools}`} className="h-feed" itemScope itemType="https://schema.org/ItemList" itemProp="mainEntity">
          <meta itemProp="numberOfItems" content={String(filtered.length)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-5" data-testid="category-tools-grid">
            {filtered.map((tool, index) => (
              <div key={tool.id} itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
                <meta itemProp="position" content={String(index + 1)} />
                <ToolCard tool={tool} locale={locale} />
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
