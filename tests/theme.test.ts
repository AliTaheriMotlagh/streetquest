import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseTheme, THEME_BOOT, THEME_KEY, THEMES } from "@/lib/theme";

describe("the theme choice", () => {
  it("follows the phone unless light or dark was pinned", () => {
    assert.equal(parseTheme(null), "auto");
    assert.equal(parseTheme("weird"), "auto");
    assert.equal(parseTheme("light"), "light");
    assert.equal(parseTheme("dark"), "dark");
    assert.deepEqual(THEMES.map((x) => x.key), ["auto", "light", "dark"]);
  });
  it("the boot script reads the same key and only sets a pinned theme", () => {
    assert.ok(THEME_BOOT.includes(JSON.stringify(THEME_KEY)));
    const root = { dataset: {} as Record<string, string> };
    const run = (saved: string | null) => {
      root.dataset = {};
      new Function("document", "localStorage", THEME_BOOT)({ documentElement: root }, { getItem: () => saved });
      return root.dataset.theme;
    };
    assert.equal(run("dark"), "dark");
    assert.equal(run("light"), "light");
    assert.equal(run(null), undefined);
    assert.equal(run("auto"), undefined);
  });
});
