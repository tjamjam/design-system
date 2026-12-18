import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

describe.each(["ibm", "vercel", "linear", "terrence"])("%s theme chart colors", (theme) => {
  const css = readFileSync(`registry/themes/${theme}.css`, "utf8");
  const colors = [...css.matchAll(/--chart-[1-5]:\s*([^;]+);/g)].map((m) =>
    m[1].trim().toLowerCase(),
  );

  it.each([
    ["light", colors.slice(0, 5)],
    ["dark", colors.slice(5)],
  ])("are all distinct in %s mode", (_mode, palette) => {
    expect(palette).toHaveLength(5);
    expect(new Set(palette).size).toBe(5);
  });
});
