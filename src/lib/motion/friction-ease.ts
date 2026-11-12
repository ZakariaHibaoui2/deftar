// Courbes de mouvement reprises des préréglages d'expressions de Friction (github.com/friction2d/friction,
// src/core/Expressions/presets/*.fexpr). Friction y embarque les équations de Robert Penner (licence BSD) ;
// elles sont ici normalisées : t va de 0 à 1 et la valeur de 0 à 1 (les dépassements font le rebond).
// wave / oscillation / wiggle reprennent l'idée des préréglages du même nom, avec un code indépendant.

export type Ease = (t: number) => number;
const { PI, sin, pow, exp, floor } = Math;

const outBounce: Ease = (t) => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

export const ease = {
  outCubic: ((t) => 1 - pow(1 - t, 3)) as Ease,
  outQuart: ((t) => 1 - pow(1 - t, 4)) as Ease,
  outExpo: ((t) => (t >= 1 ? 1 : 1 - pow(2, -10 * t))) as Ease,
  inOutCubic: ((t) => (t < 0.5 ? 4 * t * t * t : 1 - pow(-2 * t + 2, 3) / 2)) as Ease,
  /** Friction « Back » : dépasse la cible puis revient (s = 1,70158). */
  outBack: ((t) => {
    const s = 1.70158;
    return 1 + (s + 1) * pow(t - 1, 3) + s * pow(t - 1, 2);
  }) as Ease,
  /** Friction « Elastic » : période 0,3, amplitude 1 (s = p / 4). */
  outElastic: ((t) => (t <= 0 ? 0 : t >= 1 ? 1 : pow(2, -10 * t) * sin(((t - 0.075) * 2 * PI) / 0.3) + 1)) as Ease,
  outBounce,
};

/** Échantillonne une courbe en fonction CSS `linear()` : utilisable par CSS et par la Web Animations API. */
export function cssEase(fn: Ease, steps = 48) {
  return `linear(${Array.from({ length: steps + 1 }, (_, i) => +fn(i / steps).toFixed(4)).join(", ")})`;
}

/** Vague (préréglage « wave ») : décalage de phase par rang, pour faire onduler une rangée de lettres. */
export const wave = (t: number, index: number, amp = 1, freq = 1, phase = 0.55) => amp * sin(2 * PI * freq * t - index * phase);

/** Oscillation amortie (préréglage « oscillation ») : secousse qui s'éteint. */
export const oscillation = (t: number, amp: number, freq: number, decay: number) => amp * sin(2 * PI * freq * t) * exp(-decay * t);

/** Bruit lissé à une dimension (préréglage « wiggle ») : valeur entre -1 et 1, stable pour une graine donnée. */
export function wiggle(t: number, seed = 1) {
  const h = (n: number) => {
    const x = sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return (x - floor(x)) * 2 - 1;
  };
  const i = floor(t), f = t - i, u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}

/** Images clés d'une secousse amortie sur `translate` (n'écrase pas les `transform` existants). */
export function shakeFrames(amp = 12, freq = 4, decay = 5, steps = 16) {
  return Array.from({ length: steps + 1 }, (_, i) => ({ translate: `${oscillation(i / steps, amp, freq, decay).toFixed(2)}px 0` }));
}
