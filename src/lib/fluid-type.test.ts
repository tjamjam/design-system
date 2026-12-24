import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync("src/app/globals.css", "utf8");
const steps = ["xs", "sm", "base", "lg", "xl", "2xl", "3xl", "4xl"];

describe("fluid type scale", () => {
  it("defines every step and exposes it to Tailwind", () => {
    for (const s of steps) {
      expect(css).toContain(`--fs-${s}: clamp(`);
      expect(css).toContain(`--text-fluid-${s}: var(--fs-${s});`);
    }
  });

  it("leaves the stock text sizes alone", () => {
    expect(css).not.toMatch(/--text-(xs|sm|base|lg|xl|[2-9]xl):/);
  });

  it("sets density-specific bases for compact and comfortable only", () => {
    expect(css).toMatch(/\[data-density="compact"\] \{\s*--fs-min-base/);
    expect(css).toMatch(/\[data-density="comfortable"\] \{\s*--fs-min-base/);
    expect(css).not.toMatch(/\[data-density="default"\] \{\s*--fs-/);
  });

  it("avoids length/length division", () => {
    const block = css.slice(css.indexOf("Fluid type scale"), css.indexOf("Interactive cursor"));
    expect(block).not.toMatch(/\/ \(100vw/);
  });
});
