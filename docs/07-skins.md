# Skins

This kit is one repository. Genre looks are CSS themes, not extra repositories or forked engines.

| Theme | Role |
|-------|------|
| `literary` | Default demo palette. Warm paper, espresso ink, clay accent. |
| `noir` | Dark crime/thriller palette. Deep charcoal, crisp bone type, crimson accent. |
| `minimal` | Quiet contemporary palette. Soft off-white, charcoal, olive accent. |

## Demo switcher

When enabled (`PUBLIC_SHOW_THEME_SWITCHER=true`), a bottom theme bar lets visitors preview skins on mobile with thumb-friendly tap targets (at least 44px). Shareable preview URLs use `?theme=literary`, `?theme=noir`, or `?theme=minimal`. The choice is stored in `localStorage` and applied in a boot script before paint so there is no flash of the wrong palette.

## Locking a theme in production

On a live author storefront, hide the switcher bar and pick one server-side default theme:

```txt
PUBLIC_SHOW_THEME_SWITCHER=false
PUBLIC_SITE_THEME=noir
```

If an author wants a different catalogue in any of these visual styles, clone this repository, replace `src/content/` and `src/data/site.ts`, and choose the matching `PUBLIC_SITE_THEME` — never maintain a second engine repo.

## Mobile first

Check every skin on a narrow viewport before desktop: wrapping header navigation, full-width checkout buttons, no horizontal overflow, and enough bottom padding above the theme bar (when shown) so footer links stay tappable.
