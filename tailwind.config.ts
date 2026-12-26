import type { Config } from "tailwindcss";

/** Catch design tokens (shadcn/ui-compatible CSS variables + brand palette). */
export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#14201C",
        pine: "#0E5A46",
        pine2: "#12805F",
        sand: "#F6F1E7",
        clay: "#C96F2E",
        gold: "#D9A441",
        paper: "#FCFAF5",
        line: "#E7DFCE",
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: { DEFAULT: "#0E5A46", foreground: "#FFFFFF" },
        secondary: { DEFAULT: "#F6F1E7", foreground: "#14201C" },
        muted: { DEFAULT: "#F6F1E7", foreground: "#6B7280" },
        accent: { DEFAULT: "#D9A441", foreground: "#14201C" },
        destructive: { DEFAULT: "#B91C1C", foreground: "#FFFFFF" },
        card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        display: ["'Playfair Display'", "serif"],
      },
      boxShadow: {
        card: "0 8px 30px rgba(20,32,28,.08)",
        pop: "0 18px 50px rgba(20,32,28,.16)",
        lift: "0 14px 44px rgba(20,32,28,.14)",
        soft: "0 2px 10px rgba(20,32,28,.05)",
      },
      keyframes: {
        "fade-up": { from: { opacity: "0", transform: "translateY(14px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "dialog-in": { from: { opacity: "0", transform: "translate(-50%,-48%) scale(.97)" }, to: { opacity: "1", transform: "translate(-50%,-50%) scale(1)" } },
        "toast-in": { from: { opacity: "0", transform: "translateY(8px)" }, to: { opacity: "1", transform: "translateY(0)" } },
        "fade-in": { from: { opacity: "0" }, to: { opacity: "1" } },
        "drawer-in": { from: { transform: "translateX(100%)" }, to: { transform: "translateX(0)" } },
        "drawer-in-rtl": { from: { transform: "translateX(-100%)" }, to: { transform: "translateX(0)" } },
        "badge-pop": { "0%": { transform: "scale(1)" }, "40%": { transform: "scale(1.45)" }, "100%": { transform: "scale(1)" } },
        shimmer: { from: { backgroundPosition: "200% 0" }, to: { backgroundPosition: "-200% 0" } },
        "check-pop": { "0%": { transform: "scale(.6)" }, "60%": { transform: "scale(1.15)" }, "100%": { transform: "scale(1)" } },
      },
      animation: {
        "fade-up": "fade-up .6s ease both",
        "dialog-in": "dialog-in .2s ease both",
        "toast-in": "toast-in .25s ease both",
        "fade-in": "fade-in .25s ease both",
        "drawer-in": "drawer-in .3s cubic-bezier(.32,.72,0,1) both",
        "drawer-in-rtl": "drawer-in-rtl .3s cubic-bezier(.32,.72,0,1) both",
        "badge-pop": "badge-pop .35s ease both",
        shimmer: "shimmer 1.6s linear infinite",
        "check-pop": "check-pop .3s ease both",
      },
    },
  },
  plugins: [],
} satisfies Config;
