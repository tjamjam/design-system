// Barrel exports for consumers of @tfradet/design-system.

export {
  ThemeProvider,
  useBrand,
  type Brand,
  type Density,
  type A11yLevel,
} from "./components/theme-provider";

export { ThemeScript } from "./components/theme-script";

export {
  companies,
  type Company,
  type CompanyKey,
  type CompanyPalette,
} from "./lib/companies";

export {
  fontOptions,
  type FontKey,
  type FontOption,
  type FontSlot,
} from "./lib/font-options";

export * as fonts from "./lib/fonts";

export {
  contrastRatio,
  clampForContrast,
  foregroundFor,
  perceptualDistance,
  minPairDistance,
  separatePalette,
  computeA11yPalette,
  THRESHOLDS,
  A11Y_TARGETS,
} from "./lib/a11y-chart-palette";

export { cn } from "./lib/utils";
