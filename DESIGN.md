# Dafter design system

## App surfaces

The root is an app entry, with separate customer and shop workspaces. Admin tools and
live transactions share one console. Phones use a full-width screen with a floating
tab dock; laptops use a side rail and a scrollable workspace.

## Colour and type

Night navy (#070820), translucent indigo surfaces and bright Majorelle (#7a6aff).
Mint (#5cf0c8) signals payment/success, saffron (#ffb020) credit/attention, and red
(#ff5a4e) risk/errors. Zellige patterns connect the app to Moroccan shop culture.
Geist handles Latin UI, IBM Plex Sans Arabic handles Darija, and Instrument Serif
supplies the wordmark. Dot-matrix numerals carry balances and console metrics;
amounts and card faces always read left to right.

## Interaction

Dafti is the living notebook mascot. A shared event bus links actions to expressions,
speech and particle feedback. Mercury adds a liquid chrome accent, Symbiote supplies
the sign-in background, and the wallet snow globe responds to drag, tap and keyboard.
WebGL effects have CSS fallbacks and pause offscreen. Reduced-motion preferences
reduce animation. Saved cards tilt, flip, stack and animate into the account after
verification; the CVC display remains masked.

Keep financial actions clear, preserve semantic labels/focus, and check all changes
in Arabic RTL and English at phone and desktop widths.
