# Dafter — design system

## World
Ink and paper. The product replaces a notebook, so the apps are paper (warm ivory, ink type, ruled hairlines) and the stage around them is night ink so phones glow on a projector. One accent: Majorelle blue. Saffron = credit owed, mint = paid/settled, stamp red = risk.

## Tokens
- ink-950 `oklch(0.16 0.025 270)` stage background
- ink-900 `oklch(0.2 0.028 270)` console surfaces
- paper `oklch(0.965 0.012 85)` app background, paper-2 `oklch(0.99 0.006 85)` raised
- ink text `oklch(0.22 0.03 270)`, muted `oklch(0.5 0.02 270)`
- majorelle `oklch(0.52 0.21 274)`
- saffron `oklch(0.8 0.14 75)`, mint `oklch(0.72 0.13 165)`, stamp `oklch(0.6 0.2 27)`

## Type
- Instrument Serif: display, amounts in hero positions, the wordmark.
- Geist: UI. Geist Mono tabular for ledger figures and console data only.
- Caveat: the handwritten paper karné (intro only).
- Noto Kufi Arabic: Darija/Arabic labels.

## Motion
One authored moment: the paper karné becoming Dafter. Everything else is state feedback: ease-out-expo 220–420ms, springs for sheets, number rolls for balances. Reduced motion respected.
