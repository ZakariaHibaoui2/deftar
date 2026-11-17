"use client";
/** Symbiote WebGL layer (lazy). Domain-warped fbm, glossy ridges, reaches toward the pointer. Half-res, 30 fps. */
import { useEffect, useRef, useState } from "react";
import { bindPointer, createQuad, hexToRgb, pointer, useReducedMotionPref, useVisibleLoop } from "./shared";

const FRAG = `precision highp float;
uniform vec2 uRes; uniform float uT; uniform vec2 uM; uniform float uMA; uniform vec3 uC;
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);}
float fbm(vec2 p){float v=0.,a=.5;mat2 m=mat2(1.6,1.2,-1.2,1.6);for(int i=0;i<4;i++){v+=a*noise(p);p=m*p;a*=.5;}return v;}
float pat(vec2 p){
  vec2 d=uM-p; float dl=length(d);
  p+=d*uMA*.6*exp(-dl*1.4);
  vec2 w=vec2(fbm(p*1.1+vec2(0.,uT*.06)),fbm(p*1.1+vec2(5.2,1.3)-uT*.05));
  return fbm(p*1.3+2.4*w+vec2(uT*.025,0.));
}
void main(){
  float s=min(uRes.x,uRes.y);
  vec2 p=(gl_FragCoord.xy-.5*uRes)/s*2.4;
  float e=3./s;
  float v=pat(p);
  float vx=pat(p+vec2(e,0.)), vy=pat(p+vec2(0.,e));
  vec3 n=normalize(vec3(-(vx-v)/e*.09,-(vy-v)/e*.09,1.));
  vec3 L=normalize(vec3(-.35+uM.x*.25,.55+uM.y*.2,.75));
  float spec=pow(max(dot(reflect(-L,n),vec3(0.,0.,1.)),0.),22.);
  float body=smoothstep(.42,.7,v);
  float vein=1.-smoothstep(0.,.05,abs(v-.52));
  vec3 col=mix(vec3(.012,.012,.025),vec3(.05,.035,.12),body);
  col+=uC*vein*.35;
  col+=mix(uC,vec3(1.),.45)*spec*body*.9;
  float dm=length(p-uM);
  col+=uC*.10*uMA*exp(-dm*2.);
  vec2 q=gl_FragCoord.xy/uRes-.5;
  col*=1.-dot(q,q)*1.1;
  gl_FragColor=vec4(col,1.);
}`;

export default function SymbioteGL({ color, onReady }: { color?: string; onReady?: (ok: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement | null>(null);
  const reduced = useReducedMotionPref();
  const q = useRef<ReturnType<typeof createQuad>>(null);
  const sim = useRef({ mx: 0.4, my: 0.2, ma: 0 });
  const [ok, setOk] = useState(true);
  const rgb = hexToRgb(color ?? "#7a6aff");

  useEffect(() => {
    bindPointer();
    // canvas is created here (not in JSX) so StrictMode / remounts always get a fresh context
    const c = document.createElement("canvas");
    c.setAttribute("aria-hidden", "true");
    c.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    ref.current!.appendChild(c);
    cv.current = c;
    const quad = createQuad(c, FRAG);
    q.current = quad;
    if (!quad) { c.remove(); setOk(false); onReady?.(false); return; }
    const lost = (e: Event) => { e.preventDefault(); setOk(false); onReady?.(false); };
    c.addEventListener("webglcontextlost", lost);
    onReady?.(true);
    return () => { c.removeEventListener("webglcontextlost", lost); quad.dispose(); q.current = null; cv.current = null; c.remove(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const frame = (t: number) => {
    const quad = q.current, c = cv.current;
    if (!quad || !c) return;
    // keep the shaded pixel count around 160k whatever the screen
    const area = c.clientWidth * c.clientHeight || 1;
    const scale = Math.min(0.6, Math.sqrt(160000 / area));
    const [w, h] = quad.resize(scale);
    const rect = c.getBoundingClientRect();
    const sMin = Math.min(rect.width, rect.height) || 1;
    const mx = ((pointer.x - rect.left - rect.width / 2) / sMin) * 2.4;
    const my = (-(pointer.y - rect.top - rect.height / 2) / sMin) * 2.4;
    const active = pointer.x > -9000 && performance.now() - pointer.t < 8000 ? 1 : 0;
    const s = sim.current;
    if (active) { s.mx += (mx - s.mx) * 0.05; s.my += (my - s.my) * 0.05; }
    else { s.mx += (Math.sin(t * 0.13) * 0.9 - s.mx) * 0.01; s.my += (Math.cos(t * 0.11) * 0.5 - s.my) * 0.01; }
    s.ma += ((active ? 1 : 0.55) - s.ma) * 0.03;
    const { gl, u } = quad;
    gl.uniform2f(u("uRes"), w, h);
    gl.uniform1f(u("uT"), reduced ? 10 : t + 10);
    gl.uniform2f(u("uM"), s.mx, s.my);
    gl.uniform1f(u("uMA"), s.ma);
    gl.uniform3f(u("uC"), rgb[0], rgb[1], rgb[2]);
    quad.draw();
  };

  useVisibleLoop(ref, frame, { fps: reduced ? 4 : 30 });

  if (!ok) return null;
  return <div ref={ref} aria-hidden className="absolute inset-0" />;
}
