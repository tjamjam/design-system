import { describe, expect, it } from "vitest";
import { renderCompanyCss } from "../../scripts/company-css";

const light = {
  chart: ["#111111", "#222222", "#333333", "#444444", "#555555"],
  primaryForeground: "#ffffff",
  accent: "#eeeeee",
  accentForeground: "#111111",
};
const dark = { ...light, chart: ["#aaaaaa", "#bbbbbb", "#cccccc", "#dddddd", "#eeeeee"] };

describe("renderCompanyCss", () => {
  const css = renderCompanyCss("acme", light, dark, null);
  const [lightBlock, darkBlock] = css.split("\n}\n");

  it("uses selectors that outrank the brand theme", () => {
    expect(lightBlock.startsWith('html[data-company="acme"] {')).toBe(true);
    expect(darkBlock.startsWith('html.dark[data-company="acme"] {')).toBe(true);
  });

  it("sets primary and ring in both modes", () => {
    for (const block of [lightBlock, darkBlock]) {
      expect(block).toContain("--primary: var(--chart-1);");
      expect(block).toContain("--ring: var(--chart-1);");
    }
  });
});
