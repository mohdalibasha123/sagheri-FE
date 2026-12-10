# Sagheri Frontend

## Design Standards

- Preserve the existing Sagheri identity. Use the shared theme tokens in
  `src/assets/styles/abstracts/_tokens.scss` for colors, typography, spacing,
  borders, and focus treatments. Keep the warm background, terracotta primary
  actions, teal accents, and existing typefaces. Do not introduce a new palette
  or redesign established surfaces without a product requirement.
- Support Arabic-first RTL and English LTR. Use logical CSS properties, honor
  the shared language control, and check routes and interactive states at
  mobile and desktop sizes in both directions.
- Keep the global navigation and the layout space it reserves. Use existing
  components and Lucide icons; give icon-only actions accessible names.
- Use backend-provided product and specialist media. Keep portraits and promo
  videos uncropped where needed, provide a branded fallback for failed images,
  and do not load promo videos until requested on catalog cards.
- Keep public promos and protected Mux lessons separate. Do not expose private
  video URLs or weaken session takeover, entitlement checks, or DRM handling.
- Consult `docs/ui-ux-requirements-extraction.md` for the original design context
  and follow current product requirements when older documentation differs.
