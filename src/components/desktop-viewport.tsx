"use client";
import { useEffect } from "react";
import { DESKTOP_WIDTH, fitViewport } from "@/lib/desktop-fit";

// Keeps the computer-width viewport (src/lib/desktop-fit.ts) on rotation and blocks iOS pinch zoom.
export function DesktopViewport() {
  useEffect(() => {
    const fit = () => fitViewport(DESKTOP_WIDTH);
    fit();
    // iOS Safari ignores user-scalable=no; block its pinch gesture directly.
    const noPinch = (e: Event) => {
      if (document.documentElement.classList.contains("desktop-fit")) e.preventDefault();
    };
    // Next rewrites the viewport tag on client navigation; put the computer width back each time.
    const watch = new MutationObserver(fit);
    watch.observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ["content"] });
    window.addEventListener("orientationchange", fit);
    document.addEventListener("gesturestart", noPinch);
    return () => {
      watch.disconnect();
      window.removeEventListener("orientationchange", fit);
      document.removeEventListener("gesturestart", noPinch);
    };
  }, []);
  return null;
}
