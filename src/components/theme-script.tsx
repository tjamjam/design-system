import { themeScript } from "../lib/theme-storage";

/**
 * Render inside <head> in the root layout. Applies saved Brand, Company,
 * Font, Density and A11y choices to <html> before first paint.
 */
export function ThemeScript() {
  return <script dangerouslySetInnerHTML={{ __html: themeScript }} />;
}
