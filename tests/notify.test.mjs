import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import test from "node:test";
import { isMobile, maskE164, toE164 } from "../src/lib/notify/phone.ts";
import { EVENTS, isStart, isStop, MESSAGES, renderOtpSms, renderSms, renderWhatsApp, smsInfo, SMS_MAX, templateParams } from "../src/lib/notify/messages.ts";

test("phone numbers are normalized to E.164", () => {
  for (const v of ["0612345678", "06 12 34 56 78", "06.12.34.56.78", "+212612345678", "+212 6 12 34 56 78", "00212612345678", "212612345678", "+212 0612345678", "٠٦١٢٣٤٥٦٧٨", "612345678"]) assert.equal(toE164(v), "+212612345678", v);
  assert.equal(toE164("07 00 11 22 33"), "+212700112233");
  assert.equal(toE164("0522 12 34 56"), "+212522123456"); // landline is valid E.164…
  assert.equal(isMobile("+212522123456"), false); // …but can't get SMS/WhatsApp
  assert.equal(toE164("+33 6 12 34 56 78"), "+33612345678");
  assert.equal(toE164("0033612345678"), "+33612345678");
  for (const bad of ["", "abc", "06123", "+212 8 12 34 56 78", "+0123456789", "06-12-34-56-78-99-99", null, 612345678]) assert.equal(toE164(bad), null, String(bad));
  assert.equal(maskE164("+212612345678"), "+212 6•• •• 78");
});

const WORST = { shop: "Épicerie Grande Avenue Hassan II", amount: "12345.50", balance: "99999.99" };

test("every SMS stays within 160 characters, in every language, with worst-case values", () => {
  for (const e of EVENTS) for (const lang of ["ar", "fr", "en"]) {
    const t = renderSms(e, lang, WORST);
    assert.ok([...t].length <= SMS_MAX, `${e}/${lang} is ${[...t].length} chars: ${t}`);
    assert.match(t, /STOP/, `${e}/${lang} must say how to opt out`);
    assert.ok(!/\{\w+\}/.test(t), `${e}/${lang} left a placeholder: ${t}`);
  }
});

test("French and English SMS fit one GSM-7 segment; Arabic is UCS-2", () => {
  const v = { shop: "Hanout Si Ahmed", amount: "86.50", balance: "1240" };
  for (const e of EVENTS) for (const lang of ["fr", "en"]) {
    const i = smsInfo(renderSms(e, lang, v));
    assert.equal(i.encoding, "GSM-7", `${e}/${lang}`);
    assert.equal(i.segments, 1, `${e}/${lang} is ${i.units} units`);
  }
  assert.equal(smsInfo(renderSms("payment_received", "ar", { shop: "حانوت سي أحمد", amount: "86.50", balance: "1240" })).encoding, "UCS-2");
  assert.equal(smsInfo("é à ù").encoding, "GSM-7");
  assert.equal(smsInfo("ç").encoding, "UCS-2"); // lower-case ç is not in the GSM-7 table
  assert.equal(smsInfo("€").units, 2);
});

test("a long shop name is shortened, the opt-out text is kept", () => {
  const t = renderSms("credit_added", "fr", { ...WORST, shop: "x".repeat(120) });
  assert.ok([...t].length <= SMS_MAX);
  assert.match(t, /STOP pour vous désinscrire$/);
  assert.match(t, /…/);
});

test("OTP SMS carries the code", () => {
  for (const lang of ["ar", "fr", "en"]) assert.match(renderOtpSms(lang, "123456"), /123456/);
});

test("WhatsApp templates are UTILITY, parameters follow the declared order", () => {
  for (const e of EVENTS) {
    const c = MESSAGES[e];
    assert.equal(c.whatsapp.category, "UTILITY");
    assert.match(c.whatsapp.template, /^[a-z0-9_]+$/);
    for (const lang of ["ar", "fr", "en"]) {
      const n = [...c.whatsapp.body[lang].matchAll(/\{\{(\d+)\}\}/g)].map((m) => Number(m[1]));
      assert.deepEqual([...new Set(n)].sort(), c.vars.map((_, i) => i + 1), `${e}/${lang}`);
    }
  }
  assert.deepEqual(templateParams("credit_added", { balance: "9", shop: "S", amount: "3" }), ["S", "3", "9"]);
  assert.equal(renderWhatsApp("payment_reminder", "en", { shop: "S", balance: "9" }), "Reminder from S: your tab is at 9 DH. You can pay in Dafter or at the shop.");
});

test("STOP / START replies in English, French and Darija", () => {
  for (const s of ["STOP", "stop", " Stop. ", "ARRET", "arrêt", "وقف", "ستوب", "unsubscribe"]) assert.ok(isStop(s), s);
  for (const s of ["stop it please", "ok", "merci"]) assert.ok(!isStop(s), s);
  for (const s of ["START", "oui", "ابدا"]) assert.ok(isStart(s), s);
});

test("Twilio signature algorithm matches Twilio's documented example", () => {
  // same algorithm as verifyTwilioSignature in src/lib/notify/providers.ts
  const url = "https://mycompany.com/myapp.php?foo=1&bar=2";
  const p = { CallSid: "CA1234567890ABCDE", Caller: "+12349013030", Digits: "1234", From: "+12349013030", To: "+18005551212" };
  const sig = createHmac("sha1", "12345").update(url + Object.keys(p).sort().map((k) => k + p[k]).join("")).digest("base64");
  assert.equal(sig, "0/KCTR6DLpKmkAf8muzZqo1nDgQ=");
});
