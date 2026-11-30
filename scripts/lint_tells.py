"""Report "generated-looking" design tells on rendered pages.

Loads each URL in headless Edge (fresh, throwaway browser context) and flags:
  eyebrow   small, uppercase, letter-spaced text directly above an h1/h2
  stripe    a thick colored left border on a card-like box
  arrow     link or button text ending in an arrow glyph or lucide arrow icon
  accent    a heading where exactly one inline span is colored differently

This is a report, not a gate: it always exits 0 so false positives on
legitimate small-caps labels never block anything.

Usage:
  python scripts/lint_tells.py http://localhost:3031 https://lucidsky.app
  python scripts/lint_tells.py --json https://burlingtonbeaches.com
"""

import argparse
import json
import sys
from pathlib import Path

from playwright.sync_api import Error as PlaywrightError
from playwright.sync_api import sync_playwright

CHECKS_JS = r"""
() => {
  const findings = [];

  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== "hidden" && s.display !== "none";
  };

  const selector = (el) => {
    const parts = [];
    while (el && el.nodeType === 1 && el !== document.body && parts.length < 6) {
      if (el.id) { parts.unshift(`#${CSS.escape(el.id)}`); break; }
      let part = el.tagName.toLowerCase();
      const sameTag = el.parentElement
        ? [...el.parentElement.children].filter((c) => c.tagName === el.tagName)
        : [];
      if (sameTag.length > 1) part += `:nth-of-type(${sameTag.indexOf(el) + 1})`;
      parts.unshift(part);
      el = el.parentElement;
    }
    return parts.join(" > ");
  };

  const text = (el) => (el.innerText || el.textContent || "").trim().replace(/\s+/g, " ");
  const snippet = (el) => text(el).slice(0, 80);
  const add = (rule, el, detail) =>
    findings.push({ rule, selector: selector(el), text: snippet(el), detail });

  // eyebrow: the visible element right before a heading, or right before the
  // heading's wrapper when the heading is the wrapper's first child.
  const isEyebrow = (el, heading) => {
    const t = text(el);
    if (!t || t.length > 60 || !visible(el)) return false;
    // Style can sit on the element or on its only child (<p><span class=...>).
    let styled = el;
    while (styled.children.length === 1 && text(styled.children[0]) === t) styled = styled.children[0];
    const s = getComputedStyle(styled);
    const size = parseFloat(s.fontSize);
    const headingSize = parseFloat(getComputedStyle(heading).fontSize);
    const letters = t.replace(/[^A-Za-z]/g, "");
    const upper = s.textTransform === "uppercase" || (letters.length >= 3 && letters === letters.toUpperCase());
    const ls = s.letterSpacing === "normal" ? 0 : parseFloat(s.letterSpacing);
    return upper && ls / size >= 0.04 && size <= 15 && size < headingSize * 0.75;
  };

  for (const h of document.querySelectorAll("h1, h2")) {
    if (!visible(h)) continue;
    let prev = h.previousElementSibling;
    if (!prev && h.parentElement) prev = h.parentElement.previousElementSibling;
    if (prev && isEyebrow(prev, h)) {
      add("eyebrow", prev, `above ${h.tagName.toLowerCase()} "${snippet(h).slice(0, 40)}"`);
    }
  }

  // stripe: thick, opaque left border that is heavier than the other sides.
  const transparent = (c) => c === "transparent" || /rgba\([^)]*,\s*0\)$/.test(c);
  for (const el of document.querySelectorAll("body *")) {
    const s = getComputedStyle(el);
    const left = parseFloat(s.borderLeftWidth);
    if (left < 2 || s.borderLeftStyle === "none" || transparent(s.borderLeftColor)) continue;
    const others = Math.max(parseFloat(s.borderTopWidth), parseFloat(s.borderRightWidth), parseFloat(s.borderBottomWidth));
    if (others >= left) continue;
    const r = el.getBoundingClientRect();
    if (r.height < 24 || r.width < 80 || !visible(el)) continue;
    add("stripe", el, `border-left ${s.borderLeftWidth} ${s.borderLeftColor}`);
  }

  // arrow: text ending in an arrow glyph, or a lucide arrow icon as last child.
  const arrowGlyph = /(→|↗|⟶|➔|➜|➝|➞|⇢|›|»|->)\s*$/;
  for (const el of document.querySelectorAll("a, button, [role=button]")) {
    if (!visible(el)) continue;
    const t = text(el);
    const last = el.lastElementChild;
    const lastIcon = last && last.tagName.toLowerCase() === "svg"
      && /lucide-(arrow-right|arrow-up-right|move-right)\b/.test(last.getAttribute("class") || "");
    if (arrowGlyph.test(t)) add("arrow", el, "text ends in an arrow glyph");
    else if (lastIcon && t) add("arrow", el, `trailing ${last.getAttribute("class").match(/lucide-[\w-]+/)[0]} icon`);
  }

  // accent: exactly one inline descendant whose color (or gradient text)
  // differs from the heading's own color, with other text around it.
  for (const h of document.querySelectorAll("h1, h2, h3")) {
    if (!visible(h)) continue;
    const base = getComputedStyle(h).color;
    const odd = [...h.querySelectorAll("span, em, strong, mark, i, b")].filter((d) => {
      const s = getComputedStyle(d);
      const gradient = s.backgroundClip === "text" || s.webkitBackgroundClip === "text";
      return text(d) && (s.color !== base || gradient) && !d.closest("svg");
    });
    // Ignore nested matches (a styled span inside another styled span).
    const outer = odd.filter((d) => !odd.some((o) => o !== d && o.contains(d)));
    if (outer.length === 1 && text(outer[0]).length < text(h).length) {
      add("accent", h, `"${snippet(outer[0])}" colored ${getComputedStyle(outer[0]).color}`);
    }
  }

  return findings;
}
"""


def target_url(arg: str) -> str:
    path = Path(arg)
    return path.resolve().as_uri() if path.exists() else arg


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("urls", nargs="+", help="URLs or local HTML files to check")
    parser.add_argument("--json", action="store_true", help="print findings as JSON")
    parser.add_argument("--width", type=int, default=1280, help="viewport width (default 1280)")
    args = parser.parse_args()

    report: dict[str, list[dict] | str] = {}
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="msedge", headless=True)
        for arg in args.urls:
            url = target_url(arg)
            context = browser.new_context(viewport={"width": args.width, "height": 900})
            page = context.new_page()
            try:
                response = page.goto(url, wait_until="domcontentloaded", timeout=30000)
                if response and response.status >= 400:
                    report[arg] = f"failed to load: HTTP {response.status}"
                    context.close()
                    continue
                try:
                    page.wait_for_load_state("networkidle", timeout=10000)
                except PlaywrightError:
                    pass
                report[arg] = page.evaluate(CHECKS_JS)
            except PlaywrightError as e:
                report[arg] = f"failed to load: {str(e).splitlines()[0]}"
            context.close()
        browser.close()

    if args.json:
        print(json.dumps(report, indent=2, ensure_ascii=False))
        return

    sys.stdout.reconfigure(encoding="utf-8")
    for url, findings in report.items():
        print(f"\n{url}")
        if isinstance(findings, str):
            print(f"  {findings}")
            continue
        if not findings:
            print("  no tells found")
            continue
        for f in findings:
            print(f"  [{f['rule']}] {f['selector']}")
            print(f"      {f['detail']}  |  {f['text']}")


if __name__ == "__main__":
    main()
