import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { Sun, Moon, Menu, X, Globe, Check } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { SUPPORTED_LOCALES, LOCALE_META, isSupportedLocale } from "@/hooks/use-locale";
import logoPng from "@assets/nixron-logo.png";

type PageType = "home" | "tool" | "category" | "categories" | "tag" | "tags" | "compare";

interface PageInfo {
  type: PageType;
  slug: string;
  locale: string | null;
}

function parsePageInfo(location: string): PageInfo | null {
  if (location !== "/" && location.endsWith("/")) {
    location = location.slice(0, -1);
  }
  const localePattern = "([a-z]{2}(?:-[a-z]{2})?)";

  const localizedToolMatch = location.match(new RegExp(`^/${localePattern}/tools/([^/]+)`, "i"));
  if (localizedToolMatch) return { type: "tool", locale: localizedToolMatch[1], slug: localizedToolMatch[2] };
  const toolMatch = location.match(/^\/tools\/([^/]+)/);
  if (toolMatch) return { type: "tool", locale: null, slug: toolMatch[1] };

  const localizedCatMatch = location.match(new RegExp(`^/${localePattern}/category/([^/]+)`, "i"));
  if (localizedCatMatch) return { type: "category", locale: localizedCatMatch[1], slug: localizedCatMatch[2] };
  const catMatch = location.match(/^\/category\/([^/]+)/);
  if (catMatch) return { type: "category", locale: null, slug: catMatch[1] };

  const localizedTagMatch = location.match(new RegExp(`^/${localePattern}/tag/([^/]+)`, "i"));
  if (localizedTagMatch) return { type: "tag", locale: localizedTagMatch[1], slug: localizedTagMatch[2] };
  const tagMatch = location.match(/^\/tag\/([^/]+)/);
  if (tagMatch) return { type: "tag", locale: null, slug: tagMatch[1] };

  const localizedCompareMatch = location.match(new RegExp(`^/${localePattern}/compare/(.+)`, "i"));
  if (localizedCompareMatch) return { type: "compare", locale: localizedCompareMatch[1], slug: localizedCompareMatch[2] };
  const compareMatch = location.match(/^\/compare\/(.+)/);
  if (compareMatch) return { type: "compare", locale: null, slug: compareMatch[1] };

  const localizedCategoriesMatch = location.match(new RegExp(`^/${localePattern}/categories$`, "i"));
  if (localizedCategoriesMatch) return { type: "categories", locale: localizedCategoriesMatch[1], slug: "" };
  if (location === "/categories") return { type: "categories", locale: null, slug: "" };

  const localizedTagsMatch = location.match(new RegExp(`^/${localePattern}/tags$`, "i"));
  if (localizedTagsMatch) return { type: "tags", locale: localizedTagsMatch[1], slug: "" };
  if (location === "/tags") return { type: "tags", locale: null, slug: "" };

  const localizedHomeMatch = location.match(new RegExp(`^/${localePattern}$`, "i"));
  if (localizedHomeMatch && isSupportedLocale(localizedHomeMatch[1])) return { type: "home", locale: localizedHomeMatch[1], slug: "" };
  if (location === "/") return { type: "home", locale: null, slug: "" };

  return null;
}

function buildLocalizedHref(pageInfo: PageInfo, urlSlug: string | null): string {
  const prefix = urlSlug ? `/${urlSlug}` : "";
  switch (pageInfo.type) {
    case "home":
      return prefix || "/";
    case "tool":
      return `${prefix}/tools/${pageInfo.slug}`;
    case "category":
      return `${prefix}/category/${pageInfo.slug}`;
    case "tag":
      return `${prefix}/tag/${pageInfo.slug}`;
    case "compare":
      return `${prefix}/compare/${pageInfo.slug}`;
    case "categories":
      return `${prefix}/categories`;
    case "tags":
      return `${prefix}/tags`;
    default:
      return prefix || "/";
  }
}

