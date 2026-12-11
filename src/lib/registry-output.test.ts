import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import registry from "../../registry.json";

const read = (path: string) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

describe("built registry items", () => {
  it.each(registry.items)("$name matches its source files", ({ name, files }) => {
    const built: { files: { content: string }[] } = JSON.parse(read(`public/r/${name}.json`));
    expect(built.files.map((f) => f.content.replace(/\r\n/g, "\n"))).toEqual(
      files.map((f) => read(f.path)),
    );
  });
});
