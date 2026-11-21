# WhatsApp and SMS notifications

Deftar sends customers short messages when:

| Event | When | Default |
|---|---|---|
| `credit_added` | the shop adds a line to their karné | on |
| `payment_received` | a payment (cash, card, QR, wallet, instant QR) is recorded | on |
| `payment_reminder` | the shop taps "Send the reminder automatically", or the customer asks for a test | on |

Customers choose WhatsApp and/or SMS under **Messages → Messages from the shop**. The first time they switch a channel on, they confirm their number with a 6-digit code and accept a consent sentence. Each type of message can be switched off separately.

It works out of the box in **DRY_RUN** mode: nothing is sent, the code is shown on screen, and every message is written to the log (Transactions page → "WhatsApp & SMS messages").

## How it works

```
ledger action (addCredit / pay / payCheckout)
  └─ notify(customerId, event, vars, idempotencyKey)       src/lib/notify/service.ts
       ├─ preferred usable channel: WhatsApp, else SMS
       └─ row in `notifications` (status queued)            idem_key UNIQUE → never sent twice
worker (every 2 s, plus a kick on each new message)
  ├─ WhatsApp Cloud API: approved UTILITY template          src/lib/notify/providers.ts
  ├─ SMS: Twilio or Infobip, ≤ 160 characters
  ├─ error that can be retried → retrying, 5 s · 20 s · 80 s · 5 min (5 attempts)
  └─ WhatsApp can't reach the number (131026/131030/131049) → the same event by SMS
webhooks
  ├─ /api/webhooks/whatsapp   delivery status (sent → delivered → read / failed) + STOP replies
  └─ /api/webhooks/sms        Twilio / Infobip delivery reports + STOP replies
```

- Message texts: **one file**, `src/lib/notify/messages.ts` (WhatsApp template bodies as submitted to Meta, SMS texts in Darija, French and English).
- Tables (SQLite, `.data/dafter.sqlite`): `notification_prefs` (channels, types, consent, opt-out), `notification_otps`, `notifications` (one row per message), `notification_status_log` (every status change).
- Phone numbers are stored in E.164 (`+212612345678`). Existing account numbers are normalized when the tables are first opened.
- STOP words: `STOP`, `ARRET`, `UNSUBSCRIBE`, `وقف`, `ستوب`… START words switch it back on. A STOP also cancels messages still waiting in the queue.
- OTP limits: 5 code requests per minute per IP, 30 s between codes and 6 per hour per number, 5 tries per code, codes expire after 5 minutes.

## Setup

1. Copy `.env.example` to `.env.local`.
2. Configure Meta and/or the SMS provider (below).
3. Set `PUBLIC_BASE_URL` to the public https address, and `NOTIFY_DRY_RUN=0`.
4. Restart the app (`npm run build && npm start`).

The webhooks must be reachable over https. For a local test, a tunnel such as `cloudflared tunnel --url http://localhost:3000` works.

### Meta (WhatsApp Cloud API)

1. Go to [developers.facebook.com](https://developers.facebook.com) → **Create app** → type **Business** → add the **WhatsApp** product.
2. **WhatsApp → API Setup**: copy the **Phone number ID** → `WHATSAPP_PHONE_NUMBER_ID`. Meta gives a free test number. With it you can message up to 5 numbers you add under "To" (other numbers get error 131030, and Deftar falls back to SMS).
3. **Permanent token**: Business Settings → **System users** → add one (Admin) → **Assign assets** (the app, plus the WhatsApp account with full control) → **Generate token** with `whatsapp_business_messaging` and `whatsapp_business_management` → `WHATSAPP_TOKEN`. The 24-hour token on the API Setup page works for a quick test.
4. **App settings → Basic → App secret** → `WHATSAPP_APP_SECRET`. Every webhook is checked against it.
5. **WhatsApp → Configuration → Webhook**: callback URL `https://<your-domain>/api/webhooks/whatsapp`, verify token = any random string, also put in `WHATSAPP_VERIFY_TOKEN`. Click **Verify and save**, then subscribe to the **messages** field.
6. **WhatsApp Manager → Message templates**: create these templates and wait for approval (usually minutes). The exact text for each language is in `src/lib/notify/messages.ts`. Body variables `{{1}} {{2}} {{3}}` follow the `vars` order of each event.

| Name | Category | Languages | Variables |
|---|---|---|---|
| `dafter_credit_added` | Utility | ar, fr, en | shop, amount, balance |
| `dafter_payment_received` | Utility | ar, fr, en | shop, amount, balance |
| `dafter_payment_reminder` | Utility | ar, fr, en | shop, balance |
| `dafter_otp` | Authentication (copy-code button) | ar, fr, en | code |

Add the footer "Reply STOP to stop these messages" (the translated footers are in the same file). Meta only accepts verification codes in the **Authentication** category, so `dafter_otp` is the one template that is not Utility. Every notification uses Utility templates only.

7. Optional: under WhatsApp → API Setup, add a real business phone number, verify it, and set a display name.

### SMS with Twilio

1. Create an account at [twilio.com](https://www.twilio.com). The trial gives free credit and can text the numbers you verify.
2. Console → **Account Info**: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`.
3. Sender: buy or use a number (`TWILIO_FROM=+1…`), or create a **Messaging Service** (`TWILIO_MESSAGING_SERVICE_SID`). For Morocco, an alphanumeric sender (`Deftar`) avoids replies, so use a number if you want STOP replies.
4. Messaging → Settings → **Geo permissions**: allow Morocco.
5. On the number (or Messaging Service) → **A message comes in** → Webhook `https://<your-domain>/api/webhooks/sms` (HTTP POST). Delivery reports use the same URL automatically (`StatusCallback`).
6. `SMS_PROVIDER=twilio`. Twilio signs every webhook (`X-Twilio-Signature`), and the URL it signs must equal `PUBLIC_BASE_URL` + `/api/webhooks/sms`.

### SMS with Infobip

1. Create an account at [infobip.com](https://www.infobip.com) (free trial).
2. Homepage → copy your **Base URL** (`xxxxx.api.infobip.com`) → `INFOBIP_BASE_URL=https://xxxxx.api.infobip.com`. Create an **API key** → `INFOBIP_API_KEY`.
3. `SMS_PROVIDER=infobip`, `INFOBIP_FROM=Deftar` (or your registered sender).
4. Pick a random `SMS_WEBHOOK_TOKEN`. Delivery reports are requested automatically at `https://<your-domain>/api/webhooks/sms?token=<SMS_WEBHOOK_TOKEN>`.
5. For STOP replies: Channels and Numbers → your number → **Forward to HTTP** → that same URL with the token.

## Testing

```bash
node --test tests/notify.test.mjs     # E.164, 160-character limit in 3 languages, templates, STOP words, Twilio signature
npm run build && node tests/notify-live.mjs
#   DRY_RUN off, against a fake Meta Graph API + fake Twilio on :4599 (real HTTP, real signed webhooks):
#   OTP opt-in, delivery → read, idempotency, retries with backoff, WhatsApp → SMS fallback,
#   STOP on both channels, per-type switches, rate limits, forged-signature rejection (32 checks)
python -X utf8 tests/notify-ui.py     # the screens in a browser, DRY_RUN (10 checks)
```

With real credentials, switch WhatsApp on in the app with your own number. Then add a line from the shop, and the message arrives on your phone. Every step shows up in the messages log.
