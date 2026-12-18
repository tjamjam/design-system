import { readFileSync } from "node:fs";

import { colord } from "colord";
import { describe, expect, it } from "vitest";

import { contrastRatio } from "./a11y-chart-palette";

// WCAG 2.2: 4.5:1 for body text (1.4.3), 3:1 for UI component boundaries (1.4.11).
const TEXT = 4.5;
const UI = 3;

type Tokens = Record<string, string>;
type Mode = "light" | "dark";

function readBlock(css: string, selector: string): Tokens {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return {};
  const body = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]),
  );
}

function resolve(tokens: Tokens, name: string): string {
  const value = tokens[name];
  const ref = value?.match(/^var\((--[\w-]+)\)$/);
  return ref ? resolve(tokens, ref[1]) : value;
}

// sRGB <-> OKLab, needed to mirror the `color-mix(in oklab, ...)` derivations
// in globals.css for the --{status}-fg tokens.
const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklab(hex: string): [number, number, number] {
  const { r, g, b } = colord(hex).toRgb();
  const [R, G, B] = [r, g, b].map((v) => toLinear(v / 255));
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, a, b]: [number, number, number]): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => Math.round(Math.min(1, Math.max(0, fromLinear(c))) * 255));
  return colord({ r: rgb[0], g: rgb[1], b: rgb[2] }).toHex();
}

function mixOklab(color: string, other: string, otherWeight: number): string {
  const a = toOklab(color);
  const b = toOklab(other);
  return fromOklab([0, 1, 2].map((i) => a[i] * (1 - otherWeight) + b[i] * otherWeight) as [number, number, number]);
}

