# Dafter · prototype (HPS ImpactPay Africa 2026)

Dafter turns the paper credit notebook (karné) every Moroccan hanout keeps into a co-signed digital ledger:
voice entry in Darija, customer co-signature, QR and tap-on-phone repayment through the HPS switch,
offline acceptance, AI fraud defence, and a credit score that unlocks stock financing.

## Run
    npm install
    npm run dev        # http://localhost:3000
    npm run build && npm start   # production

Best on a 1920×1080 projector in a full-screen browser (F11).

## Presenter controls
→ / Space / Page Down (clicker) next · ← / Page Up back · P autoplay · R restart · click any step in the bottom bar to jump.
Buttons inside the phones with a pulsing ring trigger the same next step.

## Demo script (≈ 3 min)
0. The paper karné: the problem (unsigned, lost, invisible to banks).
1. Record credit by voice: Ahmed speaks Darija, the entry goes to Fatima.
2. Fatima co-signs: fingerprint, or PIN (no sensor), or SMS reply (basic phone). Switch tabs to show all three.
3. Settle by QR: bank card → HPS switch → instant settlement.
4. Offline in the medina: tap-on-phone with an offline token, then sync.
5. SIM-swap attack: scored 0.94, auto-blocked, explainable reasons.
6. Credit unlocked: score 584 → 712, 15,000 DH stock financing. Click "Accept and pay supplier".
7. Impact & unit economics: KPIs, SDGs, +136 DH contribution per hanout per month.

## Code map
- src/lib/dafter/store.tsx: scenario engine and shared state (tests: node --test tests/)
- src/components/dafter/: merchant-app, customer-app, console, stage, ui, qr
