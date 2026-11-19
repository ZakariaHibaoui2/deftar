"""Several shops, one customer: each shop owner runs their own shop; a customer joins several shops and sees
their exact balance in each. API-level, against an isolated server (disposable data, screen codes allowed)."""
import json, os, sys, urllib.request, urllib.error
sys.path.insert(0, os.path.dirname(__file__))
from harness import Server

passed = failed = 0
def check(name, cond, extra=""):
    global passed, failed
    if cond: passed += 1; print("PASS", name)
    else: failed += 1; print("FAIL", name, extra)

class Client:
    def __init__(self, base): self.base = base; self.cookie = ""
    def call(self, method, path, body=None):
        req = urllib.request.Request(self.base + path, json.dumps(body).encode() if body is not None else None, {"Content-Type": "application/json", "Origin": self.base, **({"Cookie": self.cookie} if self.cookie else {})}, method=method)
        try: r = urllib.request.urlopen(req, timeout=30); st = r.status
        except urllib.error.HTTPError as e: r = e; st = e.code
        for c in r.headers.get_all("Set-Cookie") or []:
            kv = c.split(";")[0]; k = kv.split("=")[0]
            self.cookie = "; ".join([x for x in self.cookie.split("; ") if x and not x.startswith(k + "=")] + [kv])
        raw = r.read() or b"{}"
        try: out = json.loads(raw)
        except ValueError: out = {"ok": False}
        out["_status"] = st; return out
    def post(self, p, b=None): return self.call("POST", p, b or {})
    def get(self, p): return self.call("GET", p)
    def act(self, a, store=None): return self.post("/api/live/action" + (f"?store={store}" if store else ""), {"action": a})

def signup(base, phone, name, pin, role):
    c = Client(base)
    s = c.post("/api/auth/start", {"channel": "phone", "target": phone})
    v = c.post("/api/auth/verify", {"channel": "phone", "target": phone, "code": s["preview"]["code"]})
    r = c.post("/api/auth/signup", {"signupToken": v["signupToken"], "name": name, "pin": pin, "role": role, "lang": "en"})
    assert r.get("ok"), r
    return c

