# Design System

The design system is the single source of truth for visual identity. All components compose from the tokens defined in `app/globals.css` (shadcn/ui CSS variables). No raw hex values in components, no one-off spacings, no hard-coded fonts.

---

## Token Layers

Tokens live in `app/globals.css` as CSS variables wired into Tailwind. Three layers:

1. **Primitive tokens** — raw values (color ramps, font sizes, spacing scale).
2. **Semantic tokens** — meaningful aliases (`--color-primary`, `--color-destructive`, `--background`). Components use only these.
3. **Component tokens** (optional) — per-component overrides.

Components use `bg-primary`, `text-foreground`, `border-border` — never `bg-sky-500`, `text-slate-900`. That's the contract that lets us re-skin the entire app by editing one file.

---

## Typography

Latin + Arabic fonts loaded via `next/font/google`. The locale layout assigns them via CSS variables:

```css
/* app/globals.css */
:root {
  font-family: var(--font-inter), system-ui, sans-serif;
}
[dir="rtl"] {
  font-family: var(--font-arabic), system-ui, sans-serif;
}
```

Arabic script renders heavier — if a future brand guide raises the Arabic default by a step, apply via `[dir="rtl"]` CSS, not by branching in component code.

---

## Spacing Scale

Stick to Tailwind's default 4-px scale: `0, 0.5, 1, 2, 3, 4, 6, 8, 10, 12, 16, 20, 24`. Avoid arbitrary `p-[13px]` — if the design asks for it, revisit the design.

---

## Primitive Components

Every primitive lives in `components/ui/` (shadcn/ui). Each primitive:

1. Uses CVA for variants.
2. Forwards a `ref`.
3. Spreads `...props` onto the underlying element.
4. Accepts a `className` prop merged via `cn()`.

**Never** modify files in `components/ui/` directly — if a primitive needs a new variant, add it via CVA, not by editing the shadcn source. If a new primitive is needed, add it with `npx shadcn@latest add <component>`.

---

## Iconography

- Use **`lucide-react`** as the default icon library — consistent stroke weight, tree-shakable.
- Icons default to `h-4 w-4` inline with text; `h-5 w-5` in buttons; `h-6 w-6` in section headers.
- All decorative icons inside buttons get `aria-hidden="true"` — the button's visible or `aria-label` text carries the meaning.

---

## Motion

Keep it restrained. Use Tailwind transitions for hover/focus/open states.

- Default duration: `duration-200`.
- Respect `prefers-reduced-motion`: `motion-reduce:transition-none motion-reduce:animate-none`.

---

## Component Reuse — Decision Ladder

Before writing new JSX, walk the ladder:

1. **Use a primitive from `components/ui/`** — Button, Input, Card, Dialog, Table, etc.
2. **Compose primitives into a shared component** in `components/shared/` — name it after the domain concept (`DataTable`, `StatusBadge`, `ConfirmDialog`).
3. **Feature-specific component** in `components/dashboard/` or `components/portal/` if only one app uses it.
4. **If a pattern appears 3+ times** across features, extract it. Two is coincidence; three is a pattern.

Anti-pattern: copy-pasting a card with tweaked classes into multiple feature folders. Extract the shared shell and pass content via children/props.