export default function Header() {
  const [location] = useLocation();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef<HTMLDivElement>(null);

  const pageInfo = parsePageInfo(location);
  const activeLocale = pageInfo?.locale?.toLowerCase() ?? "en";

  useEffect(() => {
    if (!langOpen) return;
    function handleClick(e: MouseEvent) {
      if (langRef.current && !langRef.current.contains(e.target as Node)) {
        setLangOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [langOpen]);

  const allLangs = [
    { key: "en", label: "English", flag: "\u{1F1EC}\u{1F1E7}", urlSlug: null },
    ...SUPPORTED_LOCALES.map((loc) => ({
      key: loc === "pt-BR" ? "pt-br" : loc,
      label: LOCALE_META[loc].label,
      flag: LOCALE_META[loc].flag,
      urlSlug: LOCALE_META[loc].urlSlug,
    })),
  ];

  const isAdmin = location.startsWith("/admin");

  const currentLocaleSlug = pageInfo?.locale
    ? (pageInfo.locale === "pt-BR" ? "pt-br" : pageInfo.locale.toLowerCase())
    : null;
  const navPrefix = currentLocaleSlug && isSupportedLocale(currentLocaleSlug) ? `/${currentLocaleSlug}` : "";

  const isHomeActive = location === "/" || pageInfo?.type === "home";
  const isCategoriesActive = location.includes("/categor");
  const isTagsActive = location.includes("/tag");

  return (
    <header className="relative z-50 border-b border-border/60 bg-background">
      <div className="h-[2px] w-full bg-gradient-to-r from-primary/80 via-primary to-primary/60" />
      <div className="max-w-7xl mx-auto flex items-center justify-between gap-4 px-4 sm:px-6 h-16 sm:h-20">
        <a href={navPrefix || "/"} data-testid="link-home">
          <img src={logoPng} alt="Nixron" className="h-11 sm:h-14 w-auto rounded-sm" width={180} height={56} />
        </a>

        <div className="flex items-center gap-2 sm:gap-4">
          <nav className="hidden md:flex items-center gap-1 text-sm font-medium" data-testid="nav-main">
            <Link
              href={navPrefix || "/"}
              className={`relative px-3 py-2 rounded-md transition-colors ${isHomeActive ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"}`}
              data-testid="link-nav-home"
            >
              Home
              {isHomeActive && <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-primary" />}
            </Link>
            <Link
              href={`${navPrefix}/categories`}
              className={`relative px-3 py-2 rounded-md transition-colors ${isCategoriesActive ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"}`}
              data-testid="link-nav-categories"
            >
              Categories
              {isCategoriesActive && <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-primary" />}
            </Link>
            <Link
              href={`${navPrefix}/tags`}
              className={`relative px-3 py-2 rounded-md transition-colors ${isTagsActive ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"}`}
              data-testid="link-nav-tags"
            >
              Tags
              {isTagsActive && <span className="absolute bottom-0 left-3 right-3 h-[2px] rounded-full bg-primary" />}
            </Link>
          </nav>

          {!isAdmin && (
          <div className="relative" ref={langRef}>
            <button
              onClick={() => setLangOpen((v) => !v)}
              className="p-2 rounded-md transition-colors text-muted-foreground hover:text-foreground hover:bg-muted/60"
              data-testid="button-lang-toggle"
              aria-label="Change language"
            >
              <Globe className="w-[18px] h-[18px]" />
            </button>

            <div
              className={`absolute right-0 top-full mt-2 w-52 rounded-md border border-border bg-popover shadow-md z-50 py-1 transition-all duration-200 origin-top-right ${
                langOpen ? "opacity-100 scale-100 pointer-events-auto" : "opacity-0 scale-95 pointer-events-none"
              }`}
              aria-hidden={!langOpen}
              data-testid="lang-dropdown"
            >
              {allLangs.map(({ key, label, flag, urlSlug }) => {
                const isActive = activeLocale === key;
                const href = pageInfo ? buildLocalizedHref(pageInfo, urlSlug) : null;

                const inner = (
                  <div
                    className={`flex items-center gap-3 px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? "font-semibold text-foreground bg-muted/60"
                        : href
                        ? "text-muted-foreground hover:text-foreground hover:bg-muted/40 cursor-pointer"
                        : "text-muted-foreground/40 cursor-default"
                    }`}
                  >
                    <span className="text-base leading-none">{flag}</span>
                    <span className="flex-1">{label}</span>
                    {isActive && <Check className="w-3.5 h-3.5 text-primary flex-shrink-0" />}
                  </div>
                );

                return href ? (
                  <Link
                    key={key}
                    href={href}
                    onClick={() => setLangOpen(false)}
                    tabIndex={langOpen ? 0 : -1}
                    data-testid={`lang-option-${key}`}
                  >
                    {inner}
                  </Link>
                ) : (
                  <div key={key} data-testid={`lang-option-${key}`}>{inner}</div>
                );
              })}
            </div>
          </div>
          )}

          <button
            onClick={toggleTheme}
            className="p-2 rounded-md transition-colors text-muted-foreground hover:text-foreground hover:bg-muted/60"
            data-testid="button-theme-toggle"
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          >
            {theme === "dark" ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-md transition-colors text-muted-foreground hover:text-foreground hover:bg-muted/60"
            data-testid="button-mobile-menu"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      <div
        className={`md:hidden border-t border-border/60 bg-background overflow-hidden transition-all duration-200 ease-in-out ${
          mobileMenuOpen ? "max-h-60 opacity-100" : "max-h-0 opacity-0"
        }`}
        aria-hidden={!mobileMenuOpen}
        data-testid="mobile-menu"
      >
        <div className="px-4 py-3 space-y-1">
          <Link
            href={navPrefix || "/"}
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${isHomeActive ? "text-foreground bg-muted/60" : "text-muted-foreground hover:text-foreground hover:bg-muted/40"}`}
            data-testid="link-mobile-home"
          >
            {isHomeActive && <span className="w-1 h-4 rounded-full bg-primary" />}
            Home
          </Link>
          <Link
            href={`${navPrefix}/categories`}
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${isCategoriesActive ? "text-foreground bg-muted/60" : "text-muted-foreground hover:text-foreground hover:bg-muted/40"}`}
            data-testid="link-mobile-categories"
          >
            {isCategoriesActive && <span className="w-1 h-4 rounded-full bg-primary" />}
            Categories
          </Link>
          <Link
            href={`${navPrefix}/tags`}
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${isTagsActive ? "text-foreground bg-muted/60" : "text-muted-foreground hover:text-foreground hover:bg-muted/40"}`}
            data-testid="link-mobile-tags"
          >
            {isTagsActive && <span className="w-1 h-4 rounded-full bg-primary" />}
            Tags
          </Link>
        </div>
      </div>
    </header>
  );
}
