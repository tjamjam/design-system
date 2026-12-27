export type Rule =
  | "hex"
  | "color-fn"
  | "arbitrary"
  | "small-text"
  | "local-component"
  | "motion-literal"
  | "keyframes-no-reduced";

export type Finding = { rule: Rule; line: number; text: string };

export const RULES: Record<Rule, string> = {
  hex: "hardcoded hex color",
  "color-fn": "hardcoded rgb/hsl/oklch color",
  arbitrary: "arbitrary Tailwind value",
  "small-text": "font size under 12px",
  "local-component": "local copy of a design-system component",
  "motion-literal": "hard-coded duration (use --motion-duration-* or duration-fast|base|slow)",
  "keyframes-no-reduced": "@keyframes in a file with no prefers-reduced-motion fallback",
};

const HEX = /(?<![\w&/])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g;
const COLOR_FN = /\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/g;
const ARBITRARY =
  /(?<![\w-])(?:text|bg|border(?:-[trblxy])?|ring|fill|stroke|from|via|to|outline|shadow|decoration|leading|tracking|font)-\[([^\]\s]+)\]/g;
const CSS_FONT_SIZE = /(?:font-size\s*:|fontSize\s*:)\s*["'`]?(\d*\.?\d+)(px|rem|em)?/g;
const ARBITRARY_DURATION = /(?<![\w-])duration-\[([^\]\s]+)\]/g;
const MOTION_DECLARATION =
  /(?:^|[\s;{"'`])(?:transition|transition-duration|animation|animation-duration|transitionDuration|animationDuration)\s*:\s*([^;}\n]*)/g;
const TIME_LITERAL = /(?<![\w.-])\d*\.?\d+m?s\b/;
const KEYFRAMES = /@keyframes\s/;
const REDUCED_MOTION = /prefers-reduced-motion|motion-reduce|motion-safe/;
const CUSTOM_PROPERTY = /^\s*--[\w-]+\s*:/;
const INLINE_IGNORE = "drift-ignore";

function isSmall(value: number, unit: string | undefined): boolean {
  if (unit === "rem" || unit === "em") return value < 0.75;
  return value < 12;
}

function smallArbitrarySize(value: string): boolean {
  const m = /^(\d*\.?\d+)(px|rem|em)$/.exec(value);
  return m !== null && isSmall(Number(m[1]), m[2]);
}

export function scanLine(text: string): Rule[] {
  if (text.includes(INLINE_IGNORE)) return [];
  // Token definitions (--brand: #123456) are how a design system is supposed to hold raw values.
  if (CUSTOM_PROPERTY.test(text)) return [];

  const rules: Rule[] = [];
  const arbitraryHex = new Set<number>();

  for (const m of text.matchAll(ARBITRARY)) {
    const value = m[1];
    if (value.startsWith("var(") || value.startsWith("--")) continue;
    const utility = m[0].slice(0, m[0].indexOf("-["));
    if (utility === "text" && smallArbitrarySize(value)) rules.push("small-text");
    else rules.push("arbitrary");
    // Don't double count bg-[#123] as both arbitrary and hex.
    const hashAt = m[0].indexOf("#");
    if (hashAt >= 0) arbitraryHex.add(m.index! + hashAt);
  }

  for (const m of text.matchAll(ARBITRARY_DURATION)) {
    if (!m[1].startsWith("var(") && !m[1].startsWith("--")) rules.push("motion-literal");
  }
  for (const m of text.matchAll(MOTION_DECLARATION)) {
    if (TIME_LITERAL.test(m[1]) && !m[1].includes("--motion-")) rules.push("motion-literal");
  }

  for (const m of text.matchAll(HEX)) {
    if (!arbitraryHex.has(m.index!)) rules.push("hex");
  }
  for (let n = text.match(COLOR_FN)?.length ?? 0; n > 0; n--) rules.push("color-fn");
  for (const m of text.matchAll(CSS_FONT_SIZE)) {
    if (isSmall(Number(m[1]), m[2])) rules.push("small-text");
  }
  return rules;
}

const DECLARATION = /^\s*(?:export\s+)?(?:default\s+)?(?:function\s+([A-Z]\w*)\s*[(<]|const\s+([A-Z]\w*)\s*(?::[^=]+)?=\s*(?:React\.)?(?:forwardRef|memo|\(|function))/;

export function scanFile(source: string, componentNames: ReadonlySet<string>): Finding[] {
  const findings: Finding[] = [];
  const hasReducedMotion = REDUCED_MOTION.test(source);
  source.split(/\r?\n/).forEach((text, i) => {
    const line = i + 1;
    const trimmed = text.trim();
    for (const rule of scanLine(text)) findings.push({ rule, line, text: trimmed });
    if (text.includes(INLINE_IGNORE)) return;
    if (KEYFRAMES.test(text) && !hasReducedMotion) findings.push({ rule: "keyframes-no-reduced", line, text: trimmed });
    const decl = DECLARATION.exec(text);
    const name = decl?.[1] ?? decl?.[2];
    if (name && componentNames.has(name)) findings.push({ rule: "local-component", line, text: trimmed });
  });
  return findings;
}

export function exportedComponentNames(source: string): string[] {
  const names: string[] = [];
  for (const m of source.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const part of m[1].split(",")) {
      const name = part.trim().split(/\s+as\s+/).pop()!.trim();
      if (/^[A-Z]\w*$/.test(name)) names.push(name);
    }
  }
  for (const m of source.matchAll(/export\s+function\s+([A-Z]\w*)/g)) names.push(m[1]);
  return names;
}

export function isIgnored(relPath: string, patterns: readonly string[]): boolean {
  const p = relPath.replace(/\\/g, "/");
  return patterns.some((pattern) => pattern !== "" && p.includes(pattern));
}
