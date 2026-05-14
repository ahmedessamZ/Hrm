# Styling

**Tailwind CSS** is the default. Reach for it first for every spacing, color, typography, and layout decision. Only drop to custom CSS for things Tailwind cannot express cleanly.

---

## Tailwind-First Principle

Use a Tailwind utility if one exists. Don't write:

```css
/* ❌ */
.card-title { font-size: 1.25rem; font-weight: 600; margin-bottom: 0.5rem; }
```

When you can write:

```tsx
/* ✅ */
<h2 className="text-xl font-semibold mb-2">{title}</h2>
```

**Exceptions** (okay to write CSS):
- Custom `@keyframes` beyond what Tailwind provides.
- Complex selectors (`:has()`, `::after` with content) where the utility chain becomes unreadable.
- Design-token CSS variables in `app/globals.css`.

---

## `cn()` Helper

Every component that composes classes uses `cn()` from `lib/utils.ts` (clsx + tailwind-merge):

```ts
import { cn } from '@/lib/utils';

<button
  className={cn(
    'inline-flex items-center rounded-md px-4 py-2',
    'bg-primary text-primary-foreground hover:bg-primary/90',
    disabled && 'opacity-50 pointer-events-none',
    className,
  )}
/>
```

Never concatenate classes with `+` or template strings — `cn()` is the only way.

---

## Variants with `class-variance-authority`

For new primitives use **CVA**:

```ts
import { cva, type VariantProps } from 'class-variance-authority';

const buttonVariants = cva(
  'inline-flex items-center justify-center rounded-md font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none',
  {
    variants: {
      variant: {
        default:     'bg-primary text-primary-foreground hover:bg-primary/90',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        ghost:       'hover:bg-accent hover:text-accent-foreground',
      },
      size: {
        sm: 'h-9 px-3 text-sm',
        md: 'h-10 px-4',
        lg: 'h-12 px-6 text-lg',
      },
    },
    defaultVariants: { variant: 'default', size: 'md' },
  },
);
```

Callers pick a variant prop — they don't pass raw classes for color/size.

---

## RTL — Always Use Logical Properties

| ❌ Physical | ✅ Logical (Tailwind) |
|------------|----------------------|
| `ml-4` / `mr-4` | `ms-4` / `me-4` |
| `pl-6` / `pr-6` | `ps-6` / `pe-6` |
| `left-0` / `right-0` | `start-0` / `end-0` |
| `border-l` / `border-r` | `border-s` / `border-e` |
| `text-left` | `text-start` |
| `rounded-l-md` | `rounded-s-md` |

The locale layout sets `dir="rtl"` on `<html>` for Arabic; logical classes flip automatically.

**Icons and chevrons** inside navigation or pagination must mirror:

```tsx
<ChevronRight className="rtl:rotate-180" />
```

---

## Responsive Design

- **Mobile-first** — unprefixed utilities apply everywhere; add breakpoint prefixes for larger screens.
- Standard breakpoints: `sm` 640px, `md` 768px, `lg` 1024px, `xl` 1280px.
- The Employee Portal (`portal/`) is mobile-first; the HR Dashboard (`dashboard/`) is desktop-first.

---

## Dark Mode

Drive it with Tailwind's `class` strategy. All color utilities use design-system tokens (`bg-background`, `text-foreground`, `border-border`) — never raw Tailwind colors like `bg-slate-900`.

---

## Accessibility

- Every interactive element has a visible `focus-visible:` state (`ring-2 ring-ring`).
- Color pairs meet WCAG AA contrast — test tokens, not one-off hex.
- Never rely on color alone to convey meaning — add an icon or text label.
- Touch targets are ≥ 44×44 px on mobile (`min-h-11 min-w-11`).
- Use semantic HTML first (`button`, `a`, `nav`, `main`, `article`). A `div` with `onClick` is almost always wrong.
- Loading spinners must have `role="status"` and `aria-label`.

---

## Styling Anti-Patterns (Don't)

- ❌ Inline `style={{ ... }}` — use Tailwind. Dynamic values go through CSS variables: `style={{ '--progress': `${pct}%` }}`.
- ❌ Global class overrides in `globals.css` targeting arbitrary components.
- ❌ `!important` — if you need it, the cascade is wrong.
- ❌ `bg-[#ff00ff]` one-off colors — add a token to the design system.
- ❌ `ml-` / `mr-` / `pl-` / `pr-` — use logical properties.
- ❌ CSS Modules for new components.
