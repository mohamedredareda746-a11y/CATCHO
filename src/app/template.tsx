import React from "react";

/**
 * Page transitions (§2 — section/page transitions): Next.js remounts the
 * template on every navigation, replaying a short fade/rise. Transform+
 * opacity only; neutralized instantly under prefers-reduced-motion
 * (global CSS kill-switch). No state lives here, so forms are unaffected.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
