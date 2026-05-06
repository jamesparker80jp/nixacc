import { useEffect } from "react";

export const SUPPORTED_LOCALES = ["es", "de", "fr", "pt-BR"] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

export const LOCALE_META: Record<SupportedLocale, { label: string; hreflang: string; flag: string; urlSlug: string }> = {
  es: { label: "Español", hreflang: "es", flag: "🇪🇸", urlSlug: "es" },
  de: { label: "Deutsch", hreflang: "de", flag: "🇩🇪", urlSlug: "de" },
  fr: { label: "Français", hreflang: "fr", flag: "🇫🇷", urlSlug: "fr" },
  "pt-BR": { label: "Português (BR)", hreflang: "pt-BR", flag: "🇧🇷", urlSlug: "pt-br" },
};

export function isSupportedLocale(value: string): value is SupportedLocale {
  return (SUPPORTED_LOCALES as readonly string[]).includes(value) ||
    (SUPPORTED_LOCALES as readonly string[]).includes(
      value === "pt-br" ? "pt-BR" : value
    );
}

export function normalizeLocale(value: string): SupportedLocale | null {
  if (value === "pt-br") return "pt-BR";
  if ((SUPPORTED_LOCALES as readonly string[]).includes(value)) return value as SupportedLocale;
  return null;
}

export function useLocale(params: Record<string, string | undefined>) {
  const rawLocale = params.locale;
  const locale = rawLocale ? normalizeLocale(rawLocale) : null;
  const isLocalized = !!locale;
  const localePath = locale ? `/${LOCALE_META[locale].urlSlug}` : "";

  useEffect(() => {
    document.documentElement.lang = locale ? LOCALE_META[locale].hreflang : "en";
  }, [locale]);

  return { locale, isLocalized, localePath };
}
