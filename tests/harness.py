"""Isolated test server: `next start` on its own port with a throwaway data folder, so tests never touch .data.
Accounts are created through the real sign-in flow (phone code shown on screen while SMS is in DRY_RUN)."""
import os, re, shutil, socket, subprocess, sys, tempfile, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ADMIN_CODE = "test-ops-code"


class Server:
    def __init__(self, port=3212, env=None):
        self.port = port
        self.base = f"http://localhost:{port}"
        self.data = tempfile.mkdtemp(prefix="dafter-test-")
        e = {**os.environ, "DAFTER_DATA_DIR": self.data, "DAFTER_ADMIN_CODE": ADMIN_CODE, "NOTIFY_DRY_RUN": "1", "EMAIL_DRY_RUN": "1", "DAFTER_ALLOW_SCREEN_CODES": "1", "PORT": str(port), **(env or {})}
        e.pop("RESEND_API_KEY", None)
        self.log_path = os.path.join(tempfile.gettempdir(), f"dafter-test-{port}.log")
        self._log = open(self.log_path, "w")
        self.proc = subprocess.Popen([shutil.which("node") or "node", "node_modules/next/dist/bin/next", "start", "-p", str(port)], cwd=ROOT, env=e, stdout=self._log, stderr=subprocess.STDOUT)
        for _ in range(80):
            try:
                urllib.request.urlopen(self.base + "/api/live/state", timeout=2); break
            except Exception:
                time.sleep(0.5)
        else:
            raise RuntimeError("test server did not start")

    def stop(self):
        self.proc.terminate()
        try: self.proc.wait(10)
        except Exception: self.proc.kill()
        self._log.close()
        shutil.rmtree(self.data, ignore_errors=True)

    def __enter__(self): return self
    def __exit__(self, *a): self.stop()


def sign_up(page, base, role, phone, name, pin="2580", lang="en", email=None, fingerprint_offer=False, docs=None):
    """role: 'customer' | 'shop'. Goes through phone → 6-digit code → name + PIN, exactly like a person.
    The fingerprint offer (shown when the machine has a sensor, e.g. Windows Hello) is skipped unless asked for.
    Shop owners first see the optional legal-documents step: skipped, unless docs={'cin'|'rc'|'tp': file path}."""
    if not fingerprint_offer:
        page.context.add_init_script("try { localStorage.setItem('dafter-fp-declined', '*') } catch (e) {}")
    # the opening animation is covered by tests/splash-launch.py; other tests skip it
    page.context.add_init_script("try { sessionStorage.setItem('dafter-launched', '1') } catch (e) {}")
    page.goto(f"{base}/login?lang={lang}"); page.wait_for_timeout(2200)
    page.get_by_role("button", name=re.compile("I'm a customer" if role == "customer" else "I run a shop")).click(); page.wait_for_timeout(500)
    if role == "customer":  # then the account type: a personal karné (Close Elder accounts: tests/elder-account.py)
        page.get_by_role("button", name=re.compile("Personal Account")).click(); page.wait_for_timeout(400)
    if role == "shop":
        skip = page.get_by_role("button", name=re.compile("Skip for now"))
        if skip.count():
            if docs:
                for kind, path in docs.items():
                    page.locator(f"[data-doc='{kind}'] input[type=file]").set_input_files(path)
                page.get_by_role("button", name=re.compile("^Continue")).click()
            else:
                skip.click()
            page.wait_for_timeout(500)
    if email:
        page.get_by_role("button", name=re.compile("^Email")).click(); page.wait_for_timeout(300)
        page.locator("input[inputmode=email]").fill(email)
    else:
        page.get_by_role("button", name=re.compile("^Phone")).click(); page.wait_for_timeout(300)  # email is the default tab
        page.locator("input[inputmode=tel]").fill(phone)
    page.get_by_role("button", name=re.compile("Send me a code")).click(); page.wait_for_timeout(1500)
    try:
        msg = page.get_by_text(re.compile(r"(your code is|Deftar code is) \d{6}|\d{6} is your sign-in")).first.inner_text(timeout=8000)
    except Exception:
        page.screenshot(path=os.path.join(ROOT, "tests", "shots", "real", "signup-failed.png")); raise
    code = re.search(r"\d{6}", msg).group(0)
    page.locator("[aria-label='Verification code'] input").first.click()
    page.keyboard.type(code); page.wait_for_timeout(1800)
    page.get_by_placeholder("Your full name").fill(name)
    for d in pin: page.get_by_role("button", name=d, exact=True).first.click()
    page.get_by_role("button", name=re.compile("Create my account")).click(); page.wait_for_timeout(2500)
    return code


def add_customer(owner_page, base, contact, limit=500):
    """The shop owner adds a registered Deftar customer by the phone or email of their account (how customers reach a shop)."""
    r = owner_page.request.post(f"{base}/api/stores/customers", data={"contact": contact, "limit": limit}, headers={"Origin": base})
    assert r.ok, r.text()
    return r.json()["customerId"]


# items the tests charge: a shop can only charge what it published in "My items"
STANDARD_ITEMS = [("Bread", 1.5), ("Milk 1L", 7), ("Olive oil 1L", 72.5), ("Tea 200g", 15)]

def publish(owner_page, base, items=STANDARD_ITEMS):
    """Publishes items in the owner's shop (like 'My items' does), so they can be charged."""
    for name, price in items:
        slug = "".join(ch if ch.isalnum() else "-" for ch in name.lower())
        r = owner_page.request.post(f"{base}/api/live/action", data={"action": {"type": "saveItem", "id": f"it-{slug}", "name": name, "price": price, "description": "", "stock": None, "status": "published"}}, headers={"Origin": base})
        assert r.json().get("ok"), r.text()

def first_credit(owner_page, customer_page, base, pin="2580", amount=7):
    """A first small credit line, signed by the customer: after it, the shop appears in the customer's app."""
    import json as _json
    cid = _json.loads(customer_page.request.get(f"{base}/api/auth/me").text())["customerId"]
    eid = f"e-first-{cid[-6:]}"
    publish(owner_page, base, [("Groceries", amount)])
    r = owner_page.request.post(f"{base}/api/live/action", data={"action": {"type": "addCredit", "id": eid, "customerId": cid, "amount": 0, "source": "manual", "lines": [{"name": "Groceries", "qty": 1, "price": amount}]}}, headers={"Origin": base})
    assert r.json().get("ok"), r.text()
    r = customer_page.request.post(f"{base}/api/live/action", data={"action": {"type": "sign", "entryId": eid, "method": "pin", "pin": pin}}, headers={"Origin": base})
    assert r.json().get("ok"), r.text()
    return cid
