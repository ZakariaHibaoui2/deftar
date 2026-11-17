"use client";
import { useState } from "react";
import { BankCard, CardStack } from "@/components/live/cards";
import type { Card, Me } from "@/components/live/auth-client";
import { ProfileSheet } from "@/components/live/profile";
import { ToastProvider } from "@/components/live/kit";

const CARDS: Card[] = [
  { id: "c1", brand: "cmi", last4: "8841", exp: "09/28", holder: "Fatima Zahra Idrissi" },
  { id: "c2", brand: "mastercard", last4: "5100", exp: "03/27", holder: "Youssef Benali" },
  { id: "c3", brand: "other", last4: "0042", exp: "11/29", holder: "Hassan El Amrani" },
  { id: "c4", brand: "visa", last4: "4242", exp: "12/27", holder: "Zakaria Hibaoui" },
];

export default function CardsLab() {
  const [n, setN] = useState("4242 4242 42");
  const [cvc, setCvc] = useState(false);
  const [stack, setStack] = useState(CARDS.slice(0, 3));
  const [hl, setHl] = useState<string | undefined>();
  const [sheet, setSheet] = useState(false);
  const me: Me = { user: { id: "u1", name: "Zakaria Hibaoui", phone: "+212612345678", phoneVerified: true, emailVerified: false, customerId: "c1", cards: stack, hasPin: true }, customerId: "c1", shop: false, admin: false };
  return (
    <ToastProvider><main className="app-modern min-h-dvh bg-paper px-4 py-8 text-ink">
      <div className="mx-auto grid max-w-5xl gap-10 md:grid-cols-2">
        <section className="space-y-5">
          <h2 className="text-lg font-semibold">Brands</h2>
          {CARDS.map((c, i) => <BankCard key={c.id} card={c} flippable selected={i === 3} />)}
          <h2 className="text-lg font-semibold">Back (flipped)</h2>
          <BankCard card={CARDS[3]} flipped />
          <div className="grid grid-cols-3 gap-3">{CARDS.slice(0, 3).map((c) => <BankCard key={c.id} card={c} compact />)}</div>
        </section>
        <section className="space-y-5">
          <h2 className="text-lg font-semibold">Draft</h2>
          <input className="w-full rounded-xl border border-rule bg-paper-2 p-3" value={n} onChange={(e) => setN(e.target.value)} />
          <button className="rounded-full bg-paper-3 px-3 py-1.5" onClick={() => setCvc((v) => !v)}>cvc focus: {String(cvc)}</button>
          <BankCard draft={{ number: n, holder: "Amina Tazi", exp: "08/29", cvcFocus: cvc, cvcLength: 2 }} />
          <h2 className="text-lg font-semibold">Stack</h2>
          <button id="add-new" className="rounded-full bg-majorelle px-3 py-1.5 text-white" onClick={() => { const c = { ...CARDS[3], id: "new" + Date.now() }; setStack((s) => [...s, c]); setHl(c.id); }}>Fly in new card</button>
          <CardStack cards={stack} highlightId={hl} onAdd={() => {}} onRemove={(c) => setStack((s) => s.filter((x) => x.id !== c.id))} />
          <h2 className="text-lg font-semibold">Empty</h2>
          <CardStack cards={[]} onAdd={() => {}} />
        </section>
      </div>
      <button id="open-sheet" className="fixed bottom-4 end-4 rounded-full bg-mint px-4 py-2 text-black" onClick={() => setSheet(true)}>Profile</button>
      <ProfileSheet open={sheet} onClose={() => setSheet(false)} me={me} refresh={async () => me} />
    </main></ToastProvider>
  );
}
