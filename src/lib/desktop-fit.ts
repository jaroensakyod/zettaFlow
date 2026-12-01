// Phones and tablets (screen ≤1024px) see every page exactly as on a computer: the page is laid out 1280px wide,
// scaled down to fit the screen, and zoom is locked at that scale. Computers (wider screens) are left untouched.
export const DESKTOP_WIDTH = 1280;

// Runs before the first paint (inline script) and again on client navigation / rotation (effect).
export function fitViewport(W: number) {
  const s = screen;
  const land = window.matchMedia && window.matchMedia("(orientation: landscape)").matches;
  const sw = land ? Math.max(s.width, s.height) : Math.min(s.width, s.height);
  if (!sw || sw > 1024) return;
  const k = Math.round((sw / W) * 10000) / 10000;
  const c = "width=" + W + ", initial-scale=" + k + ", minimum-scale=" + k + ", maximum-scale=" + k + ", user-scalable=no, viewport-fit=cover";
  // Next may stream in more than one viewport tag; the browser reads the last, so set them all.
  document.querySelectorAll('meta[name="viewport"]').forEach(function (m) {
    if (m.getAttribute("content") !== c) m.setAttribute("content", c);
  });
  document.documentElement.classList.add("desktop-fit");
}
export const FIT = `(${fitViewport.toString()})(${DESKTOP_WIDTH});`;
