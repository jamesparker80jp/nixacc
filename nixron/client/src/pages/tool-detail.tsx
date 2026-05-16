import React, { useMemo, useState, useCallback, useEffect, useRef } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Link, useParams } from "wouter";
import { ArrowUpCircle, ExternalLink, Check, ChevronRight, Users, GitCompareArrows, DollarSign, CheckCircle2, Pencil, Save, X, Plus, Trash2, BadgeCheck, Info, ThumbsUp, ThumbsDown, RefreshCw } from "lucide-react";
import { useLocale, SUPPORTED_LOCALES, LOCALE_META } from "@/hooks/use-locale";
import { getUIStrings } from "@/lib/ui-translations";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useSEO } from "@/hooks/use-seo";
import { getPricingColor, formatPricingLabel, getStatusColor, formatStatusLabel } from "@/lib/pricing-utils";
import type { ToolWithCategory } from "@shared/schema";

function tagSlug(tag: string): string {
  return tag.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").trim();
}

function getStartingPrice(pricingDetails: string | null, pricingType: string): string | null {
  if (!pricingDetails) return null;
  if (pricingType === "free" || pricingType === "open-source") return null;
  // For freemium tools the lowest tier is $0 by definition, so a "From $X" label
  // (which deliberately skips the $0 tier) contradicts the Freemium badge. The
  // badge alone communicates the pricing model — suppress the "From" label here.
  if (pricingType === "freemium") return null;
  const enPrices = pricingDetails.match(/\$[\d,.]+(?:\/\w+)?/g);
  const intlPrices = pricingDetails.match(/[\d,.]+\s*\$(?:\/\w+)?/g);
  const prices = enPrices || intlPrices;
  if (!prices) return null;
  const normalize = (p: string) => {
    const num = p.replace(/[^\d,.]/g, "");
    return parseFloat(num.replace(",", ".")) || 0;
  };
  const paidPrice = prices.find(p => normalize(p) > 0) || prices[0];
  if (paidPrice && normalize(paidPrice) > 0) return paidPrice.trim();
  return null;
}

function mapPricingToSchemaOffers(tool: ToolWithCategory) {
  const base: Record<string, unknown> = {
    "@type": "Offer",
    "availability": "https://schema.org/InStock",
  };
  if (tool.pricingType === "free" || tool.pricingType === "open-source") {
    return { ...base, price: "0", priceCurrency: "USD" };
  }
  if (tool.pricingType === "freemium") {
    return { ...base, price: "0", priceCurrency: "USD", description: tool.pricingDetails || "Free tier available" };
  }
  return { ...base, price: "0", priceCurrency: "USD", description: tool.pricingDetails || "Paid plans available" };
}

