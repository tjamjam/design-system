import { describe, expect, it } from "vitest";

import { readStored, STORAGE_KEYS, themeScript } from "./theme-storage";

function fakeStorage(values: Record<string, string>) {
  return { getItem: (k: string) => (k in values ? values[k] : null) };
}

function runScript(values: Record<string, string>, initial: Record<string, string>) {
  const attrs: Record<string, string> = { ...initial };
  const documentElement = {
    setAttribute: (k: string, v: string) => {
      attrs[k] = v;
    },
    removeAttribute: (k: string) => {
      delete attrs[k];
    },
  };
  new Function("localStorage", "document", themeScript)(fakeStorage(values), {
    documentElement,
  });
  return attrs;
}

describe("themeScript", () => {
  const serverDefaults = { "data-theme": "ibm", "data-density": "default" };

  it("applies saved choices to <html> before React runs", () => {
    const attrs = runScript(
      {
        [STORAGE_KEYS.brand]: "linear",
        [STORAGE_KEYS.density]: "compact",
        [STORAGE_KEYS.font]: "inter",
        [STORAGE_KEYS.company]: "ibm",
        [STORAGE_KEYS.a11y]: "aa",
      },
      serverDefaults,
    );
    expect(attrs).toEqual({
      "data-theme": "linear",
      "data-density": "compact",
      "data-font": "inter",
      "data-company": "ibm",
      "data-a11y": "aa",
    });
  });

  it("removes optional attributes when the saved value is the unset one", () => {
    const attrs = runScript(
      {
        [STORAGE_KEYS.company]: "none",
        [STORAGE_KEYS.font]: "default",
        [STORAGE_KEYS.a11y]: "none",
      },
      { ...serverDefaults, "data-company": "ibm", "data-font": "inter", "data-a11y": "aaa" },
    );
    expect(attrs).toEqual(serverDefaults);
  });

  it("ignores values outside the allowed set", () => {
    const attrs = runScript(
      {
        [STORAGE_KEYS.brand]: "bogus",
        [STORAGE_KEYS.density]: "huge",
        [STORAGE_KEYS.company]: "acme",
      },
      serverDefaults,
    );
    expect(attrs).toEqual(serverDefaults);
  });

  it("does not throw when storage is blocked", () => {
    const blocked = {
      getItem: () => {
        throw new Error("SecurityError");
      },
    };
    expect(() =>
      new Function("localStorage", "document", themeScript)(blocked, {
        documentElement: { setAttribute: () => {}, removeAttribute: () => {} },
      }),
    ).not.toThrow();
  });
});

describe("readStored", () => {
  it("returns only allowed values", () => {
    const storage = fakeStorage({
      [STORAGE_KEYS.brand]: "vercel",
      [STORAGE_KEYS.density]: "nope",
    });
    expect(readStored(storage, "brand")).toBe("vercel");
    expect(readStored(storage, "density")).toBeNull();
    expect(readStored(storage, "font")).toBeNull();
  });
});
