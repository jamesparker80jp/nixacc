import { useMemo, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, useLocation, Link } from "wouter";
import { ChevronRight, ExternalLink, Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { useSEO } from "@/hooks/use-seo";
import { useLocale } from "@/hooks/use-locale";
import { getUIStrings } from "@/lib/ui-translations";
import { getPricingColor, formatPricingLabel } from "@/lib/pricing-utils";
import type { ToolWithCategory } from "@shared/schema";
import type { UIStrings } from "@/lib/ui-translations";

interface ComparisonData {
  tool1: ToolWithCategory;
  tool2: ToolWithCategory;
}

function ToolSummaryCard({ tool, accent, t, localePath, locale }: { tool: ToolWithCategory; accent: string; t: UIStrings; localePath: string; locale: string | null }) {
  return (
    <div className="flex-1 min-w-0 flex flex-col h-full">
      <Link href={`${localePath}/tools/${tool.slug}`}>
        <h2 className="font-bold text-lg sm:text-xl hover:text-primary transition-colors truncate" data-testid={`text-compare-name-${tool.slug}`}>
          {tool.name}
        </h2>
      </Link>
      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{(locale && (tool as any).translations?.[locale]?.tagline) || tool.tagline}</p>
      {tool.screenshotUrl && (
        <Link href={`${localePath}/tools/${tool.slug}`} data-testid={`link-compare-screenshot-${tool.slug}`}>
          <div className="mt-3 rounded-md overflow-hidden border border-zinc-300 dark:border-zinc-600 aspect-[8/5]">
            <img
              src={tool.screenshotUrl}
              alt={`${tool.name} screenshot`}
              className="w-full h-full object-cover"
              loading="lazy"
              data-testid={`img-compare-screenshot-${tool.slug}`}
            />
          </div>
        </Link>
      )}
      <div className="flex-grow">
        {tool.description && (
          <p className="text-sm text-muted-foreground mt-3" data-testid={`text-compare-description-${tool.slug}`}>
            {(locale && (tool as any).translations?.[locale]?.description) || tool.description}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 mt-3">
        <Badge className={`border ${getPricingColor(tool.pricingType)} no-default-active-elevate text-xs`}>
          {formatPricingLabel(tool.pricingType)}
        </Badge>
        {tool.hasFreeTrialOption && (
          <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20 no-default-active-elevate text-xs">
            {t.freeTrial}
          </Badge>
        )}
      </div>
      <div className="h-10 mt-2">
        {tool.pricingDetails && (
          <p className="text-xs text-muted-foreground line-clamp-2">{tool.pricingDetails}</p>
        )}
      </div>
      <div className="mt-4">
        <a href={tool.websiteUrl} target="_blank" rel="nofollow noopener noreferrer">
          <Button size="sm" className={`text-xs gap-1.5 ${accent}`} data-testid={`button-visit-${tool.slug}`}>
            {t.visitTool(tool.name)} <ExternalLink className="w-3 h-3" />
          </Button>
        </a>
      </div>
    </div>
  );
}

function CompareSection({ label, tool1Name, tool2Name, children }: { label: string; tool1Name: string; tool2Name: string; children: React.ReactNode }) {
  const childArray = Array.isArray(children) ? children : [children];
  return (
    <div className="py-4 first:pt-0">
      <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-3">{label}</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <p className="text-xs font-semibold text-foreground mb-2 sm:mb-2">{tool1Name}</p>
          {childArray[0]}
        </div>
        <div className="border-t border-border/40 pt-3 sm:border-t-0 sm:pt-0">
          <p className="text-xs font-semibold text-foreground mb-2 sm:mb-2">{tool2Name}</p>
          {childArray[1]}
        </div>
      </div>
    </div>
  );
}

function FeatureColumn({ items, emptyText, icon }: { items: string[] | null; emptyText: string; icon: "check" | "cross" }) {
  if (!items || items.length === 0) return <p className="text-xs text-muted-foreground">{emptyText}</p>;
  return (
    <ul className="space-y-1.5">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-1.5 text-sm text-muted-foreground">
          {icon === "check" ? (
            <Check className="w-3.5 h-3.5 mt-0.5 flex-shrink-0 text-primary" />
          ) : (
            <span className="text-red-500 dark:text-red-400 mt-0.5 flex-shrink-0 text-xs">&#10005;</span>
          )}
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export default function ComparePage() {
  const params = useParams<{ slugs: string; locale?: string }>();
  const { locale, localePath } = useLocale(params);
  const t = getUIStrings(locale);
  const [, setLocation] = useLocation();

  const slugParts = params.slugs?.split("-vs-") ?? [];
  const slug1 = slugParts[0] || "";
  const slug2 = slugParts[1] || "";

  const [canonical1, canonical2] = [slug1, slug2].sort();
  const needsRedirect = (slug1 !== canonical1 || slug2 !== canonical2) && !!slug1 && !!slug2;

  useEffect(() => {
    if (needsRedirect) {
      setLocation(`${localePath}/compare/${canonical1}-vs-${canonical2}`, { replace: true });
    }
  }, [needsRedirect, canonical1, canonical2, setLocation, localePath]);

  const isLocalized = !!(locale && locale !== "en");
  const { data, isLoading, error } = useQuery<ComparisonData>({
    queryKey: ["/api/compare", canonical1, canonical2, locale ?? "en"],
    queryFn: () =>
      fetch(isLocalized ? `/api/compare/${canonical1}/${canonical2}?locale=${locale}` : `/api/compare/${canonical1}/${canonical2}`)
        .then((r) => { if (!r.ok) throw new Error("Comparison not found"); return r.json(); }),
    enabled: !!canonical1 && !!canonical2 && !needsRedirect,
  });

  const year = new Date().getFullYear();

  const jsonLd = useMemo(() => {
    if (!data) return undefined;
    const { tool1, tool2 } = data;
    const base = typeof window !== "undefined" ? window.location.origin : "";
    return {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "WebPage",
          "name": `${tool1.name} vs ${tool2.name} (${year}): Which Is Better?`,
          "description": `Compare ${tool1.name} (${formatPricingLabel(tool1.pricingType).toLowerCase()}) and ${tool2.name} (${formatPricingLabel(tool2.pricingType).toLowerCase()}) side by side. Features, pricing, and use cases compared.`,
          "url": `${base}${localePath}/compare/${canonical1}-vs-${canonical2}`,
          "isPartOf": { "@type": "WebSite", "name": "Nixron", "url": base },
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": t.home, "item": base },
            ...(tool1.category ? [{ "@type": "ListItem", "position": 2, "name": tool1.category.name, "item": `${base}${localePath}/category/${tool1.category.slug}` }] : []),
            { "@type": "ListItem", "position": 3, "name": `${tool1.name} vs ${tool2.name}`, "item": `${base}${localePath}/compare/${canonical1}-vs-${canonical2}` },
          ],
        },
      ],
    };
  }, [data, canonical1, canonical2, year, localePath, t]);

  useSEO({
    title: data
      ? `${data.tool1.name} vs ${data.tool2.name} (${year}): Side-by-Side Comparison`
      : "AI Tool Comparison",
    description: data
      ? `${data.tool1.name} or ${data.tool2.name}? Compare pricing, features, and use cases to pick the best ${data.tool1.category?.name?.toLowerCase() || "AI"} tool for your needs.`
      : undefined,
    canonical: data ? `${localePath}/compare/${canonical1}-vs-${canonical2}` : undefined,
    ogType: "article",
    jsonLd,
  });

  if (needsRedirect) return null;

  if (isLoading) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Skeleton className="h-5 w-48 mb-6" />
        <Skeleton className="h-9 w-80 mb-3" />
        <Skeleton className="h-4 w-64 mb-8" />
        <div className="grid grid-cols-2 gap-6">
          <Skeleton className="h-48 rounded-xl" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h2 className="text-xl font-semibold mb-2">{t.comparisonNotAvailable}</h2>
        <p className="text-muted-foreground mb-4 text-sm">
          {t.comparisonNotAvailableDesc}
        </p>
        <Link href={`${localePath}/`}>
          <Button data-testid="button-browse-all">{t.browseAllTools}</Button>
        </Link>
      </main>
    );
  }

  const { tool1, tool2 } = data;

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <nav aria-label="Breadcrumb" className="mb-5" data-testid="nav-breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm text-muted-foreground flex-wrap">
          <li>
            <Link href={`${localePath}/`} className="hover:text-foreground transition-colors" data-testid="breadcrumb-home">{t.home}</Link>
          </li>
          {tool1.category && (
            <>
              <li><ChevronRight className="w-3.5 h-3.5" /></li>
              <li>
                <Link href={`${localePath}/category/${tool1.category.slug}`} className="hover:text-foreground transition-colors" data-testid="breadcrumb-category">{tool1.category.name}</Link>
              </li>
            </>
          )}
          <li><ChevronRight className="w-3.5 h-3.5" /></li>
          <li>
            <span className="text-foreground font-medium" aria-current="page">{tool1.name} {t.vs} {tool2.name}</span>
          </li>
        </ol>
      </nav>

      <header className="mb-8" data-testid="comparison-header">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-2" data-testid="text-comparison-title">
          {tool1.name} {t.vs} {tool2.name}
        </h1>
        <p className="text-muted-foreground text-sm max-w-xl">
          {t.whichToolRight(tool1.category?.name?.toLowerCase() || "AI")}
        </p>
      </header>

      <div className="flex flex-col sm:grid sm:grid-cols-2 gap-6 mb-8 p-5 rounded-xl border border-border/60 bg-card" data-testid="comparison-cards">
        <ToolSummaryCard tool={tool1} accent="" t={t} localePath={localePath} locale={locale} />
        <div className="border-t border-border/40 sm:hidden" />
        <ToolSummaryCard tool={tool2} accent="" t={t} localePath={localePath} locale={locale} />
      </div>

      <div className="rounded-xl border border-border/60 bg-card p-4 sm:p-6 mb-8 divide-y divide-border/40" data-testid="comparison-table">
        <CompareSection label={t.keyFeatures} tool1Name={tool1.name} tool2Name={tool2.name}>
          <FeatureColumn items={tool1.features} emptyText={t.noFeaturesListed} icon="check" />
          <FeatureColumn items={tool2.features} emptyText={t.noFeaturesListed} icon="check" />
        </CompareSection>

        {(tool1.useCases?.length || tool2.useCases?.length) ? (
          <CompareSection label={t.bestFor} tool1Name={tool1.name} tool2Name={tool2.name}>
            <div>
              {tool1.useCases && tool1.useCases.length > 0 ? (
                <ul className="space-y-1.5">
                  {tool1.useCases.map((uc, i) => (
                    <li key={i} className="text-sm text-muted-foreground">{uc}</li>
                  ))}
                </ul>
              ) : <p className="text-xs text-muted-foreground">{t.noData}</p>}
            </div>
            <div>
              {tool2.useCases && tool2.useCases.length > 0 ? (
                <ul className="space-y-1.5">
                  {tool2.useCases.map((uc, i) => (
                    <li key={i} className="text-sm text-muted-foreground">{uc}</li>
                  ))}
                </ul>
              ) : <p className="text-xs text-muted-foreground">{t.noData}</p>}
            </div>
          </CompareSection>
        ) : null}
      </div>

      <section className="mb-8" data-testid="comparison-verdict">
        <h2 className="text-lg font-bold mb-4">{t.theBottomLine}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[tool1, tool2].map((tool) => (
            <div key={tool.id} className="rounded-xl border border-border/60 bg-card p-4">
              <h3 className="font-semibold text-sm mb-2">{t.chooseTool(tool.name)}</h3>
              {tool.useCases && tool.useCases.length > 0 ? (
                <ul className="space-y-1.5">
                  {tool.useCases.map((uc, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <Check className="w-3.5 h-3.5 text-primary mt-0.5 flex-shrink-0" />
                      <span>{uc}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{tool.tagline}</p>
              )}
              <div className="mt-3">
                <Link href={`${localePath}/tools/${tool.slug}`}>
                  <Button variant="outline" size="sm" className="text-xs" data-testid={`button-view-${tool.slug}`}>
                    {t.fullReview}
                  </Button>
                </Link>
              </div>
            </div>
          ))}
        </div>
      </section>

      {tool1.category && (
        <div className="text-center rounded-xl border border-border/60 bg-card p-6" data-testid="comparison-cta">
          <p className="text-sm text-muted-foreground mb-3">
            {t.notSureAboutEither(tool1.category.name.toLowerCase())}
          </p>
          <Link href={`${localePath}/category/${tool1.category.slug}`}>
            <Button variant="outline" size="sm" data-testid="button-browse-category">
              {t.allCategoryTools(tool1.category.name)}
            </Button>
          </Link>
        </div>
      )}
    </main>
  );
}
