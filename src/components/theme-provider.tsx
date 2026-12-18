"use client";

import { ThemeProvider as NextThemesProvider, useTheme } from "next-themes";
import * as React from "react";

import type { CompanyKey } from "../lib/companies";
import type { FontSlot } from "../lib/font-options";
import {
  computeA11yPalette,
  type A11yLevel,
} from "../lib/a11y-chart-palette";
import { readStored, STORAGE_KEYS } from "../lib/theme-storage";

export type Brand = "ibm" | "vercel" | "linear" | "terrence";
export type Density = "compact" | "default" | "comfortable";
export type { A11yLevel };

type BrandContextValue = {
  brand: Brand;
  setBrand: (brand: Brand) => void;
  density: Density;
  setDensity: (density: Density) => void;
  font: FontSlot;
  setFont: (font: FontSlot) => void;
  company: CompanyKey;
  setCompany: (company: CompanyKey) => void;
  a11y: A11yLevel;
  setA11y: (level: A11yLevel) => void;
};

const BrandContext = React.createContext<BrandContextValue | null>(null);

const CHART_SLOTS = [1, 2, 3, 4, 5] as const;

type BrandProviderProps = {
  children: React.ReactNode;
  defaultBrand?: Brand;
  defaultDensity?: Density;
  defaultFont?: FontSlot;
  defaultCompany?: CompanyKey;
  defaultA11y?: A11yLevel;
};

function BrandProvider({
  children,
  defaultBrand = "ibm",
  defaultDensity = "default",
  defaultFont = "default",
  defaultCompany = "none",
  defaultA11y = "none",
}: BrandProviderProps) {
  const { resolvedTheme } = useTheme();
  const [brand, setBrandState] = React.useState<Brand>(defaultBrand);
  const [density, setDensityState] = React.useState<Density>(defaultDensity);
  const [font, setFontState] = React.useState<FontSlot>(defaultFont);
  const [company, setCompanyState] = React.useState<CompanyKey>(defaultCompany);
  const [a11y, setA11yState] = React.useState<A11yLevel>(defaultA11y);
  // ThemeScript already applied stored values to <html> before paint.
  // Hold the attribute effects until state has caught up, or the first
  // commit would write the defaults back and flash.
  const [hydrated, setHydrated] = React.useState(false);

  React.useEffect(() => {
    // One-time hydration of persisted preferences after mount.
    // localStorage isn't available during SSR, so setState in effect is correct here.
    const storedBrand = readStored(localStorage, "brand") as Brand | null;
    const storedDensity = readStored(localStorage, "density") as Density | null;
    const storedFont = readStored(localStorage, "font") as FontSlot | null;
    const storedCompany = readStored(localStorage, "company") as CompanyKey | null;
    const storedA11y = readStored(localStorage, "a11y") as A11yLevel | null;
    /* eslint-disable react-hooks/set-state-in-effect */
    if (storedBrand) setBrandState(storedBrand);
    if (storedDensity) setDensityState(storedDensity);
    if (storedFont) setFontState(storedFont);
    if (storedCompany) setCompanyState(storedCompany);
    if (storedA11y) setA11yState(storedA11y);
    setHydrated(true);
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  React.useEffect(() => {
    if (!hydrated) return;
    document.documentElement.setAttribute("data-theme", brand);
  }, [hydrated, brand]);

  React.useEffect(() => {
    if (!hydrated) return;
    document.documentElement.setAttribute("data-density", density);
  }, [hydrated, density]);

  React.useEffect(() => {
    if (!hydrated) return;
    if (font === "default") {
      document.documentElement.removeAttribute("data-font");
    } else {
      document.documentElement.setAttribute("data-font", font);
    }
  }, [hydrated, font]);

  React.useEffect(() => {
    if (!hydrated) return;
    if (company === "none") {
      document.documentElement.removeAttribute("data-company");
    } else {
      document.documentElement.setAttribute("data-company", company);
    }
  }, [hydrated, company]);

  React.useEffect(() => {
    if (!hydrated) return;
    if (a11y === "none") {
      document.documentElement.removeAttribute("data-a11y");
    } else {
      document.documentElement.setAttribute("data-a11y", a11y);
    }
  }, [hydrated, a11y]);

  // A11y runtime pass: only runs when a11y !== "none".
  //   1. Clear prior inline chart-* overrides synchronously so
  //      getComputedStyle returns the stylesheet-level values for the
  //      NEW brand+company selection. Without this, switching Company
  //      while A11y is on would re-clamp the previous company's values
  //      because inline styles shadow stylesheet values in the computed
  //      style read.
  //   2. rAF so the browser has a frame to recompute.
  //   3. Read fresh --chart-* and --background, clamp, write back inline.
  //
  // Inline styles have higher specificity than any stylesheet rule,
  // so plain setProperty (no !important) is sufficient. --primary and
  // --ring are handled in globals.css by the data-company selectors,
  // not here, so the stylesheet stays the source of truth.
  React.useEffect(() => {
    const root = document.documentElement;

    for (const i of CHART_SLOTS) {
      root.style.removeProperty(`--chart-${i}`);
    }

    if (a11y === "none") return;

    const id = requestAnimationFrame(() => {
      const cs = getComputedStyle(root);
      const bg = cs.getPropertyValue("--background").trim();
      if (!bg) return;
      const rawTokens = CHART_SLOTS.map((i) =>
        cs.getPropertyValue(`--chart-${i}`).trim(),
      );
      const adjusted = computeA11yPalette(rawTokens, bg, a11y);
      if (!adjusted) return;
      adjusted.forEach((hex, idx) => {
        if (hex) root.style.setProperty(`--chart-${idx + 1}`, hex);
      });
    });
    return () => cancelAnimationFrame(id);
  }, [a11y, brand, company, resolvedTheme]);

  const setBrand = React.useCallback((next: Brand) => {
    setBrandState(next);
    localStorage.setItem(STORAGE_KEYS.brand, next);
  }, []);

  const setDensity = React.useCallback((next: Density) => {
    setDensityState(next);
    localStorage.setItem(STORAGE_KEYS.density, next);
  }, []);

  const setFont = React.useCallback((next: FontSlot) => {
    setFontState(next);
    localStorage.setItem(STORAGE_KEYS.font, next);
  }, []);

  const setCompany = React.useCallback((next: CompanyKey) => {
    setCompanyState(next);
    localStorage.setItem(STORAGE_KEYS.company, next);
  }, []);

  const setA11y = React.useCallback((next: A11yLevel) => {
    setA11yState(next);
    localStorage.setItem(STORAGE_KEYS.a11y, next);
  }, []);

  return (
    <BrandContext.Provider
      value={{
        brand,
        setBrand,
        density,
        setDensity,
        font,
        setFont,
        company,
        setCompany,
        a11y,
        setA11y,
      }}
    >
      {children}
    </BrandContext.Provider>
  );
}

export function useBrand() {
  const ctx = React.useContext(BrandContext);
  if (!ctx) throw new Error("useBrand must be used inside ThemeProvider");
  return ctx;
}

type ThemeProviderProps = BrandProviderProps & {
  /** Initial color mode. Defaults to "light". Forwarded to next-themes. */
  defaultMode?: "light" | "dark" | "system";
};

export function ThemeProvider({
  children,
  defaultMode = "light",
  ...brandProps
}: ThemeProviderProps) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme={defaultMode}
      enableSystem={defaultMode === "system"}
    >
      <BrandProvider {...brandProps}>{children}</BrandProvider>
    </NextThemesProvider>
  );
}
