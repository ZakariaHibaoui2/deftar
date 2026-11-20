/**
 * The one inline script of the app (runs in <head> before the first paint): hides the opening animation when it already
 * played in this launch. Kept in its own plain module so next.config.ts can allow exactly this script by its hash
 * in the Content-Security-Policy (no "unsafe-inline").
 */
export const LAUNCH_KEY = "dafter-launched";
export const START_KEY = "dafter-launch-start";
export const SPLASH_MS = 1700;
export const LAUNCH_HEAD_SCRIPT = `try{var s=sessionStorage,t=+s.getItem("${START_KEY}");if(s.getItem("${LAUNCH_KEY}")==="1"||(t&&Date.now()-t>${SPLASH_MS - 250}))document.documentElement.setAttribute("data-launched","")}catch(e){}`;
