import { useEffect } from "react";

interface HreflangEntry {
  hreflang: string;
  href: string;
}

interface SEOProps {
  title: string;
  description?: string;
  canonical?: string;
  ogImage?: string;
  ogType?: string;
  jsonLd?: Record<string, unknown>;
  hreflangLinks?: HreflangEntry[];
  bareTitle?: boolean;
}

const BASE_URL = typeof window !== "undefined" ? window.location.origin : "";

export function useSEO({ title, description, canonical, ogImage, ogType, jsonLd, hreflangLinks, bareTitle }: SEOProps) {
  useEffect(() => {
    const fullTitle = bareTitle ? title : (title.includes("Nixron") ? title : `${title} | Nixron`);
    document.title = fullTitle;

    const setMeta = (name: string, content: string, attr = "name") => {
      let el = document.querySelector(`meta[${attr}="${name}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement("meta");
        el.setAttribute(attr, name);
        document.head.appendChild(el);
      }
      el.content = content;
    };

    if (description) {
      setMeta("description", description);
      setMeta("og:description", description, "property");
      setMeta("twitter:description", description, "name");
    }

    setMeta("og:title", fullTitle, "property");
    setMeta("og:type", ogType || "website", "property");
    setMeta("twitter:title", fullTitle, "name");
    setMeta("twitter:card", ogImage ? "summary_large_image" : "summary", "name");

    const absoluteCanonical = canonical ? `${BASE_URL}${canonical}` : BASE_URL;
    setMeta("og:url", absoluteCanonical, "property");

    if (ogImage) {
      const absoluteImage = ogImage.startsWith("http") ? ogImage : `${BASE_URL}${ogImage}`;
      setMeta("og:image", absoluteImage, "property");
      setMeta("twitter:image", absoluteImage, "name");
    }

    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.rel = "canonical";
      document.head.appendChild(link);
    }
    link.href = absoluteCanonical;

    setMeta("robots", "index, follow", "name");

    const existingHreflang = document.querySelectorAll('link[rel="alternate"][hreflang]');
    existingHreflang.forEach((el) => el.remove());
    if (hreflangLinks && hreflangLinks.length > 0) {
      for (const { hreflang, href } of hreflangLinks) {
        const el = document.createElement("link");
        el.rel = "alternate";
        el.setAttribute("hreflang", hreflang);
        el.href = href.startsWith("http") ? href : `${BASE_URL}${href}`;
        document.head.appendChild(el);
      }
    }

    let ldScript = document.querySelector('script[data-seo-jsonld]') as HTMLScriptElement | null;
    if (jsonLd) {
      if (!ldScript) {
        ldScript = document.createElement("script");
        ldScript.type = "application/ld+json";
        ldScript.setAttribute("data-seo-jsonld", "true");
        document.head.appendChild(ldScript);
      }
      ldScript.textContent = JSON.stringify(jsonLd);
    } else if (ldScript) {
      ldScript.remove();
    }

    return () => {
      const existingLd = document.querySelector('script[data-seo-jsonld]');
      if (existingLd) existingLd.remove();
      document.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
    };
  }, [title, description, canonical, ogImage, ogType, jsonLd, hreflangLinks, bareTitle]);
}
