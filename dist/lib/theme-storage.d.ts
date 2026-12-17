export declare const STORAGE_KEYS: {
    readonly brand: "design-system:brand";
    readonly density: "design-system:density";
    readonly font: "design-system:font";
    readonly company: "design-system:company";
    readonly a11y: "design-system:a11y";
};
export declare const BRANDS: readonly ["ibm", "vercel", "linear", "terrence"];
export declare const DENSITIES: readonly ["compact", "default", "comfortable"];
export declare const A11Y_LEVELS: readonly ["none", "aa", "aaa"];
export type ThemeAxis = keyof typeof STORAGE_KEYS;
export declare const ALLOWED_VALUES: Record<ThemeAxis, readonly string[]>;
export declare function readStored(storage: Pick<Storage, "getItem">, axis: ThemeAxis): string | null;
export declare function applyStoredTheme(keys: Record<ThemeAxis, string>, allowed: Record<ThemeAxis, readonly string[]>, storage: Pick<Storage, "getItem">, root: Pick<Element, "setAttribute" | "removeAttribute">): void;
export declare const themeScript: string;
//# sourceMappingURL=theme-storage.d.ts.map