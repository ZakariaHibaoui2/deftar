/**
 * Deftar fraud model: gradient-boosted decision stumps (depth-1 trees, logistic loss), trained in-process on
 * synthetic Moroccan wallet transfers. Each stump splits ONE feature, so a prediction decomposes exactly into
 * per-feature contributions (log-odds): that is the explanation shown to analysts. No external service, no cost.
 * Training is deterministic (seeded) and lazy: the first scoring call trains once (~100 ms), then it is cached.
 */

export type FraudFeatures = {
  simSwapHours: number;    // hours since the SIM was re-issued (999 = never)
  newDevice: number;       // 1 = device never seen / no biometric binding
  distanceKm: number;      // jump from the customer's usual location
  amountRatio: number;     // amount ÷ customer's median ticket
  beneficiaryDays: number; // age of the receiving wallet, days
  nightHour: number;       // 1 = between 00:00 and 05:00
};
const KEYS = ["simSwapHours", "newDevice", "distanceKm", "amountRatio", "beneficiaryDays", "nightHour"] as const;
type Key = (typeof KEYS)[number];
export const FEATURE_LABEL: Record<Key, string> = {
  simSwapHours: "SIM re-issued recently",
  newDevice: "New device, no biometric binding",
  distanceKm: "Impossible travel",
  amountRatio: "Unusual amount",
  beneficiaryDays: "Brand-new beneficiary wallet",
  nightHour: "Night-time transfer",
};

type Stump = { f: Key; t: number; left: number; right: number };
export type FraudModel = { base: number; stumps: Stump[]; auc: number; trees: number; trainedOn: number };

/* ---------- synthetic data (mulberry32 PRNG, fixed seed) ---------- */
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function synth(n: number, seed: number) {
  const r = rng(seed);
  const X: FraudFeatures[] = [], y: number[] = [];
  for (let i = 0; i < n; i++) {
    const fraud = r() < 0.12;
    // signals overlap on purpose: real fraud does not tick every box, and honest customers sometimes look odd
    const x: FraudFeatures = fraud
      ? { simSwapHours: r() < 0.55 ? r() * 36 : 999, newDevice: r() < 0.6 ? 1 : 0, distanceKm: r() < 0.45 ? 120 + r() * 500 : r() * 40, amountRatio: r() < 0.6 ? 2.5 + r() * 14 : 0.5 + r() * 2.5, beneficiaryDays: r() < 0.5 ? r() * 7 : 20 + r() * 400, nightHour: r() < 0.35 ? 1 : 0 }
      : { simSwapHours: r() < 0.06 ? r() * 72 : 999, newDevice: r() < 0.15 ? 1 : 0, distanceKm: r() < 0.1 ? 100 + r() * 350 : r() * 20, amountRatio: r() < 0.15 ? 2 + r() * 6 : 0.2 + r() * 2, beneficiaryDays: r() < 0.12 ? r() * 10 : 20 + r() * 900, nightHour: r() < 0.1 ? 1 : 0 };
    const label = r() < 0.02 ? !fraud : fraud; // 2% mislabelled, like real chargeback data
    X.push(x); y.push(label ? 1 : 0);
    continue;
    X.push(x); y.push(fraud ? 1 : 0);
  }
  return { X, y };
}

/* ---------- gradient boosting with stumps ---------- */
const sigmoid = (z: number) => 1 / (1 + Math.exp(-z));
function train(X: FraudFeatures[], y: number[], rounds = 60, lr = 0.3): Omit<FraudModel, "auc" | "trainedOn"> {
  const p0 = y.reduce((a, b) => a + b, 0) / y.length;
  const base = Math.log(p0 / (1 - p0));
  const F = new Array(X.length).fill(base);
  const stumps: Stump[] = [];
  // candidate thresholds: quantiles of each feature
  const cuts: Record<Key, number[]> = {} as Record<Key, number[]>;
  for (const k of KEYS) { const v = X.map((x) => x[k]).sort((a, b) => a - b); cuts[k] = [...new Set([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9].map((q) => v[Math.floor(q * (v.length - 1))]))]; }
  for (let m = 0; m < rounds; m++) {
    const g = X.map((_, i) => y[i] - sigmoid(F[i]));          // negative gradient
    const h = X.map((_, i) => { const p = sigmoid(F[i]); return Math.max(p * (1 - p), 1e-6); });
    let best: Stump & { gain: number } = { f: "amountRatio", t: 0, left: 0, right: 0, gain: -Infinity };
    for (const k of KEYS) for (const t of cuts[k]) {
      let gl = 0, hl = 0, gr = 0, hr = 0;
      for (let i = 0; i < X.length; i++) { if (X[i][k] <= t) { gl += g[i]; hl += h[i]; } else { gr += g[i]; hr += h[i]; } }
      const gain = (gl * gl) / (hl + 1) + (gr * gr) / (hr + 1);
      if (gain > best.gain) best = { f: k, t, left: gl / (hl + 1), right: gr / (hr + 1), gain };
    }
    const s: Stump = { f: best.f, t: best.t, left: best.left * lr, right: best.right * lr };
    stumps.push(s);
    for (let i = 0; i < X.length; i++) F[i] += X[i][s.f] <= s.t ? s.left : s.right;
  }
  return { base, stumps, trees: rounds };
}

function auc(scores: number[], y: number[]) {
  const idx = scores.map((s, i) => [s, y[i]] as const).sort((a, b) => a[0] - b[0]);
  let rank = 0, pos = 0, sumRanks = 0;
  for (const [, label] of idx) { rank++; if (label) { pos++; sumRanks += rank; } }
  const neg = y.length - pos;
  return (sumRanks - (pos * (pos + 1)) / 2) / (pos * neg);
}

let cached: FraudModel | null = null;
export function fraudModel(): FraudModel {
  if (cached) return cached;
  const trainSet = synth(4000, 2026), test = synth(1500, 909);
  const m = train(trainSet.X, trainSet.y);
  const testScores = test.X.map((x) => predictRaw(m, x).logit);
  cached = { ...m, auc: Math.round(auc(testScores, test.y) * 1000) / 1000, trainedOn: trainSet.X.length };
  return cached;
}

function predictRaw(m: Pick<FraudModel, "base" | "stumps">, x: FraudFeatures) {
  const contrib = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<Key, number>;
  let logit = m.base;
  for (const s of m.stumps) { const v = x[s.f] <= s.t ? s.left : s.right; contrib[s.f] += v; logit += v; }
  return { logit, contrib };
}

/** Probability of fraud + the signals that pushed it up, largest first (share of the positive push). */
export function scoreTransfer(x: FraudFeatures) {
  const m = fraudModel();
  const { logit, contrib } = predictRaw(m, x);
  const pushes = KEYS.map((k) => ({ key: k, label: FEATURE_LABEL[k], logOdds: contrib[k] })).filter((c) => c.logOdds > 0).sort((a, b) => b.logOdds - a.logOdds);
  const total = pushes.reduce((a, c) => a + c.logOdds, 0) || 1;
  return {
    score: Math.round(sigmoid(logit) * 100) / 100,
    factors: pushes.map((c) => ({ label: c.label, weight: Math.round((c.logOdds / total) * 100) / 100 })),
    model: { kind: "Gradient-boosted stumps", trees: m.trees, auc: m.auc, trainedOn: m.trainedOn },
  };
}
