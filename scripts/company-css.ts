type ModeColors = {
  chart: readonly string[];
  primaryForeground: string;
  accent: string;
  accentForeground: string;
};

// The html prefix outranks the brand theme's [data-theme] selectors, and both
// modes must set --primary and --ring or the brand's values show through.
export function renderCompanyCss(
  key: string,
  light: ModeColors,
  dark: ModeColors,
  font: string | null,
): string {
  const colors = (c: ModeColors) => `  --chart-1: ${c.chart[0]};
  --chart-2: ${c.chart[1]};
  --chart-3: ${c.chart[2]};
  --chart-4: ${c.chart[3]};
  --chart-5: ${c.chart[4]};
  --primary: var(--chart-1);
  --primary-foreground: ${c.primaryForeground};
  --accent: ${c.accent};
  --accent-foreground: ${c.accentForeground};
  --ring: var(--chart-1);`;

  const fontTokens = font
    ? `\n  --font-sans: var(--font-${font});\n  --font-heading: var(--font-${font});`
    : "";

  return `html[data-company="${key}"] {
${colors(light)}${fontTokens}
}
html.dark[data-company="${key}"] {
${colors(dark)}
}`;
}