function AlternativeToolCard({ tool, localePath }: { tool: ToolWithCategory; localePath: string }) {
  const bestFor = tool.tagline || tool.useCases?.[0];

  return (
    <Link href={`${localePath}/tools/${tool.slug}`} data-testid={`link-sidebar-alt-${tool.id}`}>
      <div className="flex gap-3 p-3 rounded-xl border border-border/60 bg-card transition-all cursor-pointer focus-within:ring-2 focus-within:ring-primary/40 focus-within:ring-offset-1" data-testid={`sidebar-alt-tool-${tool.id}`}>
        <div className="w-16 h-12 rounded-lg overflow-hidden bg-muted flex-shrink-0">
          {tool.screenshotUrl ? (
            <img
              src={tool.screenshotUrl}
              alt={`${tool.name} screenshot`}
              className="w-full h-full object-cover object-top"
              loading="lazy"
              data-testid={`sidebar-alt-img-${tool.id}`}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/10 to-primary/5 dark:from-primary/20 dark:to-primary/5">
              <span className="text-sm font-bold text-primary/40">{tool.name[0]}</span>
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2 mb-0.5">
            <h4 className="text-sm font-semibold truncate" data-testid={`sidebar-alt-name-${tool.id}`}>{tool.name}</h4>
            <span className="flex items-center gap-1 text-xs text-muted-foreground flex-shrink-0" data-testid={`sidebar-alt-votes-${tool.id}`}>
              <ArrowUpCircle className="w-3 h-3" />
              {tool.upvotes}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed" data-testid={`sidebar-alt-bestfor-${tool.id}`}>
            {bestFor}
          </p>
          <div className="flex items-center gap-1 mt-1 flex-wrap">
            <Badge className={`text-[10px] px-1.5 py-0 border w-fit ${getPricingColor(tool.pricingType)} no-default-active-elevate`} data-testid={`sidebar-alt-pricing-${tool.id}`}>
              {formatPricingLabel(tool.pricingType)}
            </Badge>
            {tool.specificCategories && tool.specificCategories.slice(0, 1).map((sc, i) => (
              <Link key={i} href={`${localePath}/tag/${tagSlug((tool as any)._originalSpecificCategories?.[i] || sc)}`}>
                <Badge
                  variant="outline"
                  className="text-[10px] px-1.5 py-0 bg-muted/50 text-muted-foreground border-border/80 dark:bg-muted/30 hover:border-primary/40 hover:text-primary cursor-pointer no-default-active-elevate"
                  data-testid={`sidebar-alt-specific-${tool.id}-${i}`}
                >
                  {sc}
                </Badge>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </Link>
  );
}

function EditableList({ items, onChange, placeholder }: { items: string[]; onChange: (items: string[]) => void; placeholder?: string }) {
  return (
    <div className="space-y-1.5">
      {items.map((item, i) => (
        <div key={i} className="flex items-center gap-1.5">
          <input
            type="text"
            value={item}
            onChange={(e) => {
              const updated = [...items];
              updated[i] = e.target.value;
              onChange(updated);
            }}
            className="flex-1 text-sm px-2 py-1 rounded border border-border bg-background text-foreground"
            placeholder={placeholder}
            data-testid={`input-edit-list-${i}`}
          />
          <button
            onClick={() => onChange(items.filter((_, j) => j !== i))}
            className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 rounded"
            data-testid={`button-remove-list-${i}`}
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      ))}
      <button
        onClick={() => onChange([...items, ""])}
        className="flex items-center gap-1 text-xs text-primary hover:underline mt-1"
        data-testid="button-add-list-item"
      >
        <Plus className="w-3 h-3" /> Add
      </button>
    </div>
  );
}

interface EditState {
  description: string;
  tagline: string;
  pricingDetails: string;
  features: string[];
  useCases: string[];
}

interface FaqItem {
  q: string;
  a: string;
  video?: { url: string; title: string } | null;
}

function stripMarkdown(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1")
    .replace(/^\d+\.\s+/gm, "")
    .replace(/^[-*]\s+/gm, "")
    .replace(/\n{2,}/g, " ")
    .replace(/\n/g, " ")
    .trim();
}

function extractYoutubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : null;
}

function renderFaqMarkdown(text: string): React.ReactNode {
  const lines = text.split("\n");
  const elements: React.ReactNode[] = [];
  let listItems: React.ReactNode[] = [];
  let listType: "ol" | "ul" | null = null;
  let key = 0;

  const boldify = (t: string): React.ReactNode => {
    const parts = t.split(/\*\*([^*]+)\*\*/);
    return parts.map((part, idx) =>
      idx % 2 === 1 ? <strong key={idx}>{part}</strong> : part
    );
  };

  const flushList = () => {
    if (listType === "ol" && listItems.length) {
      elements.push(
        <ol key={key++} className="list-decimal list-inside space-y-1 my-2 pl-1">
          {listItems}
        </ol>
      );
    } else if (listType === "ul" && listItems.length) {
      elements.push(
        <ul key={key++} className="list-disc list-inside space-y-1 my-2 pl-1">
          {listItems}
        </ul>
      );
    }
    listItems = [];
    listType = null;
  };

  for (const line of lines) {
    if (/^#{1,3}\s/.test(line)) {
      flushList();
      elements.push(
        <p key={key++} className="text-xs font-semibold text-foreground mt-3 mb-1 uppercase tracking-wide">
          {line.replace(/^#{1,3}\s+/, "")}
        </p>
      );
    } else if (/^\d+\.\s/.test(line)) {
      if (listType !== "ol") { flushList(); listType = "ol"; }
      const content = line.replace(/^\d+\.\s+/, "");
      listItems.push(
        <li key={key++} className="text-sm text-muted-foreground leading-relaxed">
          {boldify(content)}
        </li>
      );
    } else if (/^[-*]\s/.test(line)) {
      if (listType !== "ul") { flushList(); listType = "ul"; }
      const content = line.replace(/^[-*]\s+/, "");
      listItems.push(
        <li key={key++} className="text-sm text-muted-foreground leading-relaxed">
          {boldify(content)}
        </li>
      );
    } else if (line.trim() === "") {
      flushList();
    } else {
      flushList();
      elements.push(
        <p key={key++} className="text-sm text-muted-foreground leading-relaxed">
          {boldify(line)}
        </p>
      );
    }
  }
  flushList();
  return <>{elements}</>;
}

function isYoutubeUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host === "youtube.com" || host === "youtu.be";
  } catch {
    return false;
  }
}

function YoutubeCard({ video }: { video: { url: string; title: string } }) {
  if (!isYoutubeUrl(video.url)) return null;
  const videoId = extractYoutubeId(video.url);
  return (
    <a
      href={video.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 mt-3 p-2.5 rounded-lg border border-border/60 bg-muted/40 hover:bg-muted transition-colors group"
    >
      {videoId && (
        <div className="relative flex-shrink-0 w-20 h-[46px] rounded overflow-hidden bg-black">
          <img
            src={`https://img.youtube.com/vi/${videoId}/hqdefault.jpg`}
            alt={video.title}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <svg className="w-5 h-5 text-white drop-shadow" fill="currentColor" viewBox="0 0 24 24">
              <path d="M8 5v14l11-7z" />
            </svg>
          </div>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-foreground line-clamp-2 group-hover:text-primary transition-colors">
          {video.title}
        </p>
        <p className="text-[10px] text-muted-foreground mt-0.5">Watch on YouTube</p>
      </div>
    </a>
  );
}

function FaqSection({ tool }: { tool: ToolWithCategory }) {
  const rawFaq = (tool as any).faq as string | null;
  const items: FaqItem[] = React.useMemo(() => {
    if (!rawFaq) return [];
    try {
      const parsed = JSON.parse(rawFaq);
      if (Array.isArray(parsed)) {
        const seen = new Set<string>();
        return parsed.filter(i => {
          if (!i?.q || !i?.a) return false;
          const key = String(i.q).toLowerCase().trim();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      }
    } catch {}
    return [];
  }, [rawFaq]);

  const [openIdx, setOpenIdx] = React.useState<number | null>(null);

  if (items.length === 0) return null;

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(item => ({
      "@type": "Question",
      name: item.q,
      acceptedAnswer: { "@type": "Answer", text: stripMarkdown(item.a) },
    })),
  };

  return (
    <section className="mb-8" aria-label="Frequently asked questions">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqJsonLd) }}
      />
      <h2 className="text-lg font-bold mb-3">Frequently Asked Questions</h2>
      <div className="divide-y divide-border/60 rounded-xl border border-border/60 overflow-hidden">
        {items.map((item, i) => {
          const isMarkdown = /^#{1,3}\s/m.test(item.a) || /^\d+\.\s/m.test(item.a) || /^[-*]\s/m.test(item.a);
          return (
            <div key={i}>
              <button
                onClick={() => setOpenIdx(openIdx === i ? null : i)}
                className="w-full flex items-start justify-between gap-3 px-4 py-3.5 text-left hover:bg-muted/40 transition-colors"
                aria-expanded={openIdx === i}
              >
                <span className="text-sm font-medium text-foreground leading-snug">{item.q}</span>
                <ChevronRight
                  className={`w-4 h-4 text-muted-foreground shrink-0 mt-0.5 transition-transform ${openIdx === i ? "rotate-90" : ""}`}
                />
              </button>
              {openIdx === i && (
                <div className="px-4 pb-4 pt-0">
                  {isMarkdown
                    ? <div>{renderFaqMarkdown(item.a)}</div>
                    : <p className="text-sm text-muted-foreground leading-relaxed">{item.a}</p>
                  }
                  {item.video && <YoutubeCard video={item.video} />}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

function ProsConsSection({ tool }: { tool: ToolWithCategory }) {
  const pros = (tool.pros ?? []) as string[];
  const cons = (tool.cons ?? []) as string[];
  if (pros.length === 0 && cons.length === 0) return null;
  return (
    <section className="mb-8" aria-label="Pros and cons">
      <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
        <ThumbsUp className="w-5 h-5 text-primary" />
        Pros &amp; Cons
      </h2>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {pros.length > 0 && (
          <div className="rounded-xl border border-emerald-200/70 bg-emerald-50/40 dark:border-emerald-500/20 dark:bg-emerald-500/5 p-4">
            <div className="flex items-center gap-1.5 mb-3">
              <ThumbsUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 uppercase tracking-wide">Pros</span>
            </div>
            <ul className="space-y-2">
              {pros.map((pro, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-foreground/80">
                  <CheckCircle2 className="w-4 h-4 text-emerald-500 mt-0.5 shrink-0" />
                  <span>{pro}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {cons.length > 0 && (
          <div className="rounded-xl border border-red-200/70 bg-red-50/40 dark:border-red-500/20 dark:bg-red-500/5 p-4">
            <div className="flex items-center gap-1.5 mb-3">
              <ThumbsDown className="w-3.5 h-3.5 text-red-500 dark:text-red-400" />
              <span className="text-xs font-semibold text-red-600 dark:text-red-400 uppercase tracking-wide">Cons</span>
            </div>
            <ul className="space-y-2">
              {cons.map((con, i) => (
                <li key={i} className="flex items-start gap-2 text-sm text-foreground/80">
                  <X className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
                  <span>{con}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}

export default function ToolDetail() {
  const params = useParams<{ slug: string; locale?: string }>();
  const year = new Date().getFullYear();
  const { locale, isLocalized, localePath } = useLocale(params);
  const t = getUIStrings(locale);

  const [editing, setEditing] = useState(false);
  const [editData, setEditData] = useState<EditState | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [admin, setAdmin] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const [regenMessage, setRegenMessage] = useState<string | null>(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [altAtBottom, setAltAtBottom] = useState(false);
  const altScrollRef = useRef<HTMLDivElement>(null);

  const handleAltScroll = useCallback(() => {
    const el = altScrollRef.current;
    if (!el) return;
    setAltAtBottom(el.scrollHeight - el.scrollTop <= el.clientHeight + 4);
  }, []);

  useEffect(() => {
    try {
      const flag = localStorage.getItem("nixron_admin") === "1";
      setAdmin(flag && !isLocalized);
    } catch {
      setAdmin(false);
    }
  }, [isLocalized]);

  const handleRegenerate = useCallback(async (toolId: number) => {
    setRegenerating(true);
    setRegenMessage("Starting...");
    try {
      const res = await fetch(`/api/admin/tools/${toolId}/regenerate`, { method: "POST" });
      if (!res.body) throw new Error("No stream");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data: ")) continue;
          try {
            const evt = JSON.parse(line.slice(6));
            if (evt.message) setRegenMessage(evt.message);
            if (evt.type === "done") {
              queryClient.invalidateQueries({ queryKey: ["/api/tools", params.slug, locale ?? "en"] });
              queryClient.invalidateQueries({ queryKey: ["/api/tools", params.slug, "related", locale ?? "en"] });
            }
          } catch {}
        }
      }
    } catch (err) {
      setRegenMessage("Regeneration failed.");
    } finally {
      setRegenerating(false);
      setRegenMessage(null);
    }
  }, [params.slug, locale]);

  const startEdit = useCallback((tool: ToolWithCategory) => {
    setEditData({
      description: tool.description,
      tagline: tool.tagline,
      pricingDetails: tool.pricingDetails || "",
      features: [...(tool.features || [])],
      useCases: [...(tool.useCases || [])],
    });
    setEditing(true);
  }, []);

  const cancelEdit = useCallback(() => {
    setEditing(false);
    setEditData(null);
  }, []);

  const { data: tool, isLoading } = useQuery<ToolWithCategory>({
    queryKey: ["/api/tools", params.slug, locale ?? "en"],
    queryFn: () =>
      fetch(isLocalized ? `/api/tools/${params.slug}?locale=${locale}` : `/api/tools/${params.slug}`)
        .then((r) => { if (!r.ok) throw new Error("Tool not found"); return r.json(); }),
    staleTime: 60_000,
  });

  const { data: relatedTools } = useQuery<ToolWithCategory[]>({
    queryKey: ["/api/tools", params.slug, "related", locale ?? "en"],
    queryFn: () =>
      fetch(isLocalized ? `/api/tools/${params.slug}/related?locale=${locale}` : `/api/tools/${params.slug}/related`)
        .then((r) => { if (!r.ok) throw new Error("Failed to fetch related"); return r.json(); }),
    enabled: !!tool,
    staleTime: 120_000,
  });

  const jsonLd = useMemo(() => {
    if (!tool) return undefined;
    const base = window.location.origin;

    const graph: Record<string, unknown>[] = [
      {
        "@type": "SoftwareApplication",
        "name": tool.name,
        "description": tool.description,
        "url": tool.websiteUrl,
        "applicationCategory": tool.category?.name ? `${tool.category.name} AI Tool` : "AI Tool",
        "operatingSystem": "Web",
        "image": tool.screenshotUrl ? `${base}${tool.screenshotUrl}` : undefined,
        "offers": mapPricingToSchemaOffers(tool),
        "featureList": tool.features?.join(", "),
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": t.home, "item": `${base}${localePath}/` },
          ...(tool.category ? [{ "@type": "ListItem", "position": 2, "name": tool.category.name, "item": `${base}${localePath}/category/${tool.category.slug}` }] : []),
          { "@type": "ListItem", "position": tool.category ? 3 : 2, "name": tool.name, "item": `${base}${localePath}/tools/${tool.slug}` },
        ],
      },
      {
        "@type": "WebPage",
        "name": tool.name,
        "description": tool.description.length > 155 ? (tool.description.lastIndexOf(" ", 155) > 0 ? tool.description.slice(0, tool.description.lastIndexOf(" ", 155)) + "..." : tool.description.slice(0, 155) + "...") : tool.description,
        "url": `${base}${localePath}/tools/${tool.slug}`,
        "isPartOf": { "@type": "WebSite", "name": "Nixron", "url": base },
      },
    ];

    return { "@context": "https://schema.org", "@graph": graph };
  }, [tool, year, localePath, t]);

  const hreflangLinks = useMemo(() => {
    if (!tool) return [];
    return [
      { hreflang: "x-default", href: `/tools/${tool.slug}` },
      { hreflang: "en", href: `/tools/${tool.slug}` },
      ...SUPPORTED_LOCALES.map((loc) => ({
        hreflang: LOCALE_META[loc].hreflang,
        href: `/${LOCALE_META[loc].urlSlug}/tools/${tool.slug}`,
      })),
    ];
  }, [tool]);

  useSEO({
    title: tool ? tool.name : "Loading...",
    bareTitle: true,
    description: tool ? (tool.description.length > 155 ? (tool.description.lastIndexOf(" ", 155) > 0 ? tool.description.slice(0, tool.description.lastIndexOf(" ", 155)) + "..." : tool.description.slice(0, 155) + "...") : tool.description) : undefined,
    canonical: tool ? `${localePath}/tools/${tool.slug}` : undefined,
    ogImage: tool?.screenshotUrl || undefined,
    ogType: "article",
    jsonLd,
    hreflangLinks,
  });

  const upvoteMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/tools/${tool!.id}/upvote`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", params.slug] });
    },
  });

  const saveMutation = useMutation({
    mutationFn: async (data: EditState) => {
      const res = await apiRequest("PUT", `/api/admin/tools/${tool!.id}`, {
        description: data.description,
        tagline: data.tagline,
        pricingDetails: data.pricingDetails || null,
        features: data.features.filter(f => f.trim()),
        useCases: data.useCases.filter(u => u.trim()),
      });
      return res.json();
    },
    onSuccess: () => {
      setSaveError(null);
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
      queryClient.invalidateQueries({ queryKey: ["/api/tools", params.slug] });
      setEditing(false);
      setEditData(null);
    },
    onError: (err: Error) => {
      setSaveError(err.message || "Save failed");
    },
  });

  if (isLoading) {
    return (
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <Skeleton className="h-5 w-48 mb-6" />
        <Skeleton className="h-9 w-64 mb-3" />
        <Skeleton className="h-4 w-96 mb-6" />
        <div className="flex gap-3 mb-8">
          <Skeleton className="h-7 w-20 rounded-full" />
          <Skeleton className="h-7 w-24 rounded-full" />
          <Skeleton className="h-7 w-28 rounded-full" />
        </div>
        <Skeleton className="aspect-video rounded-xl mb-8" />
        <Skeleton className="h-4 w-full mb-2" />
        <Skeleton className="h-4 w-4/5 mb-2" />
        <Skeleton className="h-4 w-3/5" />
      </main>
    );
  }

  if (!tool) {
    return (
      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-20 text-center">
        <h2 className="text-xl font-semibold mb-2">{t.toolNotFound}</h2>
        <p className="text-muted-foreground mb-4">{t.toolNotFoundDesc}</p>
        <Link href={`${localePath}/`}>
          <Button data-testid="button-go-home">{t.goHome}</Button>
        </Link>
      </main>
    );
  }

  const sidebarTools = relatedTools?.slice(0, 10) || [];

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <nav aria-label="Breadcrumb" className="mb-3" data-testid="nav-breadcrumb">
        <ol className="flex items-center gap-1.5 text-sm text-muted-foreground flex-wrap">
          <li>
            <Link href={`${localePath}/`} className="hover:text-foreground transition-colors" data-testid="breadcrumb-home">{t.home}</Link>
          </li>
          {tool.category && (
            <>
              <li><ChevronRight className="w-3.5 h-3.5" /></li>
              <li>
                <Link href={`${localePath}/category/${tool.category.slug}`} className="hover:text-foreground transition-colors" data-testid="breadcrumb-category">{tool.category.name}</Link>
              </li>
            </>
          )}
          <li><ChevronRight className="w-3.5 h-3.5" /></li>
          <li>
            <span className="text-foreground font-medium" aria-current="page" data-testid="breadcrumb-current">{tool.name}</span>
          </li>
        </ol>
      </nav>

      <div className="flex flex-col lg:flex-row gap-8">
        <div className="flex-1 min-w-0">
          <article itemScope itemType="https://schema.org/SoftwareApplication">
            <meta itemProp="applicationCategory" content={tool.category?.name ? `${tool.category.name} AI Tool` : "AI Tool"} />
            <meta itemProp="operatingSystem" content="Web" />

            <header className="mb-6">
              <div className="flex items-start gap-3 mb-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h1 className="text-2xl sm:text-3xl font-bold tracking-tight" itemProp="name" data-testid="text-tool-title">{tool.name}</h1>
                  {tool.isVerified && (
                    <div className="flex items-center gap-1 mt-0.5" data-testid="badge-verified">
                      <span className="inline-flex items-center gap-1 text-sm font-medium text-blue-500">
                        <BadgeCheck className="w-4.5 h-4.5 fill-blue-500 text-white" />
                        Verified
                      </span>
                      <div className="relative group">
                        <Info className="w-3.5 h-3.5 text-muted-foreground cursor-help" />
                        <div className="absolute left-1/2 -translate-x-1/2 bottom-full mb-2 px-3 py-2 rounded-lg bg-popover border border-border shadow-lg text-xs text-popover-foreground w-56 text-center opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 pointer-events-none">
                          This tool has been verified by our editorial team.
                          <div className="absolute left-1/2 -translate-x-1/2 top-full w-2 h-2 bg-popover border-r border-b border-border rotate-45 -mt-1" />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                {tool.status && tool.status !== "launched" && (
                  <Badge className={`text-xs mt-1.5 border ${getStatusColor(tool.status)}`} data-testid="badge-tool-status">
                    {formatStatusLabel(tool.status)}
                  </Badge>
                )}
                {admin && !editing && (
                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      onClick={() => handleRegenerate(tool.id)}
                      disabled={regenerating}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-orange-400/30 bg-orange-400/5 hover:bg-orange-400/10 text-orange-500 transition-colors text-sm font-medium disabled:opacity-60 disabled:cursor-not-allowed"
                      title={regenerating ? (regenMessage ?? "Regenerating...") : "Regenerate tool data with AI"}
                    >
                      <RefreshCw className={`w-4 h-4 ${regenerating ? "animate-spin" : ""}`} />
                      {regenerating ? (regenMessage ?? "Regenerating...") : "Regenerate"}
                    </button>
                    <button
                      onClick={() => startEdit(tool)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/30 bg-primary/5 hover:bg-primary/10 text-primary transition-colors text-sm font-medium"
                      data-testid="button-edit-tool"
                    >
                      <Pencil className="w-4 h-4" />
                      Edit
                    </button>
                  </div>
                )}
                {editing && (
                  <div className="flex items-center gap-2 ml-auto">
                    {saveError && <span className="text-xs text-red-500">{saveError}</span>}
                    <Button
                      size="sm"
                      onClick={() => { setSaveError(null); editData && saveMutation.mutate(editData); }}
                      disabled={saveMutation.isPending}
                      className="text-xs gap-1.5"
                      data-testid="button-save-edit"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saveMutation.isPending ? "Saving..." : "Save"}
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={cancelEdit}
                      className="text-xs gap-1.5"
                      data-testid="button-cancel-edit"
                    >
                      <X className="w-3.5 h-3.5" />
                      Cancel
                    </Button>
                  </div>
                )}
              </div>
              {editing && editData ? (
                <input
                  type="text"
                  value={editData.tagline}
                  onChange={(e) => setEditData({ ...editData, tagline: e.target.value })}
                  className="w-full text-muted-foreground mb-4 px-2 py-1 rounded border border-border bg-background text-sm"
                  data-testid="input-edit-tagline"
                />
              ) : (
                <p className="text-muted-foreground mb-4" data-testid="text-tool-tagline-detail">{tool.tagline}</p>
              )}

              <div className="flex flex-col gap-2.5 mb-5" data-testid="tool-metadata">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground shrink-0">{t.pricingModel}:</span>
                  <Badge className={`border ${getPricingColor(tool.pricingType)} no-default-active-elevate`} data-testid="badge-pricing-model">
                    {formatPricingLabel(tool.pricingType)}
                  </Badge>
                  {tool.pricingDetails && (
                    <span className="text-xs text-muted-foreground" itemProp="offers" itemScope itemType="https://schema.org/Offer">
                      <meta itemProp="priceCurrency" content="USD" />
                      <meta itemProp="description" content={tool.pricingDetails} />
                      {getStartingPrice(tool.pricingDetails, tool.pricingType) && (
                        <span>{t.fromPrice} {getStartingPrice(tool.pricingDetails, tool.pricingType)}</span>
                      )}
                    </span>
                  )}
                  {tool.hasFreeTrialOption && (
                    <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400" data-testid="badge-free-trial">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {t.freeTrialAvailable}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-muted-foreground shrink-0">{t.categoryLabel}:</span>
                  {tool.category && (
                    <Link href={`${localePath}/category/${tool.category.slug}`}>
                      <Badge variant="outline" className="cursor-pointer text-xs" data-testid="badge-tool-category">
                        {tool.category.name}
                      </Badge>
                    </Link>
                  )}
                  {tool.specificCategories && tool.specificCategories.length > 0 && (
                    tool.specificCategories.map((sc, i) => (
                      <Link key={i} href={`${localePath}/tag/${tagSlug((tool as any)._originalSpecificCategories?.[i] || sc)}`}>
                        <Badge
                          variant="outline"
                          className="text-[11px] px-2 py-0.5 bg-muted/50 text-muted-foreground border-border/80 dark:bg-muted/30 hover:border-primary/40 hover:text-primary cursor-pointer no-default-active-elevate"
                          data-testid={`badge-tag-${i}`}
                        >
                          {sc}
                        </Badge>
                      </Link>
                    ))
                  )}
                </div>
              </div>

            </header>

            {!tool.screenshotUrl && (
              <div className="flex flex-wrap items-center gap-3 mb-6">
                <a href={tool.websiteUrl} target="_blank" rel="nofollow noopener noreferrer" itemProp="url">
                  <Button className="bg-primary text-primary-foreground font-semibold gap-2 rounded-xl" data-testid="button-visit-tool">
                    {t.visitTool(tool.name)}
                    <ExternalLink className="w-4 h-4" />
                  </Button>
                </a>
                {tool.status !== "waitlist" ? (
                  <button
                    onClick={() => upvoteMutation.mutate()}
                    disabled={upvoteMutation.isPending}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white transition-all text-sm font-semibold shadow-sm"
                    data-testid="button-upvote-detail"
                  >
                    <ArrowUpCircle className="w-4 h-4" />
                    <span>{t.upvote}</span>
                    <span className="opacity-80">({tool.upvotes})</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-orange-200 bg-orange-50 text-sm font-medium text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-400">
                    {t.joinWaitlist}
                  </div>
                )}
              </div>
            )}

            <div className={`mb-8 ${tool.screenshotUrl ? 'flex flex-col md:flex-row gap-6 items-start' : ''}`}>
              {tool.screenshotUrl && (
                <div className="w-full md:w-1/2 flex-shrink-0">
                  <figure className="rounded-xl overflow-hidden border border-zinc-300 dark:border-zinc-600 bg-card shadow-sm aspect-video relative">
                    {!imgLoaded && (
                      <div className="absolute inset-0 bg-muted animate-pulse" />
                    )}
                    <img
                      src={tool.screenshotUrl}
                      alt={`${tool.name} interface screenshot`}
                      className={`w-full h-full object-cover object-top transition-opacity duration-300 ${imgLoaded ? 'opacity-100' : 'opacity-0'}`}
                      data-testid="img-tool-screenshot"
                      itemProp="image"
                      loading="eager"
                      onLoad={() => setImgLoaded(true)}
                    />
                  </figure>
                  <div className="flex flex-wrap items-center gap-3 mt-4">
                    <a href={tool.websiteUrl} target="_blank" rel="nofollow noopener noreferrer" itemProp="url">
                      <Button className="bg-primary text-primary-foreground font-semibold gap-2 rounded-xl" data-testid="button-visit-tool">
                        {t.visitTool(tool.name)}
                        <ExternalLink className="w-4 h-4" />
                      </Button>
                    </a>
                    {tool.status !== "waitlist" ? (
                      <button
                        onClick={() => upvoteMutation.mutate()}
                        disabled={upvoteMutation.isPending}
                        className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-red-500 hover:bg-red-600 text-white transition-all text-sm font-semibold shadow-sm"
                        data-testid="button-upvote-detail"
                      >
                        <ArrowUpCircle className="w-4 h-4" />
                        <span>{t.upvote}</span>
                        <span className="opacity-80">({tool.upvotes})</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-orange-200 bg-orange-50 text-sm font-medium text-orange-700 dark:border-orange-500/30 dark:bg-orange-500/10 dark:text-orange-400">
                        {t.joinWaitlist}
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className={tool.screenshotUrl ? 'w-full md:w-1/2' : 'w-full'}>
                {editing && editData ? (
                  <textarea
                    value={editData.description}
                    onChange={(e) => setEditData({ ...editData, description: e.target.value })}
                    className="w-full text-sm text-muted-foreground leading-relaxed px-3 py-2 rounded-lg border border-border bg-background min-h-[120px] resize-y"
                    data-testid="input-edit-description"
                  />
                ) : (
                  <p className="text-sm text-muted-foreground leading-relaxed" itemProp="description" data-testid="text-tool-description">
                    {tool.description}
                  </p>
                )}
              </div>
            </div>

            {(editing || (tool.features && tool.features.length > 0)) && (
              <section className="mb-8" aria-label={t.keyFeatures}>
                <h2 className="text-lg font-bold mb-3">{t.keyFeatures}</h2>
                {editing && editData ? (
                  <EditableList items={editData.features} onChange={(features) => setEditData({ ...editData, features })} placeholder="Feature" />
                ) : (
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2" data-testid="list-features">
                    {tool.features!.map((feature, i) => (
                      <li key={i} className="flex items-start gap-2 text-sm text-muted-foreground">
                        <Check className="w-4 h-4 text-primary mt-0.5 flex-shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            {(editing || tool.pricingDetails) && (
              <section className="mb-8" aria-label={t.pricing} data-testid="section-pricing">
                <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
                  <DollarSign className="w-5 h-5 text-primary" />
                  {t.pricing}
                </h2>
                <div className="rounded-xl border border-border/60 bg-card p-4">
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <Badge className={`border ${getPricingColor(tool.pricingType)} no-default-active-elevate`}>
                      {formatPricingLabel(tool.pricingType)}
                    </Badge>
                    {tool.hasFreeTrialOption && (
                      <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/20 no-default-active-elevate text-xs">
                        {t.freeTrialBadge}
                      </Badge>
                    )}
                  </div>
                  {editing && editData ? (
                    <input
                      type="text"
                      value={editData.pricingDetails}
                      onChange={(e) => setEditData({ ...editData, pricingDetails: e.target.value })}
                      className="w-full text-sm px-2 py-1 rounded border border-border bg-background text-foreground"
                      data-testid="input-edit-pricing"
                    />
                  ) : (
                    <ul className="space-y-1.5" data-testid="text-pricing-details">
                      {tool.pricingDetails!.split(/\.\s+/).map(s => s.trim()).filter(Boolean).map((sentence, i) => (
                        <li key={i} className="text-sm text-muted-foreground leading-relaxed flex items-start gap-2">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-muted-foreground/40 shrink-0" />
                          <span>{sentence}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </section>
            )}
          </article>

          {(editing || (tool.useCases && tool.useCases.length > 0)) && (
            <section className="mb-8" aria-label={t.bestFor} data-testid="section-use-cases">
              <h2 className="text-lg font-bold mb-3 flex items-center gap-2">
                <Users className="w-5 h-5 text-primary" />
                {t.whoIsBestFor(tool.name)}
              </h2>
              {editing && editData ? (
                <EditableList items={editData.useCases} onChange={(useCases) => setEditData({ ...editData, useCases })} placeholder="Use case" />
              ) : (
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {tool.useCases!.map((useCase, i) => (
                    <li key={i} className="rounded-xl border border-border/60 bg-card p-3.5 text-sm text-muted-foreground" data-testid={`text-use-case-${i}`}>
                      {useCase}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <ProsConsSection tool={tool} />

          <FaqSection tool={tool} />

        </div>

        <aside className="w-full lg:w-72 flex-shrink-0" data-testid="sidebar-alternatives">
          <div className="lg:sticky lg:top-20 lg:z-10">
            <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground mb-3" data-testid="text-sidebar-heading">{t.alternativesFor(tool.name)}</h3>
            {sidebarTools.length > 0 ? (
              <div className="relative">
                <div
                  ref={altScrollRef}
                  onScroll={handleAltScroll}
                  className="max-h-[580px] overflow-y-auto hide-scrollbar"
                  style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                >
                  <div className="space-y-2.5">
                    {sidebarTools.map((rt) => {
                      const [s1, s2] = [tool.slug, rt.slug].sort();
                      return (
                        <div key={rt.id}>
                          <AlternativeToolCard tool={rt} localePath={localePath} />
                          <Link href={`${localePath}/compare/${s1}-vs-${s2}`}>
                            <div className="flex items-center gap-1.5 px-3 py-1.5 mt-1 text-[11px] text-muted-foreground hover:text-primary transition-colors cursor-pointer" data-testid={`link-sidebar-compare-${rt.slug}`}>
                              <GitCompareArrows className="w-3 h-3" />
                              {tool.name} vs {rt.name}
                            </div>
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                </div>
                {sidebarTools.length > 4 && !altAtBottom && (
                  <div className="flex items-center justify-center gap-1.5 pt-2 pb-0.5">
                    <div className="flex-1 h-px bg-border/50" />
                    <span className="text-[10px] text-muted-foreground/70 flex items-center gap-1 shrink-0">
                      <ChevronRight className="w-3 h-3 rotate-90" />
                      {sidebarTools.length - 4} more
                    </span>
                    <div className="flex-1 h-px bg-border/50" />
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-border/60 bg-muted/30 p-4 text-center" data-testid="sidebar-no-alternatives">
                <p className="text-sm text-muted-foreground mb-3">{t.noAlternativesFound}</p>
                {tool.category && (
                  <Link href={`${localePath}/category/${tool.category.slug}`}>
                    <span className="text-xs text-primary font-medium hover:underline" data-testid="link-sidebar-browse-category">
                      {t.browseCategoryTools(tool.category.name)}
                    </span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </aside>
      </div>
    </main>
  );
}
