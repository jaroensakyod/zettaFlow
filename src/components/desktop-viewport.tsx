"use client";
import { useEffect } from "react";

// Phones and tablets (screen ≤1024px) see the workspace exactly as on a computer: the page is laid out 1280px wide,
// scaled down to fit the screen, and zoom is locked at that scale. Computers (wider screens) are left untouched.
export const DESKTOP_WIDTH = 1280;

// Runs before the first paint (inline script) and again on client navigation / rotation (effect).
function fitViewport(W: number) {
  const s = screen;
  const land = window.matchMedia && window.matchMedia("(orientation: landscape)").matches;
  const sw = land ? Math.max(s.width, s.height) : Math.min(s.width, s.height);
  if (!sw || sw > 1024) return;
  const m = document.querySelector('meta[name="viewport"]');
  if (!m) return;
  if (!m.hasAttribute("data-device")) m.setAttribute("data-device", m.getAttribute("content") || "");
  const k = Math.round((sw / W) * 10000) / 10000;
  const c = "width=" + W + ", initial-scale=" + k + ", minimum-scale=" + k + ", maximum-scale=" + k + ", user-scalable=no, viewport-fit=cover";
  if (m.getAttribute("content") !== c) m.setAttribute("content", c);
  document.documentElement.classList.add("desktop-fit");
}
const FIT = `(${fitViewport.toString()})(${DESKTOP_WIDTH});`;

export function DesktopViewport() {
  useEffect(() => {
    const fit = () => fitViewport(DESKTOP_WIDTH);
    fit();
    // iOS Safari ignores user-scalable=no; block its pinch gesture directly.
    const noPinch = (e: Event) => {
      if (document.documentElement.classList.contains("desktop-fit")) e.preventDefault();
    };
    window.addEventListener("orientationchange", fit);
    document.addEventListener("gesturestart", noPinch);
    return () => {
      window.removeEventListener("orientationchange", fit);
      document.removeEventListener("gesturestart", noPinch);
      // Leaving the workspace (e.g. back to the home page): give the page the normal phone viewport again.
      const m = document.querySelector('meta[name="viewport"]');
      const device = m?.getAttribute("data-device");
      if (m && device != null) {
        m.setAttribute("content", device);
        m.removeAttribute("data-device");
      }
      document.documentElement.classList.remove("desktop-fit");
    };
  }, []);
  return <script dangerouslySetInnerHTML={{ __html: FIT }} />;
}
