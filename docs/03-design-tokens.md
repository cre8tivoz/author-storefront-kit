# Design tokens

## Token philosophy

This system is intentionally controlled.

The storefront should feel premium, editorial, calm, and modern.
Brand variation must come through token swaps, not random component invention.

## Foundations

### Colour tokens
Use semantic token names only.

```css
:root {
  --bg: #f7f5f1;
  --surface: #ffffff;
  --surface-muted: #efe9df;
  --text: #171411;
  --text-muted: #5f564e;
  --border: #d7cdc0;
  --brand: #36261c;
  --brand-strong: #21150e;
  --accent: #b46a3a;
  --accent-soft: #ead5c7;
  --success: #256b45;
  --warning: #9a6a17;
  --error: #9f2f2f;
  --focus: #0f62fe;
  --shadow: 0 10px 30px rgba(0, 0, 0, 0.08);
}
```

### Dark mode
`noir` is the dark theme preset in this repo. The kit demo has a mobile-first theme bar so you can compare Literary, Noir, and Minimal on one URL. Client sites should hide the bar (`PUBLIC_SHOW_THEME_SWITCHER=false`) and ship a single `PUBLIC_SITE_THEME`.

Do not maintain a second engine repo for crime (or any other genre). Swap content, keep the theme.

### Typography tokens
Editorial without becoming fussy. Display and body faces are self-hosted via `@fontsource/cormorant-garamond` and `@fontsource/inter` — do not add a Google Fonts stylesheet.

```css
:root {
  --font-display: "Cormorant Garamond", Georgia, serif;
  --font-body: "Inter", "Helvetica Neue", Arial, sans-serif;

  --text-xs: 0.75rem;
  --text-sm: 0.875rem;
  --text-base: 1rem;
  --text-lg: 1.125rem;
  --text-xl: 1.25rem;
  --text-2xl: 1.5rem;
  --text-3xl: 2rem;
  --text-4xl: 2.75rem;
  --text-5xl: 4rem;

  --leading-tight: 1.1;
  --leading-snug: 1.25;
  --leading-normal: 1.5;
  --leading-relaxed: 1.7;
}
```

### Spacing tokens
Use a 4px base with an 8px-friendly rhythm.

```css
:root {
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-5: 1.25rem;
  --space-6: 1.5rem;
  --space-8: 2rem;
  --space-10: 2.5rem;
  --space-12: 3rem;
  --space-16: 4rem;
  --space-20: 5rem;
  --space-24: 6rem;
}
```

### Radius tokens
```css
:root {
  --radius-sm: 0.375rem;
  --radius-md: 0.75rem;
  --radius-lg: 1.25rem;
  --radius-xl: 2rem;
  --radius-pill: 999px;
}
```

### Layout tokens
```css
:root {
  --container-xs: 40rem;
  --container-sm: 48rem;
  --container-md: 64rem;
  --container-lg: 72rem;
  --container-xl: 80rem;
}
```

## Component tokens

### Buttons

Primary:
- filled brand background
- white or near-white text
- medium radius
- no novelty gradients

Secondary:
- transparent or surface background
- border visible
- same height as primary

Text link:
- underline on hover and focus
- must remain visible without colour alone

### Product cards
- image first
- strong title hierarchy
- muted metadata line
- clean price block
- CTA visible without hover
- avoid dense badges

### Book hero
- cover image prominent
- title and subtitle grouped tightly
- author attribution secondary
- format selector or product options clear
- buy CTA above the fold on mobile where possible

### Trust and reassurance blocks
Allowed:
- shipping origin
- signed edition note
- secure checkout note
- instant ebook delivery note

Not allowed:
- fake urgency
- countdown timers
- noisy trust badge spam

## Visual direction

### Mood
- premium indie publishing
- literary but not dusty
- direct commerce without Shopify energy
- restrained motion
- editorial spacing
- tactile imagery

### Motion
Keep subtle.

Allowed:
- fade
- small rise
- gentle image zoom
- hover state polish

Not allowed:
- parallax gimmicks
- text scrambling
- auto-rotating carousels
- loud motion in checkout path

## Accessibility token requirements

- focus ring always visible
- minimum contrast AA
- body text should not rely on low-contrast muted tones
- buttons must not depend on colour alone for state
- links must remain identifiable

## Brand customisation rules

### Allowed customisation
- brand colour
- accent colour
- typography pairing within approved ranges
- image style
- border radius range
- section order within approved templates

### Not allowed without bespoke scope
- changing checkout architecture
- replacing Stripe Checkout with a custom card form
- arbitrary component additions that break the system
- complex animations
- layout changes that damage mobile hierarchy

## Suggested starter themes

### Theme A — Literary warm
- warm paper background
- deep espresso brand
- clay accent

### Theme B — Contemporary minimal
- off-white background
- charcoal brand
- muted olive accent

### Theme C — Bold nonfiction
- light neutral background
- near-black brand
- rust or deep cobalt accent
