/*
Report where app code bypasses the design system: hardcoded colors, arbitrary
Tailwind values, sub-12px text, and local components named like ones
@tfradet/design-system exports. Report only, always exits 0.

Usage:
  npm run scan:drift -- ../burlington-beaches/apps/web ../job-tracker
  npm run scan:drift -- --lines --ignore map/ --ignore charts/ ../lucidsky/apps/web
  npm run scan:drift -- --json ../hubble-prototype

Ignore list: --ignore <substring> (repeatable) plus a .driftignore file in
each scanned root, one path substring per line. A line containing
"drift-ignore" (e.g. in a comment) is skipped.
*/
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { RULES, exportedComponentNames, isIgnored, scanFile, type Finding, type Rule } from "./drift-rules";

const EXTENSIONS = /\.(tsx?|jsx?|mjs|css|scss)$/;
const SKIP_DIRS = new Set(["node_modules", "dist", "build", "out", "coverage", "vendor"]);

function walk(dir: string, out: string[]) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) walk(full, out);
    } else if (EXTENSIONS.test(entry.name) && !entry.name.endsWith(".d.ts")) {
      out.push(full);
    }
  }
}

function loadComponentNames(): Set<string> {
  const uiDir = resolve(__dirname, "../src/components/ui");
  const names = new Set<string>();
  for (const file of readdirSync(uiDir)) {
    for (const name of exportedComponentNames(readFileSync(join(uiDir, file), "utf8"))) names.add(name);
  }
  return names;
}

function main() {
  const args = process.argv.slice(2);
  const ignore: string[] = [];
  const roots: string[] = [];
  let json = false;
  let lines = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--json") json = true;
    else if (args[i] === "--lines") lines = true;
    else if (args[i] === "--ignore") ignore.push(args[++i] ?? "");
    else roots.push(args[i]);
  }
  if (roots.length === 0) {
    console.error("Usage: npm run scan:drift -- [--json] [--lines] [--ignore <substring>]... <app-path>...");
    return;
  }

  const componentNames = loadComponentNames();
  const report: { root: string; files: { file: string; findings: Finding[] }[] }[] = [];

  for (const root of roots) {
    const abs = resolve(root);
    if (!existsSync(abs) || !statSync(abs).isDirectory()) {
      console.error(`skip ${root}: not a directory`);
      continue;
    }
    const ignoreFile = join(abs, ".driftignore");
    const patterns = [
      ...ignore,
      ...(existsSync(ignoreFile)
        ? readFileSync(ignoreFile, "utf8").split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith("#"))
        : []),
    ];
    const files: string[] = [];
    walk(abs, files);
    const scanned = files
      .map((f) => relative(abs, f).replace(/\\/g, "/"))
      .filter((rel) => !isIgnored(rel, patterns))
      .map((rel) => ({ file: rel, findings: scanFile(readFileSync(join(abs, rel), "utf8"), componentNames) }))
      .filter((f) => f.findings.length > 0)
      .sort((a, b) => b.findings.length - a.findings.length);
    report.push({ root, files: scanned });
  }

  if (json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  const ruleKeys = Object.keys(RULES) as Rule[];
  for (const { root, files } of report) {
    const totals = Object.fromEntries(ruleKeys.map((r) => [r, 0])) as Record<Rule, number>;
    console.log(`\n${root}`);
    if (files.length === 0) {
      console.log("  clean");
      continue;
    }
    for (const { file, findings } of files) {
      const counts = Object.fromEntries(ruleKeys.map((r) => [r, 0])) as Record<Rule, number>;
      for (const f of findings) counts[f.rule]++;
      for (const r of ruleKeys) totals[r] += counts[r];
      const breakdown = ruleKeys.filter((r) => counts[r]).map((r) => `${r} ${counts[r]}`).join(", ");
      console.log(`  ${String(findings.length).padStart(4)}  ${file}  (${breakdown})`);
      if (lines) {
        for (const f of findings) console.log(`          ${f.line}: [${f.rule}] ${f.text.slice(0, 120)}`);
      }
    }
    const total = ruleKeys.reduce((n, r) => n + totals[r], 0);
    console.log(`\n  ${total} findings in ${files.length} files`);
    for (const r of ruleKeys) if (totals[r]) console.log(`    ${String(totals[r]).padStart(4)}  ${RULES[r]}`);
  }
}

main();
