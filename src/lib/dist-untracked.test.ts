import { execFileSync } from "node:child_process";
import { expect, it } from "vitest";

// dist/ is compiled from companies.ts and globals.css, which hold private
// company presets locally under skip-worktree. Tracking it would publish them.
it("keeps dist/ out of git", () => {
  const tracked = execFileSync("git", ["ls-files", "--", "dist"], { encoding: "utf8" });
  expect(tracked).toBe("");
});
