import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import {
  MessageSquare, Zap, Palette, Code, Megaphone, PenTool,
  DollarSign, Bot, BookOpen, Layers, User, Video, ChevronRight, Grid3X3
} from "lucide-react";
import { useSEO } from "@/hooks/use-seo";
import { useLocale } from "@/hooks/use-locale";
import { getUIStrings } from "@/lib/ui-translations";
import type { Category } from "@shared/schema";

type CategoryWithToolCount = Category & { toolCount: number };

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  MessageSquare, Zap, Palette, Code, Megaphone, PenTool,
  DollarSign, Bot, BookOpen, Layers, User, Video,
};

export default function CategoriesPage() {
  const params = useParams<{ locale?: string }>();
  const { locale, localePath } = useLocale(params);
  const t = getUIStrings(locale);

  const { data: categories, isLoading } = useQuery<CategoryWithToolCount[]>({
    queryKey: ["/api/categories?withToolCount=true", locale],
    queryFn: async () => {
      const url = locale ? `/api/categories?withToolCount=true&locale=${locale}` : "/api/categories?withToolCount=true";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch categories");
      return res.json();
    },
  });

  const jsonLd = useMemo(() => {
    if (!categories) return undefined;
    const base = window.location.origin;
    return {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "name": t.aiToolCategories,
          "description": t.categoriesDescription,
          "url": `${base}${localePath}/categories`,
          "isPartOf": { "@type": "WebSite", "name": "Nixron", "url": base },
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": t.home, "item": base },
            { "@type": "ListItem", "position": 2, "name": t.categories, "item": `${base}${localePath}/categories` },
          ],
        },
        ...(categories ? [{
          "@type": "ItemList",
          "name": t.aiToolCategories,
          "numberOfItems": categories.length,
          "itemListElement": categories.map((cat, i) => ({
            "@type": "ListItem",
            "position": i + 1,
            "name": cat.name,
            "url": `${base}${localePath}/category/${cat.slug}`,
          })),
        }] : []),
      ],
    };
  }, [categories, localePath, t]);

  useSEO({
    title: `${t.aiToolCategories} (${new Date().getFullYear()}) - ${t.findRightTool} | Nixron`,
    description: t.categoriesDescription,
    canonical: `${localePath}/categories`,
    jsonLd,
  });

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <nav aria-label="Breadcrumb" className="mb-4 sm:mb-6" data-testid="nav-breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <li>
            <Link href={`${localePath}/`} className="hover:text-foreground transition-colors" data-testid="breadcrumb-home">{t.home}</Link>
          </li>
          <li><ChevronRight className="w-3.5 h-3.5" /></li>
          <li>
            <span className="text-foreground font-medium" aria-current="page">{t.categories}</span>
          </li>
        </ol>
      </nav>

      <header className="mb-8 sm:mb-10" data-testid="categories-header">
        <div className="flex items-center gap-3 mb-3">
          <Grid3X3 className="w-7 h-7 text-primary" />
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold" data-testid="text-categories-title">
            {t.aiToolCategories}
          </h1>
        </div>
        <p className="text-muted-foreground text-sm sm:text-base max-w-2xl leading-relaxed" data-testid="text-categories-description">
          {t.categoriesDescription}
        </p>
      </header>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5" data-testid="categories-grid-skeleton">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border/60 bg-card p-5 sm:p-6 animate-pulse">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 bg-muted rounded-lg" />
                <div className="h-5 w-32 bg-muted rounded-lg" />
              </div>
              <div className="h-4 w-full bg-muted rounded-lg mb-2" />
              <div className="h-4 w-2/3 bg-muted rounded-lg" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5" data-testid="categories-grid">
          {(categories ?? []).map((cat) => {
            const IconComponent = ICON_MAP[cat.icon || ""] || Grid3X3;
            return (
              <Link key={cat.id} href={`${localePath}/category/${cat.slug}`}>
                <article
                  className="group rounded-xl border border-border/60 bg-card p-5 sm:p-6 shadow-sm hover:shadow-md hover:border-primary/30 transition-all cursor-pointer"
                  data-testid={`card-category-${cat.slug}`}
                >
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-lg bg-primary/10 dark:bg-primary/20 flex items-center justify-center text-primary shrink-0">
                      <IconComponent className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-semibold group-hover:text-primary transition-colors truncate" data-testid={`text-category-name-${cat.slug}`}>
                        {cat.name}
                      </h2>
                      <span className="text-xs text-muted-foreground" data-testid={`text-category-count-${cat.slug}`}>
                        {cat.toolCount} {cat.toolCount === 1 ? t.tool.toLowerCase() : t.showingTools}
                      </span>
                    </div>
                  </div>
                  {cat.description && (
                    <p className="text-sm text-muted-foreground leading-relaxed line-clamp-2">
                      {cat.description}
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-1 text-xs text-primary font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                    {t.browseTools} <ChevronRight className="w-3 h-3" />
                  </div>
                </article>
              </Link>
            );
          })}
        </div>
      )}
    </main>
  );
}
