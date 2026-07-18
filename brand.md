# Brand — SolDrop Tracker

_Status: active_

Dark, vibrant Solana-native look. Deep near-black base lifted by two soft brand
glows (purple top-left, teal top-right) so it reads energetic rather than flat black.

## Palette

| Token           | Value     | Use |
|-----------------|-----------|-----|
| `--background`   | `#08080b` | Page base (with radial glows in `globals.css`) |
| `--foreground`   | `#ededed` | Primary text |
| `--brand-purple` | `#9945ff` | Solana purple — primary accent, gradients, focus rings |
| `--brand-teal`   | `#14f195` | Solana green/teal — success, verified-on-chain, secondary accent |

Surfaces are white at low alpha over the dark base: `bg-white/[0.03]`–`bg-white/[0.05]`,
borders `border-white/10`. The signature move is the **purple→teal gradient**
(`from-brand-purple to-brand-teal`) on the wordmark, primary buttons, and progress bars.

Tailwind v4 exposes these as utilities via `@theme` in `src/app/globals.css`:
`bg-brand-purple`, `text-brand-teal`, `from-brand-purple`, `to-brand-teal`, `ring-brand-purple`.
The `.brand-gradient-text` class clips the gradient to text.

## Typography

- Sans: **Geist** (`--font-geist-sans`) for all UI.
- Mono: **Geist Mono** (`--font-geist-mono`) for addresses, balances, counts.

## Voice

Plain, concrete, quietly confident. "Read-only: no keys, no signing." not marketing fluff.
Numbers and truth over hype — the product under-reports rather than over-claims.