with Server(port=3222) as srv:
    B = srv.base
    a = signup(B, "0661000101", "Owner A", "1111", "shop")
    r = a.act({"type": "openShop", "name": "Hanout A", "city": "Fes", "owner": "Owner A", "ownerUid": ""})
    check("shop A opens", r.get("ok") and r.get("storeId"), r)
    storeA = r.get("storeId")

    cust = signup(B, "0661000102", "Salma Customer", "2468", "customer")
    me = cust.get("/api/auth/me")
    cid = me["customerId"]
    check("a new customer starts with no shop", me.get("stores") == [], me.get("stores"))
    r = a.post("/api/stores/customers", {"contact": "0699999999", "limit": 500})
    check("a shop can't add someone who isn't on Deftar", r["_status"] == 404, r)
    r = a.post("/api/stores/customers", {"contact": "0661000102", "limit": 800})
    check("shop A adds the registered customer by phone", r.get("ok") and r.get("customerId") == cid, r)
    st0 = cust.get("/api/auth/me").get("stores")
    check("once the shop adds them, it's in the customer's list as a new shop (0 DH)", len(st0) == 1 and st0[0]["fresh"] and st0[0]["balance"] == 0, st0)

    b = signup(B, "0661000103", "Owner B", "3333", "shop")
    r = b.act({"type": "openShop", "name": "Hanout B", "city": "Rabat", "owner": "Owner B", "ownerUid": ""})
    storeB = r.get("storeId")
    check("shop B opens its own shop (no 'already has an owner')", r.get("ok") and storeB and storeB != storeA, r)
    r = b.act({"type": "openShop", "name": "Again", "city": "X", "owner": "Owner B", "ownerUid": ""})
    check("one shop per owner", not r.get("ok"), r)
    check("shop A still belongs to owner A", a.get("/api/live/state")["state"]["merchant"]["name"] == "Hanout A")
    check("shop B's own screen shows shop B", b.get("/api/live/state")["state"]["merchant"]["name"] == "Hanout B")

    r = cust.post("/api/stores/join", {"storeId": storeB, "pin": "2468"})
    check("a customer can't add a shop to their list themselves", not r.get("ok"), r)
    r = b.post("/api/stores/customers", {"contact": "0661000102"})
    check("shop B adds the same customer", r.get("ok") and r.get("customerId") == cid, r)

    # each owner lends on credit in their own shop, charging items they published
    a.act({"type": "saveItem", "id": "it-milk", "name": "Milk", "price": 25, "description": "", "stock": None, "status": "published"})
    b.act({"type": "saveItem", "id": "it-oil", "name": "Oil", "price": 120, "description": "", "stock": None, "status": "published"})
    r1 = a.act({"type": "addCredit", "id": "e-a1", "customerId": cid, "amount": 50, "source": "manual", "lines": [{"name": "Milk", "qty": 2, "price": 25}]})
    r2 = b.act({"type": "addCredit", "id": "e-b1", "customerId": cid, "amount": 120, "source": "manual", "lines": [{"name": "Oil", "qty": 1, "price": 120}]})
    check("both shops add a credit line", r1.get("ok") and r2.get("ok"), (r1, r2))
    check("after the first credit, both shops are in the customer's list", {s["id"] for s in cust.get("/api/stores")["mine"]} == {storeA, storeB})
    check("shop A's limit for this customer is the one it set", {s["id"]: s for s in cust.get("/api/stores")["mine"]}[storeA]["limit"] == 800)
    # owner B can't write into shop A by asking for it
    r = b.act({"type": "addCredit", "id": "e-b-sneak", "customerId": cid, "amount": 999, "source": "manual", "lines": [{"name": "X", "qty": 1, "price": 999}]}, store=storeA)
    sneak_in_a = any(e["id"] == "e-b-sneak" for e in a.get("/api/live/state")["state"]["entries"])
    check("an owner's actions always land in their own shop", not sneak_in_a)

    s1 = cust.act({"type": "sign", "entryId": "e-a1", "method": "pin", "pin": "2468"}, store=storeA)
    s2 = cust.act({"type": "sign", "entryId": "e-b1", "method": "pin", "pin": "2468"}, store=storeB)
    check("the customer's one PIN signs in both shops", s1.get("ok") and s2.get("ok"), (s1, s2))
    bad = cust.act({"type": "sign", "entryId": "e-b-sneak", "method": "pin", "pin": "1234"}, store=storeB)
    check("a wrong PIN is refused", not bad.get("ok"), bad)

    mine = {s["id"]: s for s in cust.get("/api/stores")["mine"]}
    check("balance in shop A is exact", mine[storeA]["balance"] == 50, mine)
    check("balance in shop B is exact", mine[storeB]["balance"] == 120 + 999 * 0 or mine[storeB]["balance"] == 120, mine)

    p = cust.act({"type": "pay", "id": "p-b1", "customerId": cid, "amount": 20, "method": "qr"}, store=storeB)
    mine = {s["id"]: s for s in cust.get("/api/stores")["mine"]}
    check("paying shop B lowers only shop B", p.get("ok") and mine[storeB]["balance"] == 100 and mine[storeA]["balance"] == 50, (p, mine))

    st = cust.get(f"/api/live/state?store={storeB}")
    check("customer's view of shop B is shop B", st["state"]["merchant"]["name"] == "Hanout B" and st["storeId"] == storeB)

    # a shop whose owner account is gone doesn't count
    fresh = signup(B, "0661000104", "New Person", "5555", "customer")
    check("a customer can't open a shop", not fresh.act({"type": "openShop", "name": "Mine", "city": "X", "owner": "x", "ownerUid": ""}).get("ok"))
    tx = b.get("/api/transactions")
    check("shop B's transaction list only has shop B's lines", tx.get("ok") and {t["id"] for t in tx["transactions"]} >= {"e-b1"} and "e-a1" not in {t["id"] for t in tx["transactions"]}, [t["id"] for t in tx.get("transactions", [])])

print(f"{passed} passed, {failed} failed"); sys.exit(1 if failed else 0)
