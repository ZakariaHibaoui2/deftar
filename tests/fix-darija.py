"""One-off Darija review pass over src/lib/i18n/dict-*.ts (Arabic values only).
Global consistency rules + specific rewrites of wrong or Standard-Arabic phrasing. Idempotent."""
import re
from pathlib import Path

D = Path(__file__).resolve().parent.parent / "src" / "lib" / "i18n"

# ---- specific rewrites: English key -> corrected Darija -------------------------------------------
FIX = {
    "Fraud blocked": "احتيال تبلوكا",
    "{v} DH saved": "{v} درهم ما ضاعوش",
    "Open {id}": "حلّ {id}",
    "Created": "تصاوبات",
    "Replay": "عاود شوف",
    "Settle the offline queue now": "دوّز الخلاصات اللي تسجلو بلا ريزو دابا",
    "Auto-approved under 0.35": "مقبول أوتوماتيكيا تحت 0.35",
    "Nothing moved: 0 DH left the wallet": "حتى حاجة ما تحرّكات: 0 درهم خرجو من المحفظة",
    "Simulate fraud attempt": "دير محاولة احتيال تجريبية",
    "Cancel": "لغي",
    "Use another card": "استعمل كارط خرا",
    "Adding it to your wallet…": "كنزيدوها للمحفظة ديالك…",
    "MM/YY": "MM/YY",
    "Ask the customer to scan with their phone camera, check the items and confirm payment.": "قول للزبون يحلّ كاميرا التيليفون ويسكانّي، يراجع السلعة ويأكّد الخلاص.",
    "Confirm payment": "أكّد الخلاص",
    "Transaction database": "سجلّ العمليات",
    "Opening Deftar": "كنحلّو دفتر",
    "Salam! I'm Dafti, your karné. Who are you today?": "السلام! أنا دفتي، الكارني ديالك. شكون معايا اليوم؟",
    "{v0} DH": "{v0} درهم",
    "Tap a customer to see their full tab.": "كليكي على الزبون باش تشوف الكريدي ديالو كامل.",
    "Set a reminder and I will nudge your customers politely.": "دير تذكير وأنا نفكّر الزبناء بالذوق.",
    "Done!": "صافي!",
    "Oops, try again.": "أوبس، عاود جرّب.",
    "Debt cleared. Clean notebook!": "الكريدي تخلّص. الكارني نقي!",
    "Your notebook is backed up. Nothing gets lost.": "الكارني ديالك محفوظ. والو ما كيضيع.",
    "Welcome to Deftar": "مرحبا بيك فدفتر",
    "Record credit, collect, get financing": "قيّد الكريدي، قبض الفلوس واستافد من التمويل",
    "We send a one-time code to confirm it's really you.": "غادي نصيفطو ليك كود باش نتأكدو بلي هادا هو الحساب ديالك.",
    "I already have a PIN": "عندي كود سري من قبل",
    "Create my account": "حلّ الحساب ديالي",
    "{v0} added {v1}. Please confirm.": "{v0} زاد {v1}. عافاك أكّد.",
    "Who are you?": "شكون معانا؟",
    "Pay my tab": "خلّص الكارني",
    "Top up my wallet": "عمّر المحفظة ديالي",
    "By {v0}. You and {v1} now hold the same copy.": "من طرف {v0}. دابا عندك نفس النسخة اللي عند {v1}.",
    "Not mine, refuse this line": "ماشي ديالي، رفض هاد السطر",
    "Your shop tabs, turned into a credit history you own.": "الكارني ديالك كيولّي تاريخ ديال الكريدي باسمك.",
    ". They see your score and totals, never your shopping list.": ". كيشوف غير النقطة والمجاميع، ماشي شنو شريتي.",
    "Owed to you · {v0} neighbours": "الكريدي اللي عند الزبناء · {v0} جيران",
    "Quick actions": "خدمات سريعة",
    "Needs attention": "خاص تردّ البال",
    "Remind": "فكّرو",
    "Credit given": "الكريدي اللي تعطى",
    "Accept tap": "قبض الفلوس",
    "Your karné, read as a credit history.": "الكارني ديالك كيولّي تاريخ ديال الكريدي.",
    "Card added and verified by your bank": "تزادت البطاقة والبنك أكّدها",
    "You're using a demo account. Sign in with your phone or email to add cards, get receipts and protect the account.": "راك فحساب التجربة. دخل بالتيليفون ولا الإيميل باش تزيد البطاقات وتوصلك الوصولات وتحمي الحساب.",
    "Account protected by PIN": "الحساب محمي بالكود السري",
    "Your bank wants to confirm it's you.": "البنك باغي يتأكد بلي الحساب ديالك.",
    "Verify with my bank": "تأكّد مع البنك",
    "False alarm, unlock": "إنذار غالط، حلّ الحساب",
    "False alarm · approve": "إنذار غالط · قبول",
    "One karné, three apps,": "كارني واحد، تلاتة د التطبيقات،",
    "Eggs ×6": "بيض ×6",
    "pin": "الكود السري",
    "First-ever credit files": "أول ملفات ديال الكريدي",
    "Nothing to pay: the tab is settled": "ما بقا والو للخلاص: الكارني خالص",
    "{n} months": "{n} شهر",
    "Record fingerprint (SHA-256)": "التوقيع الرقمي ديال السطر (SHA-256)",
    "Tomato paste": "تومات ديال الحكّة",
    "Detergent 1kg": "صابون الصبين 1 كيلو",
    "Wrong PIN": "الكود السري غالط",
    "PIN must be 4 digits": "خاص الكود السري يكون فيه 4 أرقام",
    "Choose a 4-digit PIN": "ختار كود سري فيه 4 أرقام",
}

