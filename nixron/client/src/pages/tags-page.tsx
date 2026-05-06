import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { ChevronRight, Tag, Hash } from "lucide-react";
import { useSEO } from "@/hooks/use-seo";
import { useLocale } from "@/hooks/use-locale";
import { getUIStrings } from "@/lib/ui-translations";

interface TagInfo {
  name: string;
  slug: string;
  count: number;
}

export default function TagsPage() {
  const params = useParams<{ locale?: string }>();
  const { locale, localePath } = useLocale(params);
  const t = getUIStrings(locale);

  const { data: tags, isLoading } = useQuery<TagInfo[]>({
    queryKey: ["/api/tags", locale],
    queryFn: async () => {
      const url = locale ? `/api/tags?locale=${locale}` : "/api/tags";
      const res = await fetch(url);
      if (!res.ok) throw new Error("Failed to fetch tags");
      return res.json();
    },
  });

  const jsonLd = useMemo(() => {
    if (!tags) return undefined;
    const base = window.location.origin;
    return {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "name": t.aiToolTags,
          "description": t.tagsDescription,
          "url": `${base}${localePath}/tags`,
          "isPartOf": { "@type": "WebSite", "name": "Nixron", "url": base },
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": t.home, "item": base },
            { "@type": "ListItem", "position": 2, "name": t.tags, "item": `${base}${localePath}/tags` },
          ],
        },
        ...(tags ? [{
          "@type": "ItemList",
          "name": t.aiToolTags,
          "numberOfItems": tags.length,
          "itemListElement": tags.map((tag, i) => ({
            "@type": "ListItem",
            "position": i + 1,
            "name": tag.name,
            "url": `${base}${localePath}/tag/${tag.slug}`,
          })),
        }] : []),
      ],
    };
  }, [tags, localePath, t]);

  useSEO({
    title: `${t.aiToolTags} (${new Date().getFullYear()}) - ${t.exploreBySpecialty} | Nixron`,
    description: t.tagsDescription,
    canonical: `${localePath}/tags`,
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
            <span className="text-foreground font-medium" aria-current="page">{t.tags}</span>
          </li>
        </ol>
      </nav>

      <header className="mb-8 sm:mb-10" data-testid="tags-header">
        <div className="flex items-center gap-3 mb-3">
          <Tag className="w-7 h-7 text-primary" />
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-bold" data-testid="text-tags-title">
            {t.aiToolTags}
          </h1>
        </div>
        <p className="text-muted-foreground text-sm sm:text-base max-w-2xl leading-relaxed" data-testid="text-tags-description">
          {t.tagsDescription}
        </p>
      </header>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5" data-testid="tags-grid-skeleton">
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} className="rounded-xl border border-border/60 bg-card p-5 sm:p-6 animate-pulse">
              <div className="flex items-center gap-3 mb-3">
                <div className="w-10 h-10 bg-muted rounded-lg" />
                <div className="h-5 w-32 bg-muted rounded-lg" />
              </div>
              <div className="h-4 w-2/3 bg-muted rounded-lg" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5" data-testid="tags-grid">
          {tags?.map((tag) => (
            <Link key={tag.slug} href={`${localePath}/tag/${tag.slug}`}>
              <article
                className="group rounded-xl border border-border/60 bg-card p-5 sm:p-6 shadow-sm hover:shadow-md hover:border-primary/30 transition-all cursor-pointer"
                data-testid={`card-tag-${tag.slug}`}
              >
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 dark:bg-primary/20 flex items-center justify-center text-primary shrink-0">
                    <Hash className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold group-hover:text-primary transition-colors truncate" data-testid={`text-tag-name-${tag.slug}`}>
                      {tag.name}
                    </h2>
                    <span className="text-xs text-muted-foreground" data-testid={`text-tag-count-${tag.slug}`}>
                      {tag.count} {tag.count === 1 ? t.tool.toLowerCase() : t.showingTools}
                    </span>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-1 text-xs text-primary font-medium opacity-0 group-hover:opacity-100 transition-opacity">
                  {t.browseTools} <ChevronRight className="w-3 h-3" />
                </div>
              </article>
            </Link>
          ))}
        </div>
      )}
    </main>
  );
}