// Same color-mix percentages as the :root / .dark blocks in globals.css.
const globals = readFileSync("src/app/globals.css", "utf8");
const derivedFg = (mode: Mode, status: string) => {
  const block = readBlock(globals, mode === "light" ? ":root" : ".dark");
  const m = block[`--${status}-fg`].match(/color-mix\(in oklab, var\(--[\w-]+\), (#[0-9a-f]+) (\d+)%\)/);
  return { toward: m![1], weight: Number(m![2]) / 100 };
};

// Text over a translucent tint, e.g. `bg-destructive/10 text-destructive`.
function tint(color: string, alpha: number, base: string): string {
  const top = colord(color).toRgb();
  const under = colord(base).toRgb();
  const blend = (k: "r" | "g" | "b") => Math.round(top[k] * alpha + under[k] * (1 - alpha));
  return colord({ r: blend("r"), g: blend("g"), b: blend("b") }).toHex();
}

// Same default percentage as --color-primary-hover in globals.css.
const PRIMARY_HOVER_MIX = Number(
  globals.match(/--color-primary-hover: color-mix\(.+var\(--primary-hover-amount, (\d+)%\)\);/)?.[1] ?? NaN,
) / 100;

const companies = [
  "none",
  ...[...globals.matchAll(/^html\[data-company="([\w-]+)"\] \{/gm)].map((m) => m[1]),
];

type Pair = [label: string, fg: string, bg: string, min: number];

function pairs(t: Tokens, mode: Mode): Pair[] {
  const c = (name: string) => resolve(t, name);
  const list: Pair[] = [
    ["foreground on background", c("--foreground"), c("--background"), TEXT],
    ["card text", c("--card-foreground"), c("--card"), TEXT],
    ["popover text", c("--popover-foreground"), c("--popover"), TEXT],
    ["primary button text", c("--primary-foreground"), c("--primary"), TEXT],
    ["secondary button text", c("--secondary-foreground"), c("--secondary"), TEXT],
    ["muted text on muted", c("--muted-foreground"), c("--muted"), TEXT],
    ["muted text on background", c("--muted-foreground"), c("--background"), TEXT],
    ["muted text on card", c("--muted-foreground"), c("--card"), TEXT],
    ["accent text", c("--accent-foreground"), c("--accent"), TEXT],
    ["sidebar text", c("--sidebar-foreground"), c("--sidebar"), TEXT],
    ["sidebar primary text", c("--sidebar-primary-foreground"), c("--sidebar-primary"), TEXT],
    ["sidebar accent text", c("--sidebar-accent-foreground"), c("--sidebar-accent"), TEXT],
    ["link text (text-primary)", c("--primary"), c("--background"), TEXT],
    ["primary button edge", c("--primary"), c("--background"), UI],
  ];

  // Interactive states of Button and Badge (src/components/ui/{button,badge}.tsx).
  const bg = c("--background");
  const dark = mode === "dark";
  const hoverToward = c("--primary-hover-toward") ?? c("--foreground");
  const hoverAmount = c("--primary-hover-amount") ? parseFloat(c("--primary-hover-amount")) / 100 : PRIMARY_HOVER_MIX;
  const primaryHover = mixOklab(c("--primary"), hoverToward, hoverAmount);
  const destructive = derivedFg(mode, "destructive");
  const destructiveFg = mixOklab(c("--destructive"), destructive.toward, destructive.weight);
  list.push(
    ["primary button hover text", c("--primary-foreground"), primaryHover, TEXT],
    ["secondary button hover text", c("--secondary-foreground"), tint(c("--secondary"), 0.8, bg), TEXT],
    [
      "outline button text",
      c("--foreground"),
      dark ? tint(c("--input"), 0.3, bg) : bg,
      TEXT,
    ],
    [
      "outline button hover text",
      c("--foreground"),
      dark ? tint(c("--input"), 0.5, bg) : c("--muted"),
      TEXT,
    ],
    ["ghost button hover text", c("--foreground"), dark ? tint(c("--muted"), 0.5, bg) : c("--muted"), TEXT],
    ["destructive button text", destructiveFg, tint(c("--destructive"), dark ? 0.2 : 0.1, bg), TEXT],
    ["destructive button hover text", destructiveFg, tint(c("--destructive"), dark ? 0.3 : 0.2, bg), TEXT],
    ["destructive menu item", destructiveFg, c("--popover"), TEXT],
    [
      "destructive menu item focused",
      destructiveFg,
      tint(c("--destructive"), dark ? 0.2 : 0.1, c("--popover")),
      TEXT,
    ],
    ["badge ghost hover text", c("--muted-foreground"), dark ? tint(c("--muted"), 0.5, bg) : c("--muted"), TEXT],
    ["tooltip text", c("--background"), c("--foreground"), TEXT],
  );

  for (const status of ["success", "warning", "info", "destructive"]) {
    const { toward, weight } = derivedFg(mode, status);
    const fg = mixOklab(c(`--${status}`), toward, weight);
    list.push([`${status}-fg on background`, fg, c("--background"), TEXT]);
    list.push([`${status}-fg on card`, fg, c("--card"), TEXT]);
  }
  return list;
}

it("reads the primary hover mix from globals.css", () => {
  expect(PRIMARY_HOVER_MIX).toBe(0.15);
});

describe.each(["ibm", "vercel", "linear", "terrence"])("%s theme contrast", (theme) => {
  const css = readFileSync(`registry/themes/${theme}.css`, "utf8");

  describe.each(companies)("company %s", (company) => {
    it.each(["light", "dark"] as const)("%s mode meets WCAG 2.2 AA", (mode) => {
      const brand = readBlock(css, mode === "light" ? `[data-theme="${theme}"]` : `.dark[data-theme="${theme}"]`);
      // The light company block applies in dark mode too; the dark one layers on top.
      const overlay =
        company === "none"
          ? {}
          : {
              ...readBlock(globals, `html[data-company="${company}"]`),
              ...(mode === "dark" ? readBlock(globals, `html.dark[data-company="${company}"]`) : {}),
            };
      const tokens = { ...(mode === "dark" ? readBlock(css, `[data-theme="${theme}"]`) : {}), ...brand, ...overlay };

      const failures = pairs(tokens, mode)
        .map(([label, fg, bg, min]) => ({ label, fg, bg, min, ratio: contrastRatio(fg, bg) }))
        .filter((p) => p.ratio < p.min)
        .map((p) => `${p.label}: ${p.fg} on ${p.bg} is ${p.ratio.toFixed(2)}:1, needs ${p.min}:1`);

      expect(failures).toEqual([]);
    });
  });
});
