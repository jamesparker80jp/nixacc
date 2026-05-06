import { Link, useLocation } from "wouter";
import { ArrowUpCircle, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useMutation } from "@tanstack/react-query";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { getPricingColor, formatPricingLabel } from "@/lib/pricing-utils";
import { getUIStrings } from "@/lib/ui-translations";
import type { ToolWithCategory } from "@shared/schema";

function tagSlug(tag: string): string {
  return tag.toLowerCase().replace(/[^a-z0-9\s-]/g, "").replace(/\s+/g, "-").replace(/-+/g, "-").trim();
}

export default function ToolCard({ tool, locale }: { tool: ToolWithCategory; locale?: string | null }) {
  const [, navigate] = useLocation();
  const t = getUIStrings(locale ?? null);
  const upvoteMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", `/api/tools/${tool.id}/upvote`);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/tools"] });
    },
  });

  const toolHref = locale ? `/${locale === "pt-BR" ? "pt-br" : locale}/tools/${tool.slug}` : `/tools/${tool.slug}`;
  const catHref = locale && tool.category ? `/${locale === "pt-BR" ? "pt-br" : locale}/category/${tool.category.slug}` : tool.category ? `/category/${tool.category.slug}` : null;

  const statusLabel = tool.status === "waitlist" ? t.waitlist : tool.status === "beta" ? t.beta : t.research;

  return (
    <article className="group relative rounded-xl border border-border/60 bg-card overflow-visible transition-all duration-300 ease-out shadow-sm hover:shadow-lg hover:-translate-y-1 h-entry flex flex-row sm:flex-col" itemScope itemType="https://schema.org/SoftwareApplication" data-testid={`card-tool-${tool.id}`}>
      <Link href={toolHref} className="u-url flex-shrink-0 self-center sm:self-auto" data-testid={`link-tool-${tool.id}`}>
        <div className="w-28 h-24 sm:w-auto sm:h-auto sm:aspect-[16/10] overflow-hidden rounded-l-xl sm:rounded-l-none sm:rounded-t-xl bg-muted relative">
          {tool.screenshotUrl ? (
            <img
              src={tool.screenshotUrl}
              alt={`${tool.name} screenshot`}
              className="w-full h-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105"
              loading="lazy"
              width={400}
              height={250}
              decoding="async"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/10 to-primary/5 dark:from-primary/20 dark:to-primary/5">
              <span className="text-xl sm:text-3xl font-bold text-primary/40">{tool.name[0]}</span>
            </div>
          )}
          <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-card/40 to-transparent pointer-events-none hidden sm:block" />
          <div className="absolute top-2.5 right-2.5 flex gap-1.5 hidden sm:flex">
            {tool.status && tool.status !== "launched" && (
              <Badge className={`text-[10px] font-medium backdrop-blur-sm ${tool.status === "waitlist" ? "bg-orange-50/90 text-orange-700 border-orange-200/80 dark:bg-orange-500/20 dark:text-orange-400 dark:border-orange-500/30" : "bg-purple-50/90 text-purple-700 border-purple-200/80 dark:bg-purple-500/20 dark:text-purple-400 dark:border-purple-500/30"}`} data-testid={`badge-status-${tool.id}`}>
                {statusLabel}
              </Badge>
            )}
            {tool.isFeatured && (
              <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-medium backdrop-blur-sm">{t.featured}</Badge>
            )}
          </div>
        </div>
      </Link>

      <div className="p-3 sm:p-4 sm:pt-3 flex-1 min-w-0 flex flex-col justify-center sm:justify-start">
        <div className="flex items-start justify-between gap-2 mb-0.5 sm:mb-1.5">
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1.5">
              <Link href={toolHref}>
                <h2 className="font-semibold text-sm sm:text-[15px] truncate p-name group-hover:text-primary transition-colors duration-200" itemProp="name" data-testid={`text-tool-name-${tool.id}`}>
                  {tool.name}
                </h2>
              </Link>
              {tool.websiteUrl && (
                <a
                  href={tool.websiteUrl}
                  target="_blank"
                  rel="nofollow noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="text-muted-foreground/70 hover:text-primary transition-colors duration-200 flex-shrink-0"
                  data-testid={`link-external-${tool.id}`}
                >
                  <ExternalLink className="w-3.5 sm:w-4 h-3.5 sm:h-4" />
                </a>
              )}
              <div className="flex gap-1 sm:hidden flex-shrink-0">
                {tool.status && tool.status !== "launched" && (
                  <Badge className={`text-[9px] px-1 py-0 font-medium ${tool.status === "waitlist" ? "bg-orange-50/90 text-orange-700 border-orange-200/80 dark:bg-orange-500/20 dark:text-orange-400 dark:border-orange-500/30" : "bg-purple-50/90 text-purple-700 border-purple-200/80 dark:bg-purple-500/20 dark:text-purple-400 dark:border-purple-500/30"}`} data-testid={`badge-status-mobile-${tool.id}`}>
                    {statusLabel}
                  </Badge>
                )}
                {tool.isFeatured && (
                  <Badge className="bg-primary/10 text-primary border-primary/20 text-[9px] px-1 py-0 font-medium">{t.featured}</Badge>
                )}
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-muted-foreground sm:line-clamp-2 mb-1.5 sm:mb-3 leading-[1.6] p-summary" itemProp="description" data-testid={`text-tool-tagline-${tool.id}`}>
          {(locale && (tool as any).translations?.[locale]?.tagline) || tool.tagline}
        </p>

        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 sm:gap-1.5 flex-wrap">
            {tool.category && catHref && (
              <Link href={catHref}>
                <Badge variant="outline" className="text-[10px] px-1.5 sm:px-2 py-0 sm:py-0.5 cursor-pointer font-medium" data-testid={`badge-category-${tool.id}`}>
                  {tool.category.name}
                </Badge>
              </Link>
            )}
            <Badge className={`text-[10px] px-1.5 sm:px-2 py-0 sm:py-0.5 border font-medium ${getPricingColor(tool.pricingType)} no-default-active-elevate`} data-testid={`badge-pricing-${tool.id}`}>
              {formatPricingLabel(tool.pricingType)}
            </Badge>
          </div>

          {tool.status !== "waitlist" && (
            <button
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                upvoteMutation.mutate();
              }}
              disabled={upvoteMutation.isPending}
              className="flex items-center gap-1 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-md bg-muted/80 text-muted-foreground hover:text-primary hover:bg-primary/10 transition-all duration-200 text-xs dark:bg-muted dark:hover:bg-primary/15 dark:hover:text-primary"
              data-testid={`button-upvote-${tool.id}`}
            >
              <ArrowUpCircle className="w-3 sm:w-3.5 h-3 sm:h-3.5" />
              <span className="font-semibold tabular-nums">{tool.upvotes}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
