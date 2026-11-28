import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class", '[data-surface="dark"]'],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: "var(--fp-surface)",
        "surface-elevated": "var(--fp-surface-elevated)",
        "surface-muted": "var(--fp-surface-muted)",
        ink: "var(--fp-ink)",
        "ink-muted": "var(--fp-ink-muted)",
        border: "var(--fp-border)",
        "border-subtle": "var(--fp-border-subtle)",
        accent: "var(--fp-accent)",
        "accent-foreground": "var(--fp-accent-fg)",
        "accent-text": "var(--fp-accent-text)",
        status: {
          filled: "var(--fp-status-filled)",
          missing: "var(--fp-status-missing)",
          conflict: "var(--fp-status-conflict)",
          human: "var(--fp-status-human)",
          hazard: "var(--fp-status-hazard)",
          ok: "var(--fp-status-ok)",
          offline: "var(--fp-status-offline)",
          live: "var(--fp-status-live)",
        },
      },
      fontFamily: {
        sans: "var(--fp-font-sans)",
        mono: "var(--fp-font-mono)",
      },
      borderRadius: {
        fp: "var(--fp-radius-md)",
        "fp-lg": "var(--fp-radius-lg)",
      },
    },
  },
  plugins: [],
};

export default config;
