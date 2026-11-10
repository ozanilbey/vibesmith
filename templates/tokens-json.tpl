{
  "$schema": "https://tr.designtokens.org/format/",
  "color": {
    "$type": "color",
    "background": { "$value": "oklch(1 0 0)" },
    "foreground": { "$value": "oklch(0.145 0 0)" },
    "primary": { "$value": "oklch(0.205 0 0)" },
    "primary-foreground": { "$value": "oklch(0.985 0 0)" },
    "muted": { "$value": "oklch(0.97 0 0)" },
    "muted-foreground": { "$value": "oklch(0.556 0 0)" },
    "border": { "$value": "oklch(0.922 0 0)" },
    "ring": { "$value": "oklch(0.708 0 0)" },
    "destructive": { "$value": "oklch(0.577 0.245 27.325)" }
  },
  "spacing": {
    "$type": "dimension",
    "xs": { "$value": "0.25rem" },
    "sm": { "$value": "0.5rem" },
    "md": { "$value": "1rem" },
    "lg": { "$value": "1.5rem" },
    "xl": { "$value": "2rem" },
    "2xl": { "$value": "3rem" }
  },
  "radius": {
    "$type": "dimension",
    "sm": { "$value": "0.375rem" },
    "md": { "$value": "0.5rem" },
    "lg": { "$value": "0.625rem" },
    "xl": { "$value": "0.875rem" },
    "full": { "$value": "9999px" }
  },
  "font": {
    "family": {
      "$type": "fontFamily",
      "sans": { "$value": ["var(--font-sans)", "ui-sans-serif", "system-ui", "sans-serif"] },
      "mono": { "$value": ["ui-monospace", "SFMono-Regular", "Menlo", "monospace"] }
    },
    "size": {
      "$type": "dimension",
      "xs": { "$value": "0.75rem" },
      "sm": { "$value": "0.875rem" },
      "md": { "$value": "1rem" },
      "lg": { "$value": "1.125rem" },
      "xl": { "$value": "1.25rem" },
      "2xl": { "$value": "1.5rem" },
      "3xl": { "$value": "1.875rem" }
    },
    "weight": {
      "$type": "fontWeight",
      "regular": { "$value": 400 },
      "medium": { "$value": 500 },
      "semibold": { "$value": 600 }
    },
    "line-height": {
      "$type": "number",
      "tight": { "$value": 1.25 },
      "normal": { "$value": 1.5 }
    }
  }
}
