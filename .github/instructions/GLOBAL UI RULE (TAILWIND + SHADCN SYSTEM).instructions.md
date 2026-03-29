---
description: Describe when these instructions should be loaded

#Apply to all files in the project, as these are global UI design rules that should be followed across the entire codebase.
applyTo: "**/*"
# 🔒 GLOBAL UI DESIGN SYSTEM (TAILWIND + SHADCN + TURBOREPO)

## 🎯 Core Principle

All UI must be built using:

* TailwindCSS utility classes
* shadcn/ui components as the base layer
* Shared components from `packages/forms` and `packages/ui`

Never build raw HTML components if a shadcn component exists.

---

## 🧱 Component Hierarchy (STRICT)

Always follow this order:

1. Use shadcn component (`@/components/ui/*`)
2. If missing → extend shadcn
3. If reusable → move to `packages/ui`
4. Never duplicate components across apps

---

## 🎨 Design Style Definition

Follow a **clean, soft, minimal eCommerce UI**:

- Light background → `bg-gray-50`
- Cards → `bg-white`
- Borders → `border border-gray-200`
- Shadow → `shadow-sm`
- Radius → `rounded-md` (GLOBAL RULE)

Avoid flashy, colorful, or noisy UI.

---

## 🎨 Tailwind Color System (MANDATORY)

- Primary → `blue-600`
- Primary hover → `blue-700`
- Background → `gray-50`
- Card → `white`
- Border → `gray-200`
- Text primary → `gray-900`
- Text secondary → `gray-500`
- Muted → `gray-400`

### Rules

- Use only ONE primary color (blue)
- Do not introduce random colors
- Use color for actions, not decoration

---

## 🔤 Typography (STRICT SCALE)

- Page Title → `text-2xl font-bold`
- Section Title → `text-lg font-semibold`
- Body → `text-base`
- Secondary → `text-sm text-gray-500`

### Rules

- Maintain clear hierarchy
- Do not mix random font sizes

---

## 📦 Layout & Spacing (CRITICAL)

Use Tailwind spacing scale only:

- Padding → `p-2 p-4 p-6 p-8`
- Gap → `gap-2 gap-4 gap-6`
- Vertical spacing → `space-y-4 space-y-6`

### Rules

- Always prefer more whitespace
- Avoid cramped layouts
- Use containers (`max-w-*`) for readability

---

## 🧱 Cards (PRIMARY UI PATTERN)

All sections must be wrapped in cards:

```tsx
<Card className="rounded-md border border-gray-200 shadow-sm bg-white">
```

### Rules

- Cards define layout structure
- Never remove both border and shadow
- No heavy shadows

---

## 🔘 Buttons (SHADCN ONLY)

Use shadcn Button:

```tsx
<Button variant="default" />
<Button variant="outline" />
<Button variant="secondary" />
```

### Rules

- Primary action → `default`
- Secondary → `outline`
- No custom button styling unless necessary

---

## 🧾 Forms (VERY STRICT)

All forms MUST use:

```
packages/forms
```

### Rules

- Do NOT use raw `<input>` or `<select>`
- Always use shared form components
- Maintain consistent spacing → `space-y-4`

---

## 🌫️ Shadows & Depth

Use ONLY:

- `shadow-sm`
- `shadow-md` (rare)

### Rules

- No heavy shadows
- UI should feel soft and subtle

---

## 🔲 BORDER RADIUS (GLOBAL HARD RULE)

All elements MUST use:

```
rounded-md
```

### Applies to:

- Cards
- Buttons
- Inputs
- Modals
- Dropdowns
- Images

### Forbidden:

- rounded-sm
- rounded-lg
- rounded-xl
- rounded-2xl
- rounded-full (except avatars if necessary)

---

## 🧭 Page Layout Patterns

### Product Page

- Left → Image gallery (Card)
- Right → Product info (Card)
- Bottom → Description (Card)

### Listing Page

- Left → Filters (Card)
- Right → Product grid (Card-based items)

---

## 🧠 AI GENERATION RULE

When generating UI:

- Always use shadcn components
- Always use Tailwind classes
- Always wrap sections in Cards
- Always use `rounded-md`
- Always follow spacing system
- Always reuse `packages/forms`

---

## 🚫 Forbidden Practices

- No inline styles
- No custom CSS unless necessary
- No random colors
- No inconsistent spacing
- No duplicate components

---

## ⚙️ Turborepo Rules

- Shared UI → `packages/ui`
- Forms → `packages/forms`
- No duplication across apps
- Prefer shared abstractions

---

## 💡 Mental Model

Build UI like a **calm, premium admin/eCommerce dashboard**.

NOT a flashy landing page.

Focus on:

- clarity
- consistency
- reusability
- simplicity

---

Provide project context and coding guidelines that AI should follow when generating code, answering questions, or reviewing changes.
