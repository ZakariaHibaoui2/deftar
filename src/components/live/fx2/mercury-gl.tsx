"use client";
/** Mercury WebGL layer (loaded lazily by ./mercury). Raw WebGL1 quad, no three.js. */
import { useEffect, useRef, useState } from "react";
import { bindPointer, createQuad, pointer, useReducedMotionPref, useVisibleLoop } from "./shared";

const FRAG = `precision highp float;
uniform vec2 uRes; uniform float uT; uniform vec2 uM; uniform float uMA; uniform vec2 uTilt;
float blend(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float sdf(vec3 p){
  float t=uT*.32;
  float a=t+uTilt.x*.4; p.xz=mat2(cos(a),-sin(a),sin(a),cos(a))*p.xz;
  float d=length(p)-.66;
  d=blend(d,length(p-vec3(.43*sin(t),.43,.17*cos(t)))-.43,.34);
  d=blend(d,length(p-vec3(-.48,-.26,.17*sin(t*.8)))-.39,.3);
  d=blend(d,length(p-vec3(.45,-.34,.15))-.34,.3);
  return d;
}
vec3 studio(vec3 r){
  vec3 c=mix(vec3(.025,.032,.055),vec3(.25,.28,.34),smoothstep(-.65,.9,r.y));
  float key=pow(max(0.,dot(r,normalize(vec3(-.5,.7,1.)))),12.);
  float strip=pow(max(0.,dot(r,normalize(vec3(.8,.18,.6)))),36.);
  float rim=pow(max(0.,dot(r,normalize(vec3(-1.,-.15,.2)))),20.);
  c+=vec3(1.,.98,.94)*key*2.8+vec3(.85,.9,1.)*strip*2.2+vec3(.4,.33,.8)*rim*.65;
  c*=.48+.52*smoothstep(-.12,.16,abs(r.y+.22));
  return c;
}
void main(){
  vec2 uv=(gl_FragCoord.xy-.5*uRes)/min(uRes.x,uRes.y);
  vec3 ro=vec3(0.,0.,3.6), rd=normalize(vec3(uv*2.25,-3.3));
  float travel=0.; vec3 p=ro; float distanceToSurface=1.;
  for(int i=0;i<72;i++){p=ro+rd*travel;distanceToSurface=sdf(p);if(distanceToSurface<.001||travel>6.)break;travel+=distanceToSurface*.85;}
  if(travel>6.){gl_FragColor=vec4(0.);return;}
  vec2 e=vec2(.0015,0.);
  vec3 n=normalize(vec3(sdf(p+e.xyy)-sdf(p-e.xyy),sdf(p+e.yxy)-sdf(p-e.yxy),sdf(p+e.yyx)-sdf(p-e.yyx)));
  vec3 reflected=reflect(rd,n);
  float fresnel=pow(1.-max(dot(n,-rd),0.),5.);
  vec3 col=studio(reflected)*mix(vec3(.78,.82,.9),vec3(.95),fresnel);
  col+=vec3(.06,.05,.12)*fresnel;
  col=col/(1.+col); col=pow(col,vec3(1./2.2));
  gl_FragColor=vec4(col,1.);
}`;

export default function MercuryGL({ onReady }: { onReady?: (ok: boolean) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement | null>(null);
  const reduced = useReducedMotionPref();
  const q = useRef<ReturnType<typeof createQuad>>(null);
  const sim = useRef({ mx: 0, my: -0.2, ma: 0, tx: 0, ty: 0 });
  const [ok, setOk] = useState(true);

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
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const [w, h] = quad.resize(dpr);
    const rect = c.getBoundingClientRect();
    const half = Math.min(rect.width, rect.height) / 2 || 1;
    let mx = (pointer.x - (rect.left + rect.width / 2)) / half;
    let my = -(pointer.y - (rect.top + rect.height / 2)) / half;
    const dist = Math.hypot(mx, my);
    const near = dist < 2.6 && performance.now() - pointer.t < 6000 ? 1 : 0;
    const lim = 0.55;
    if (dist > lim) { mx *= lim / dist; my *= lim / dist; }
    const s = sim.current;
    const k = reduced ? 1 : 0.06;
    s.mx += (mx - s.mx) * k; s.my += (my - s.my) * k;
    s.ma += (near - s.ma) * (reduced ? 1 : 0.04);
    s.tx += ((near ? mx * 0.5 : Math.sin(t * 0.2) * 0.4) - s.tx) * 0.03;
    s.ty += ((near ? my * 0.25 : 0) - s.ty) * 0.03;
    const { gl, u } = quad;
    gl.uniform2f(u("uRes"), w, h);
    gl.uniform1f(u("uT"), reduced ? 4.2 : t + 4.2);
    gl.uniform2f(u("uM"), s.mx, s.my);
    gl.uniform1f(u("uMA"), s.ma);
    gl.uniform2f(u("uTilt"), s.tx, s.ty);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    quad.draw();
  };

  useVisibleLoop(ref, frame, { fps: reduced ? 4 : 60 });

  if (!ok) return null;
  return <div ref={ref} aria-hidden className="absolute inset-0" />;
}
