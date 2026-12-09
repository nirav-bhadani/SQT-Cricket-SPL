<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Project conventions (SPL Live)

Scaffolded with kavan-setup-nextjs. Follow these rules for every change.

### Structure
```
src/
  app/                 routes only (page.tsx composes sections; metadata via lib/metadata.ts)
    globals.css        ALL design tokens + base + common classes (@utility)
    styleguide/        living design-system page (noindex)
  components/
    layout/            header, footer, mobile-menu, skip-link, current-year
    providers/         Providers (Motion + Lenis), SmoothScroll (Lenis ↔ GSAP ticker)
    sections/          page sections (hero, feature-grid, cta-band …), one per file
    ui/                primitives: Button, Section, SectionHeading, Reveal
    seo/               JsonLd
  config/site.ts       business facts, nav, CTA, routes: single source of truth
  lib/                 utils (cn), gsap, motion, metadata, schema, fonts
public/images/         source images (≤2560px, served through next/image)
```

### Styling
- Tailwind v4 CSS-first. Tokens live in `src/app/globals.css` (`@theme`). Never hard-code hex colours or px font sizes in components.
- Use **semantic colours**: `bg-canvas`, `bg-surface`, `text-ink` (headings), `text-copy` (body), `text-muted`, `border-line`, `bg-primary` / `text-on-primary`, `text-link`. Raw scales (`brand-500`, `gray-200`) are for decoration only.
- Section tones: `<Section tone="default|surface|dark|brand">` flips every semantic colour inside it.
- Type: `type-display`, `type-h1`…`type-h4`, `type-lead`, `type-body`, `type-small`, `type-eyebrow` (visual style). The HTML heading level stays semantic (one h1 per page). Sizes are fluid (`clamp`).
- Layout: `container-site` / `container-narrow`, vertical rhythm `section` / `section-sm`, gaps `gap-grid` / `mt-stack`.
- Combine classes with `cn()` (it knows the custom font-size tokens).
- **Breakpoints are desktop-first and fixed**: write the 1920 design unprefixed, then override with `max-bp1800:` … `max-bp375:` (the 16 kavan breakpoints). The default `sm/md/lg/xl` variants are disabled on purpose.

### Animation
- **GSAP**: import only from `@/lib/gsap` (`gsap`, `ScrollTrigger`, `SplitText`, `useGSAP`, `motionQueries`). Always `useGSAP(…, { scope })` + `gsap.matchMedia()` with `motionQueries.motionOk`. Animate transform/opacity only.
- **Motion**: use `m.*` components (LazyMotion strict) and presets from `@/lib/motion`. `<Reveal>` is for below-the-fold content only.
- **Lenis** runs globally through `SmoothScroll` (GSAP ticker). For scrollable panels add `data-lenis-prevent`. To lock scroll call `useLenis()?.stop()`.
- **Never animate the hero headline or hero image from opacity 0.** It is the LCP and must be visible on first paint.

### Next.js 16 rules
- Server components by default. `"use client"` only on interactive leaves, never on pages or layouts.
- Cache Components is on: don't call `new Date()`, `Math.random()`, `cookies()` and similar in shared server components without `"use cache"` or `<Suspense>` (see `current-year.tsx`).
- Images: `next/image` always. `fill` needs `sizes`. The LCP image gets `fetchPriority="high"` (`priority` is deprecated). Quality is 75 or 85 (`images.qualities`).
- Metadata per page: `export const metadata = pageMetadata({ title, description, path })`. Add new static routes to `site.routes` for the sitemap.
- Read `node_modules/next/dist/docs/` before using an API you are unsure about.

### Quality gates (run before saying work is done)
- `npm run check` (lint + typecheck + prettier) and `npm run build` must pass.
- Responsive: kavan-responsive-skill audit, 0 errors at all 17 widths.
- Performance: kavan-performance audit on a production build. Mobile ≥90, LCP ≤2.5 s, CLS ≤0.1, TBT ≤200 ms.
