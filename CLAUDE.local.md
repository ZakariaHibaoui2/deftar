# Dafter: image generation with Freefield (local, free)

Read @AGENTS.md, @PRODUCT.md and @DESIGN.md first. When the user asks for an image, illustration,
product photo, hero, background or any visual for Dafter, generate it with the **freefield** skill
(local ComfyUI on this PC, Z-Image Turbo). Never use a paid API for this.

## What Dafter is (use this to write prompts)

Dafter digitises the paper credit notebook (karné / دفتر) every Moroccan hanout (corner shop) keeps:
a co-signed digital ledger, QR / tap-on-phone repayment, offline mode, AI fraud defence, and a credit
score that unlocks stock financing. HPS ImpactPay Africa Hackathon 2026, Al Akhawayn University.
People: Ahmed Berrada, 54, runs "Hanout Si Ahmed" in Fès; Fatima Zahra, 31, his customer.
Tone: warm, local, trustworthy, precise. Darija touches, never folklore or cliché.

## Visual style to put in every prompt

- Real Moroccan neighbourhood hanout (Fès medina or a modern city street), authentic, lived-in, not touristy.
- Palette that matches the app: night navy (#070820) shadows, Majorelle blue-violet (#7a6aff) accents,
  mint (#5cf0c8) highlights for payment/success, warm saffron (#ffb020) light. Zellige tile details.
- Photographic: "cinematic photo, 35mm, shallow depth of field, soft warm practical light, high detail".
- No text, logos, brand names or readable writing in the image (the models garble letters); add text in code.
- No real people's likeness; generic people only. Respectful, modern, dignified portrayal.

Style suffix to append:
`, authentic Moroccan neighbourhood hanout, warm saffron light with deep navy shadows and Majorelle blue accents, zellige details, cinematic photo, 35mm, shallow depth of field, high detail, no text, no logos`

## Ready prompts

| Use | Size | Prompt (then add the style suffix) |
|---|---|---|
| Hero (night) | 1536x1024 | A small hanout at night in the Fès medina, shelves of tea, sugar, oil and bread lit warmly, an open paper credit notebook on the wooden counter next to a smartphone |
| Hero (day) | 1536x1024 | Interior of a tidy Moroccan corner shop in the morning, a shopkeeper in his fifties smiling behind the counter, sacks of flour and crates of tomatoes |
| The problem | 1280x1024 | Close-up of a worn handwritten paper notebook with crossed-out sums on a shop counter, a pencil, coins and a receipt, moody light |
| The solution | 1280x1024 | A woman in her thirties paying at a hanout counter by scanning a QR code with her phone, the shopkeeper nodding, friendly moment |
| Security | 1024x1024 | Abstract glowing fingerprint and shield made of light over a smartphone on a dark navy background, Majorelle and mint glow |
| Credit score / financing | 1536x1024 | A shopkeeper receiving a delivery of new stock boxes at his hanout, proud and hopeful, early morning street |
| Product tile | 768x768 | Single grocery item (e.g. a bottle of olive oil) centred on a clean pastel background, studio product photo |
| Background texture | 1536x1024 | Seamless Moroccan zellige tile pattern in navy, Majorelle blue and mint, soft depth, subtle |

## Where to save

- App images: `public/img/` as `.webp` (existing files: `hero-hanout.webp`, `p-*.webp` products,
  `counter-notebook.webp`). Generated sets can go in `public/img/ff/`.
- Freefield writes PNG. Convert to WebP before using it in the app:
  `python -c "from PIL import Image; Image.open(r'IN.png').save(r'OUT.webp', quality=85)"`
- Do not overwrite an existing image unless the user says so; show the new file path and ask.
