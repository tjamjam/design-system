import { describe, expect, it } from "vitest";
import { exportedComponentNames, isIgnored, scanFile, scanLine } from "../../scripts/drift-rules";

describe("scanLine", () => {
  it("flags hex and color functions", () => {
    expect(scanLine(`const c = "#1a2b3c";`)).toEqual(["hex"]);
    expect(scanLine(`style={{ color: "rgba(0,0,0,.5)" }}`)).toEqual(["color-fn"]);
  });

  it("counts bg-[#hex] once, as arbitrary", () => {
    expect(scanLine(`className="bg-[#ff0000] p-2"`)).toEqual(["arbitrary"]);
  });

  it("treats small arbitrary text sizes as small-text", () => {
    expect(scanLine(`className="text-[11px]"`)).toEqual(["small-text"]);
    expect(scanLine(`className="text-[0.65rem]"`)).toEqual(["small-text"]);
    expect(scanLine(`className="text-[13px]"`)).toEqual(["arbitrary"]);
  });

  it("flags small inline and CSS font sizes", () => {
    expect(scanLine(`style={{ fontSize: 10 }}`)).toEqual(["small-text"]);
    expect(scanLine(`  font-size: 11px;`)).toEqual(["small-text"]);
    expect(scanLine(`  font-size: 14px;`)).toEqual([]);
  });

  it("allows token references, token definitions, anchors and inline ignores", () => {
    expect(scanLine(`className="bg-[var(--brand)] text-[--muted]"`)).toEqual([]);
    expect(scanLine(`  --brand: #123456;`)).toEqual([]);
    expect(scanLine(`<a href="/#bed">`)).toEqual([]);
    expect(scanLine(`const water = "#0077be"; // drift-ignore map palette`)).toEqual([]);
  });
});

describe("motion rules", () => {
  it("flags literal durations in Tailwind, CSS and inline styles", () => {
    expect(scanLine(`className="duration-[300ms]"`)).toEqual(["motion-literal"]);
    expect(scanLine(`  transition: opacity 0.3s ease;`)).toEqual(["motion-literal"]);
    expect(scanLine(`style={{ transitionDuration: "250ms" }}`)).toEqual(["motion-literal"]);
    expect(scanLine(`  animation: spin 1s linear infinite;`)).toEqual(["motion-literal"]);
  });

  it("allows tokens and declarations without a time literal", () => {
    expect(scanLine(`className="duration-[var(--motion-duration-base)] duration-fast"`)).toEqual([]);
    expect(scanLine(`  transition: opacity var(--motion-duration-base) var(--motion-ease-standard);`)).toEqual([]);
    expect(scanLine(`  transition: none;`)).toEqual([]);
    expect(scanLine(`  --motion-duration-base: 200ms;`)).toEqual([]);
  });

  it("flags @keyframes only when the file has no reduced-motion fallback", () => {
    const bare = `@keyframes spin { to { transform: rotate(1turn) } }`;
    expect(scanFile(bare, new Set()).map((f) => f.rule)).toEqual(["keyframes-no-reduced"]);
    const guarded = `${bare}\n@media (prefers-reduced-motion: reduce) { .x { animation: none } }`;
    expect(scanFile(guarded, new Set())).toEqual([]);
  });
});

describe("scanFile", () => {
  const names = new Set(["Button", "Card"]);

  it("flags local components that shadow design-system exports", () => {
    const src = `export function Button(props: Props) {}\nconst Card = React.forwardRef(() => null)\nfunction Badge() {}`;
    const rules = scanFile(src, names).map((f) => [f.rule, f.line]);
    expect(rules).toEqual([
      ["local-component", 1],
      ["local-component", 2],
    ]);
  });

  it("does not flag imports or usage", () => {
    expect(scanFile(`import { Button } from "@tfradet/design-system/ui/button"\n<Button />`, names)).toEqual([]);
  });
});

describe("exportedComponentNames", () => {
  it("reads export lists and exported functions, skipping lowercase helpers", () => {
    const src = `export { Button, buttonVariants }\nexport function DataTable() {}\nexport { Foo as Bar }`;
    expect(exportedComponentNames(src)).toEqual(["Button", "Bar", "DataTable"]);
  });
});

describe("isIgnored", () => {
  it("matches path substrings with either slash style", () => {
    expect(isIgnored("src\\components\\map\\layer.tsx", ["components/map/"])).toBe(true);
    expect(isIgnored("src/app/page.tsx", ["components/map/", ""])).toBe(false);
  });
});
