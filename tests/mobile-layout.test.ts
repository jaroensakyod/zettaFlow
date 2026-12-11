// Phones and tablets (≤1024px): fixes the owner asked to keep for good. Every deploy runs this test, so a
// later change that drops one of these rules fails the build instead of shipping the old bug again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

// The text of every @media block whose query matches, joined (brace-matched, so nested rules stay whole).
function media(css: string, query: RegExp) {
  const out: string[] = [];
  const at = /@media\s*([^{]+)\{/g;
  let m: RegExpExecArray | null;
  while ((m = at.exec(css))) {
    let depth = 1,
      i = at.lastIndex;
    while (depth && i < css.length) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
      i++;
    }
    if (query.test(m[1])) out.push(css.slice(at.lastIndex, i - 1));
  }
  return out.join("\n");
}
const squash = (s: string) => s.replace(/\s+/g, " ");

test("mobile: the page never scrolls sideways (≤1024px)", async () => {
  const home = squash(media(await readFile("src/app/styles/home.css", "utf8"), /max-width:\s*1024px/));
  assert.match(home, /html, body \{ overflow-x: clip; \}/, "html/body must clip sideways overflow on phones and tablets");
  // Sales chart: the bar cards sit inside the chart, not beside a thin bar where they stick out past the screen.
  assert.match(home, /\.hd-chart \{ overflow-x: clip; \}/);
  assert.match(home, /\.hd-bars \{ position: relative; \}/);
  assert.match(home, /\.hd-group \{ position: static; \}/);
  assert.match(home, /max-width: calc\(100% - 16px\)/);
});

test("mobile: day numbers under a month do not overlap on phones", async () => {
  const phone = squash(media(await readFile("src/app/styles/home.css", "utf8"), /max-width:\s*639px/));
  assert.match(phone, /\.hd-chart\.dense \.hd-group:nth-child\(even\) small \{ visibility: hidden; \}/);
});

test("mobile: the top bar is never covered by the browser's bar or the notch", async () => {
  const css = await readFile("src/app/globals.css", "utf8");
  const phone = squash(media(css, /max-width:\s*720px/)),
    tablet = squash(media(css, /min-width:\s*721px\)\s*and\s*\(max-width:\s*1024px/));
  assert.match(phone, /\.workspace-body > \.topnav \{ padding-top: calc\(10px \+ env\(safe-area-inset-top\)\); \}/);
  assert.match(tablet, /\.workspace-body > \.topnav \{ height: calc\(64px \+ env\(safe-area-inset-top\)\); padding-top: env\(safe-area-inset-top\); \}/);
  assert.match(squash(media(css, /max-width:\s*680px/)), /header\.lp-header \{ padding-top: calc\(12px \+ env\(safe-area-inset-top\)\); \}/);
  assert.match(squash(media(css, /min-width:\s*681px\)\s*and\s*\(max-width:\s*1024px/)), /header\.lp-header \{ padding-top: calc\(14px \+ env\(safe-area-inset-top\)\); \}/);
});

test("mobile: the top bar scrolls away instead of covering the content", async () => {
  const tab = squash(media(await readFile("src/app/globals.css", "utf8"), /max-width:\s*1024px/));
  assert.match(tab, /\.workspace-body > \.topnav \{ position: relative; top: auto; \}/);
});

test("mobile: no zoom — fixed scale and 16px chat inputs", async () => {
  const layout = await readFile("src/app/layout.tsx", "utf8");
  assert.match(layout, /maximumScale: 1/);
  assert.match(layout, /viewportFit: "cover"/);
  const tab = squash(media(await readFile("src/app/globals.css", "utf8"), /max-width:\s*1024px/));
  assert.match(tab, /\.flow-input input:not\(\[type="file"\]\) \{[^}]*font-size: 16px/, "น้องโฟลว์ input must stay 16px or iOS zooms in");
  assert.match(tab, /\.support-panel form input \{[^}]*font-size: 16px/, "support chat input must stay 16px or iOS zooms in");
});

test("mobile: these fixes never reach the desktop layout", async () => {
  // Outside any @media block, none of the phone-only rules may appear.
  for (const file of ["src/app/globals.css", "src/app/styles/home.css"]) {
    let css = await readFile(file, "utf8");
    css = css.replace(/@media[^{]+\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
    assert.doesNotMatch(css, /safe-area-inset-top\)\); \}\s*$/m, file);
    assert.doesNotMatch(css, /html, body \{ overflow-x: clip; \}/, file);
    assert.doesNotMatch(css, /\.hd-group \{ position: static; \}/, file);
  }
});
