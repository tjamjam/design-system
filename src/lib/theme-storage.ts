import { companies } from "./companies";
import { fontOptions } from "./font-options";

export const STORAGE_KEYS = {
  brand: "design-system:brand",
  density: "design-system:density",
  font: "design-system:font",
  company: "design-system:company",
  a11y: "design-system:a11y",
} as const;

export const BRANDS = ["ibm", "vercel", "linear", "terrence"] as const;
export const DENSITIES = ["compact", "default", "comfortable"] as const;
export const A11Y_LEVELS = ["none", "aa", "aaa"] as const;

export type ThemeAxis = keyof typeof STORAGE_KEYS;

export const ALLOWED_VALUES: Record<ThemeAxis, readonly string[]> = {
  brand: BRANDS,
  density: DENSITIES,
  font: ["default", ...fontOptions.map((f) => f.key)],
  company: ["none", ...companies.map((c) => c.key)],
  a11y: A11Y_LEVELS,
};

export function readStored(
  storage: Pick<Storage, "getItem">,
  axis: ThemeAxis,
): string | null {
  const value = storage.getItem(STORAGE_KEYS[axis]);
  return value !== null && ALLOWED_VALUES[axis].includes(value) ? value : null;
}

// Runs inline in <head> before first paint, so it must not reference
// anything outside its own body: it is serialized with toString().
export function applyStoredTheme(
  keys: Record<ThemeAxis, string>,
  allowed: Record<ThemeAxis, readonly string[]>,
  storage: Pick<Storage, "getItem">,
  root: Pick<Element, "setAttribute" | "removeAttribute">,
) {
  // Plain loop with no destructuring so the serialized body needs no
  // compiler helpers.
  const axes: [ThemeAxis, string, string | null][] = [
    ["brand", "data-theme", null],
    ["density", "data-density", null],
    ["font", "data-font", "default"],
    ["company", "data-company", "none"],
    ["a11y", "data-a11y", "none"],
  ];
  for (let i = 0; i < axes.length; i++) {
    const axis = axes[i][0];
    const attr = axes[i][1];
    const value = storage.getItem(keys[axis]);
    if (value === null || allowed[axis].indexOf(value) === -1) continue;
    if (value === axes[i][2]) root.removeAttribute(attr);
    else root.setAttribute(attr, value);
  }
}

// Storage access throws when the browser blocks it; fall back to server defaults.
export const themeScript = `try{(${applyStoredTheme.toString()})(${JSON.stringify(
  STORAGE_KEYS,
)},${JSON.stringify(ALLOWED_VALUES)},localStorage,document.documentElement)}catch(e){}`;
