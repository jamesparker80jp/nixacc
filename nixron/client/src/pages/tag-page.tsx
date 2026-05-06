import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { ChevronRight, ExternalLink, Check, X, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import ToolCard from "@/components/tool-card";
import ToolCardSkeleton from "@/components/tool-card-skeleton";
import SearchBar from "@/components/search-bar";
import SortSelect, { type SortOption } from "@/components/sort-select";
import PricingFilter from "@/components/pricing-filter";
import { useSEO } from "@/hooks/use-seo";
import { useLocale } from "@/hooks/use-locale";
import { getUIStrings } from "@/lib/ui-translations";
import { getPricingColor, formatPricingLabel } from "@/lib/pricing-utils";
import type { ToolWithCategory } from "@shared/schema";

interface TagData {
  name: string;
  slug: string;
  tools: ToolWithCategory[];
}

export default function TagPage() {
  const params = useParams<{ slug: string; locale?: string }>();
  const { locale, localePath } = useLocale(params);
  const t = getUIStrings(locale);
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortOption>("newest");
  const [selectedPricing, setSelectedPricing] = useState<string | null>(null);

  const isLocalized = !!(locale && locale !== "en");
  const { data, isLoading, isError } = useQuery<TagData>({
    queryKey: ["/api/tags", params.slug, locale ?? "en"],
    queryFn: async () => {
      const res = await fetch(isLocalized ? `/api/tags/${params.slug}?locale=${locale}` : `/api/tags/${params.slug}`);
      if (!res.ok) throw new Error("Tag not found");
      return res.json();
    },
  });


  const topTools = useMemo(() => {
    if (!data?.tools) return [];
    return [...data.tools]
      .filter((tl) => tl.status !== "waitlist" && tl.status !== "research")
      .sort((a, b) => b.upvotes - a.upvotes)
      .slice(0, 4);
  }, [data]);

  const filtered = useMemo(() => {
    if (!data?.tools) return [];
    let result = [...data.tools];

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
        result.sort((a, b) => b.id - a.id);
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
  }, [data, search, selectedPricing, sort]);

  const jsonLd = useMemo(() => {
    if (!data) return undefined;
    const base = window.location.origin;
    return {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "name": `${data.name} Tools`,
          "description": `Discover the best ${data.name} tools. Compare features, pricing, and reviews to find the right tool for your needs.`,
          "url": `${base}${localePath}/tag/${data.slug}`,
          "isPartOf": { "@type": "WebSite", "name": "Nixron", "url": base },
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": t.home, "item": base },
            { "@type": "ListItem", "position": 2, "name": t.tags, "item": `${base}${localePath}/tags` },
            { "@type": "ListItem", "position": 3, "name": data.name, "item": `${base}${localePath}/tag/${data.slug}` },
          ],
        },
        ...(data.tools.length > 0 ? [{
          "@type": "ItemList",
          "name": `${data.name} Tools`,
          "numberOfItems": data.tools.length,
          "itemListElement": data.tools.map((tool, i) => ({
            "@type": "ListItem",
            "position": i + 1,
            "name": tool.name,
            "url": `${base}${localePath}/tools/${tool.slug}`,
          })),
        }] : []),
      ],
    };
  }, [data, localePath, t]);

  const year = new Date().getFullYear();

  useSEO({
    title: data
      ? `${data.name} Tools (${year}) - Top ${data.name} Software | Nixron`
      : "Loading... | Nixron",
    description: data
      ? `${t.discoverTools(data.name)} ${t.compareTools(data.tools.length)}`
      : "",
    canonical: `${localePath}/tag/${params.slug}`,
    jsonLd,
  });

  if (isError) {
    return (
      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="text-center py-16" data-testid="tag-not-found">
          <h1 className="text-2xl font-bold mb-2">{t.tagNotFound}</h1>
          <p className="text-muted-foreground mb-4">{t.tagNotFoundDesc}</p>
          <Link href={`${localePath}/tags`} className="text-primary hover:underline">{t.browseAllTags}</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8" itemScope itemType="https://schema.org/CollectionPage">
      <meta itemProp="url" content={typeof window !== "undefined" ? `${window.location.origin}${localePath}/tag/${data?.slug || ""}` : ""} />
      <nav aria-label="Breadcrumb" className="mb-4 sm:mb-6" data-testid="nav-breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm text-muted-foreground" itemScope itemType="https://schema.org/BreadcrumbList">
          <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
            <Link href={`${localePath}/`} className="hover:text-foreground transition-colors" itemProp="item" data-testid="breadcrumb-home"><span itemProp="name">{t.home}</span></Link>
            <meta itemProp="position" content="1" />
          </li>
          <li><ChevronRight className="w-3.5 h-3.5" /></li>
          <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
            <Link href={`${localePath}/tags`} className="hover:text-foreground transition-colors" itemProp="item" data-testid="breadcrumb-tags"><span itemProp="name">{t.tags}</span></Link>
            <meta itemProp="position" content="2" />
          </li>
          <li><ChevronRight className="w-3.5 h-3.5" /></li>
          <li itemProp="itemListElement" itemScope itemType="https://schema.org/ListItem">
            <span className="text-foreground font-medium" aria-current="page" itemProp="name" data-testid="breadcrumb-current">
              {data?.name || "Loading..."}
            </span>
            <meta itemProp="position" content="3" />
          </li>
        </ol>
      </nav>

      {isLoading ? (
        <header className="mb-8">
          <div className="h-8 w-48 bg-muted rounded-lg animate-pulse mb-2" />
          <div className="h-4 w-96 bg-muted rounded-lg animate-pulse" />
        </header>
      ) : data ? (
        <header className="mb-8" data-testid="tag-header">
          <h1 className="text-2xl md:text-3xl font-bold mb-2" itemProp="name" data-testid="text-tag-title">
            {t.toolsLabel(data.name)} {year}
          </h1>
          <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed" itemProp="description" data-testid="text-tag-description">
            {t.discoverTools(data.name)} {t.compareTools(data.tools.length)}
          </p>
        </header>
      ) : (
        <header className="mb-8">
          <h1 className="text-2xl font-bold">{t.tagNotFound}</h1>
        </header>
      )}


      {!isLoading && topTools.length >= 2 && (
        <section className="mb-8 sm:mb-10" aria-label="Quick comparison of top tools" data-testid="section-top-picks">
          <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
            <Trophy className="w-5 h-5 text-primary" />
            {t.topPicksAtAGlance}
          </h2>

          <div className="sm:hidden space-y-3" data-testid="top-picks-mobile">
            {topTools.map((tool) => (
              <div key={tool.id} className="rounded-xl border border-border/60 bg-card p-4 shadow-sm" data-testid={`card-top-pick-${tool.slug}`}>
                <div className="flex items-start justify-between gap-3 mb-2">
                  <div className="min-w-0 flex-1">
                    <Link href={`${localePath}/tools/${tool.slug}`} className="font-semibold text-sm text-foreground hover:text-primary transition-colors" data-testid={`link-top-pick-${tool.slug}`}>
                      {tool.name}
                    </Link>
                    <p className="text-xs text-muted-foreground mt-0.5">{(locale && (tool as any).translations?.[locale]?.tagline) || tool.tagline}</p>
                  </div>
                  <Link href={`${localePath}/tools/${tool.slug}`}>
                    <Badge variant="outline" className="cursor-pointer text-xs gap-1 hover:bg-muted transition-colors shrink-0" data-testid={`link-view-${tool.slug}`}>
                      {t.view} <ExternalLink className="w-3 h-3" />
                    </Badge>
                  </Link>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <Badge className={`border ${getPricingColor(tool.pricingType)} no-default-active-elevate text-xs`}>
                    {formatPricingLabel(tool.pricingType)}
                  </Badge>
                  {tool.pricingDetails && (
                    <span className="text-muted-foreground">{tool.pricingDetails}</span>
                  )}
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
                  <th className="text-right py-3 px-4 font-medium text-muted-foreground"></th>
                </tr>
              </thead>
              <tbody>
                {topTools.map((tool, i) => (
                  <tr key={tool.id} className={i < topTools.length - 1 ? "border-b border-border/40" : ""} data-testid={`row-top-pick-${tool.slug}`}>
                    <td className="py-3 px-4">
                      <Link href={`${localePath}/tools/${tool.slug}`} className="font-semibold text-foreground hover:text-primary transition-colors" data-testid={`link-top-pick-${tool.slug}`}>
                        {tool.name}
                      </Link>
                      <p className="text-xs text-muted-foreground mt-0.5">{(locale && (tool as any).translations?.[locale]?.tagline) || tool.tagline}</p>
                    </td>
                    <td className="py-3 px-4">
                      <Badge className={`border ${getPricingColor(tool.pricingType)} no-default-active-elevate text-xs`}>
                        {formatPricingLabel(tool.pricingType)}
                      </Badge>
                      {tool.pricingDetails && (
                        <p className="text-xs text-muted-foreground mt-1">{tool.pricingDetails}</p>
                      )}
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
                    <td className="py-3 px-4 text-right">
                      <Link href={`${localePath}/tools/${tool.slug}`}>
                        <Badge variant="outline" className="cursor-pointer text-xs gap-1 hover:bg-muted transition-colors" data-testid={`link-view-${tool.slug}`}>
                          {t.view} <ExternalLink className="w-3 h-3" />
                        </Badge>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {topTools.length >= 2 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {topTools.slice(0, -1).map((t1, i) =>
                topTools.slice(i + 1).map((t2) => {
                  if (!t1.category || !t2.category || t1.category.id !== t2.category.id) return null;
                  const [s1, s2] = [t1.slug, t2.slug].sort();
                  return (
                    <Link key={`${s1}-${s2}`} href={`${localePath}/compare/${s1}-vs-${s2}`}>
                      <Badge variant="outline" className="cursor-pointer text-xs px-3 py-1.5 hover:bg-muted transition-colors" data-testid={`link-compare-${s1}-vs-${s2}`}>
                        {t1.name} {t.vs} {t2.name}
                      </Badge>
                    </Link>
                  );
                })
              )}
            </div>
          )}
        </section>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div className="space-y-3">
          <SearchBar value={search} onChange={setSearch} placeholder={t.searchTools(data?.name || "")} />
          <PricingFilter selectedPricing={selectedPricing} onSelect={setSelectedPricing} t={t} />
        </div>
        <SortSelect value={sort} onChange={setSort} t={t} />
      </div>

      <p className="text-sm text-muted-foreground mb-6" data-testid="text-tag-tool-count">
        <span className="font-semibold text-foreground">{filtered.length}</span> {t.showingTools}
      </p>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {Array.from({ length: 4 }).map((_, i) => (
            <ToolCardSkeleton key={i} />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20" data-testid="tag-tools-empty">
          <h3 className="text-lg font-semibold mb-2">{t.noToolsFound}</h3>
          <p className="text-sm text-muted-foreground">
            {t.tryAdjusting}
          </p>
        </div>
      ) : (
        <section aria-label={`${data?.name} tools`} className="h-feed" itemScope itemType="https://schema.org/ItemList" itemProp="mainEntity">
          <meta itemProp="numberOfItems" content={String(filtered.length)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-5" data-testid="tag-tools-grid">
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