# English keys whose v3 copy duplicated (and overrode) an existing, better entry
DROP_FROM_V3 = {"Transaction database", "Reference", "Clear", "New", "Live", "Customer", "Type", "Method", "Time", "Status",
                "Amount", "DH", "Dafti", "Dafti · your notebook", "Flous · your wallet", "Aman · your guardian",
                "I help you keep every receipt clear and signed.", "I watch your wallet. Generate a QR to get paid instantly.",
                "Never share your PIN or bank code. I keep an eye on suspicious activity.", "Your QR is ready", "{n} months"}

# ---- global consistency rules on every Arabic value --------------------------------------------------
RULES = [
    (r"تليفون", "تيليفون"),
    (r"(?<![\w])اختار", "ختار"), (r"واختار", "وختار"),
    (r"صايب", "صاوب"), (r"يصايب", "يصاوب"), (r"نصايبو", "نصاوبو"), (r"تصايب", "تصاوب"),
    (r"فالإنتظار", "فالانتظار"),
    (r"الكليان", "الزبناء"),
    (r"كرة الكارني", "كورة الكارني"), (r"فالكرة", "فالكورة"),
    (r"PIN التجربة", "الكود السري ديال التجربة"), (r"PIN الحانوت", "الكود السري ديال الحانوت"),
    (r"PIN ديال", "الكود السري ديال"), (r"PIN ديالك", "الكود السري ديالك"), (r"PIN ديالو", "الكود السري ديالو"),
    (r"PIN ماشي صحيح", "الكود السري غالط"), (r"ولا PIN غالط", "ولا الكود السري غالط"), (r"^PIN غالط", "الكود السري غالط"),
    (r"ديال PIN غالط", "ديال الأكواد السرية الغالطة"), (r"استعمل PIN", "استعمل الكود السري"), (r"دخل PIN", "دخل الكود السري"),
    (r"واختار PIN", "وختار كود سري"), (r"وختار PIN", "وختار كود سري"), (r"بـ PIN", "بالكود السري"), (r"بـ الكود السري", "بالكود السري"),
    (r"\(DH\)", "(بالدرهم)"), (r"(\S) DH(?![A-Za-z])", r"\1 درهم"), (r"\bDH ", "درهم "),
    (r"⁦\{v0\} درهم⁩", "{v0} درهم"),
    (r"(\d)kg", r"\1 كيلو"), (r"(\d)كيلو", r"\1 كيلو"), (r"(\d)g\b", r"\1 غرام"), (r"(\d)غ\b", r"\1 غرام"), (r"(\d)غ$", r"\1 غرام"),
    (r"فـ Deftar", "فدفتر"), (r"لـ Deftar", "لدفتر"), (r"Deftar", "دفتر"),
]
KEEP_LATIN_DAFTER = {"Deftar Switch · operations console", "Deftar Pass", "SMS · DAFTER"}

def fix_value(key: str, ar: str) -> str:
    if key in FIX:
        return FIX[key]
    for a, b in RULES:
        if "Deftar" in a and key in KEEP_LATIN_DAFTER:
            continue
        ar = re.sub(a, b, ar)
    return ar

def unesc(s): return s.encode("utf-8").decode("unicode_escape").encode("latin-1").decode("utf-8") if "\\u" in s else s.replace('\\"', '"')
def esc(s): return s.replace("\\", "\\\\").replace('"', '\\"')

changed = 0
for f in sorted(D.glob("dict-*.ts")):
    src = f.read_text(encoding="utf-8")
    lines = src.split("\n")
    out, key = [], None
    skip_block = False
    for line in lines:
        m = re.match(r'^\s*("(?:[^"\\]|\\.)*")\s*:\s*\{', line)
        if m:
            key = unesc(m.group(1)[1:-1])
            if f.name == "dict-v3.ts" and key in DROP_FROM_V3:
                changed += 1
                continue  # one-line entries only in v3
        def sub(mm):
            global changed
            new = esc(fix_value(key or "", unesc(mm.group(2))))
            if new != mm.group(2):
                changed += 1
            return mm.group(1) + new + mm.group(3)
        line = re.sub(r'((?:"ar"|\bar)\s*:\s*")((?:[^"\\]|\\.)*)(")', sub, line)
        out.append(line)
    f.write_text("\n".join(out), encoding="utf-8")
print("changed", changed)
