/**
 * Theme ids and copy that can be imported from client scripts.
 * Keep this module free of author content so the picker bundle stays small.
 */

export const siteThemes = ["literary", "noir", "minimal"] as const;
export type SiteTheme = (typeof siteThemes)[number];

export const THEME_STORAGE_KEY = "author-storefront-theme";

export const themeCopy: Record<SiteTheme, { label: string; hint: string }> = {
  literary: { label: "Literary", hint: "Warm paper" },
  noir: { label: "Noir", hint: "Crime" },
  minimal: { label: "Minimal", hint: "Quiet" }
};

export function isSiteTheme(value: string | null | undefined): value is SiteTheme {
  return value === "literary" || value === "noir" || value === "minimal";
}

export function nextSiteTheme(current: SiteTheme, delta: 1 | -1): SiteTheme {
  switch (current) {
    case "literary":
      return delta === 1 ? "noir" : "minimal";
    case "noir":
      return delta === 1 ? "minimal" : "literary";
    case "minimal":
      return delta === 1 ? "literary" : "noir";
    default: {
      const _never: never = current;
      throw new Error(`Unhandled theme: ${String(_never)}`);
    }
  }
}
