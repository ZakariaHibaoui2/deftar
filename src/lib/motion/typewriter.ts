"use client";

import { useEffect, useState } from "react";

// Machine à écrire reprise du composant Alpine « typewriter » de Hugo Blox (github.com/HugoBlox/kit,
// modules/blox/assets/js/hb-animations.js, licence MIT) : tape une phrase, marque une pause, l'efface, passe à la
// suivante. Ici sans boucle par défaut : la dernière phrase reste affichée. Le texte tapé est décoratif ; l'écran
// doit annoncer la phrase complète ailleurs (aria-live) pour ne pas épeler chaque lettre aux lecteurs d'écran.
export function useTypewriter(strings: string[], { typeSpeed = 34, deleteSpeed = 18, pauseTime = 900, loop = false, enabled = true } = {}) {
  const key = strings.join("\u0000");
  const [text, setText] = useState(enabled ? "" : strings.at(-1) ?? "");
  useEffect(() => {
    const list = key.split("\u0000");
    if (!enabled || !list.length) return; // désactivée : la phrase finale est rendue directement
    let index = 0, current = "", deleting = false, timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const goal = list[index];
      current = deleting ? goal.slice(0, current.length - 1) : goal.slice(0, current.length + 1);
      setText(current);
      let delay = deleting ? deleteSpeed : typeSpeed;
      if (!deleting && current === goal) {
        const isLast = index === list.length - 1;
        if (isLast && !loop) return; // phrase finale : elle reste
        delay = pauseTime;
        deleting = true;
      } else if (deleting && current === "") {
        deleting = false;
        index = (index + 1) % list.length;
        delay = 220;
      }
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, typeSpeed);
    return () => clearTimeout(timer);
  }, [key, typeSpeed, deleteSpeed, pauseTime, loop, enabled]);
  return enabled ? text : (strings.at(-1) ?? "");
}
