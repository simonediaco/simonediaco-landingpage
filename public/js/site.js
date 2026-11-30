(() => {
'use strict';
gsap.registerPlugin(ScrollTrigger, SplitText);
const I18N = JSON.parse(document.getElementById('i18n').textContent);   // texts rendered by the server for this language
ScrollTrigger.config({ ignoreMobileResize: true });   // no re-layout when the mobile address bar shows/hides
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const TOUCH = matchMedia('(hover: none)').matches;

/* ---------- Lenis + GSAP ---------- */
let lenis = null;
if (!REDUCED) {
  lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
document.querySelectorAll('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const el = document.querySelector(a.getAttribute('href'));
  if (!el) return;
  e.preventDefault();
  const tgt = el.parentElement.classList.contains('pin-spacer') ? el.parentElement : el;
  lenis ? lenis.scrollTo(tgt, { duration: 1.6 }) : tgt.scrollIntoView();
}));
const scrollVel = () => lenis ? lenis.velocity : 0;

/* ---------- pointer ---------- */
const mouse = { x: innerWidth * .7, y: innerHeight * .5, vx: 0, vy: 0, active: false };
addEventListener('pointermove', e => {
  mouse.vx = e.clientX - mouse.x; mouse.vy = e.clientY - mouse.y;
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = e.pointerType === 'mouse';
}, { passive: true });
document.documentElement.addEventListener('pointerleave', () => mouse.active = false);

/* =====================================================
   LIQUID — WebGL2 metaball field + spring physics
   ===================================================== */
const N = 16;               // 15 liquid drops + 1 cursor drop
const CURSOR = N - 1;
const TRAIL = 32;           // droplets left behind by the cursor while the mouse button is held
const NB = N + TRAIL;       // balls sent to the shader
const TRAIL_LIFE = 1.4;     // seconds a trail droplet takes to be reabsorbed
const trail = Array.from({ length: TRAIL }, () => ({ x: 0, y: 0, vx: 0, vy: 0, r: 0, r0: 0, w: 0, age: 9 }));
let trailNext = 0;
const pour = { on: false, lx: 0, ly: 0 };   // pointer held down → pouring liquid
const canvas = document.getElementById('liquid');
const gl = canvas.getContext('webgl2', { antialias: false, premultipliedAlpha: false });

const balls = Array.from({ length: N }, (_, i) => ({
  x: innerWidth * .7, y: innerHeight * .5, vx: 0, vy: 0, r: 0, tx: 0, ty: 0, tr: 0,
  k: 0.018 + 0.03 * ((i * 0.618) % 1),     // stiffness (varied = organic stagger)
  d: 0.10 + 0.06 * ((i * 0.377) % 1),      // damping
  seed: i * 1.731
}));
let scene = 'hero', formShape = 'structure', activeProj = null;
const sceneAnchor = {};
document.querySelectorAll('[data-scene]').forEach(s => {
  sceneAnchor[s.dataset.scene] = s.querySelector('.anchor');
});
const dropBtn = document.getElementById('dropBtn');
const heroTitle = document.querySelector('.hero-title');
const center = (el) => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };

/* Scene layouts: each returns target [x, y, r] for ball i at time t (CSS px). */
const L = {
  hero(i, t, W, H, S) {
    // phones: anchor the drop to the name itself, so it passes behind the letters and inverts them
    // (mix-blend-mode: difference on the title), like on tablet/desktop
    let [cx, cy] = W < 860 ? (() => { const r = heroTitle.getBoundingClientRect(); return [r.left + r.width * .64, r.top + r.height * .5]; })()
                           : center(sceneAnchor.hero);
    if (mouse.active) { cx += (mouse.x - cx) * .1; cy += (mouse.y - cy) * .1; }
    if (i === 14) { const a = t * .35; return [cx + Math.cos(a) * S * .36, cy + Math.sin(a) * S * .3, S * .035]; }
    const a = i / 14 * Math.PI * 2 + t * .12 + Math.sin(t * .3 + i) * .4;
    const rad = S * .13 * (.35 + .65 * ((i * .618) % 1)) + Math.sin(t * .7 + i * 2.1) * S * .03;
    return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad * .85, S * (.05 + .035 * ((i * .37) % 1))];
  },
  river(i, t, W, H, S) {
    const u = ((i / 15 + t * .025) % 1);
    const x = u * (W + 400) - 200;
    const y = H * .86 + Math.sin(x * .005 + t * 1.1) * S * .05 + Math.sin(x * .013 - t) * S * .015;
    return [x, y, S * (.05 + .02 * Math.sin(i * 1.7))];
  },
  forms(i, t, W, H, S) {
    const [cx, cy] = center(sceneAnchor.forms);
    const u = Math.min(S * .075, W < 860 ? W * .07 : 9e9);
    if (formShape === 'undefined') { // no final silhouette: drops drift, merge and split slowly
      const k = i * 1.618, sl = t * .32;
      const x = Math.sin(sl * (.7 + (k % .5)) + k) * 2.3 + Math.sin(sl * 1.3 + k * 2.1) * .9;
      const y = Math.cos(sl * (.6 + (k % .4)) + k * 1.4) * 1.7 + Math.sin(sl * 1.1 + k * .7) * .6;
      return [cx + x * u, cy + y * u, u * (.5 + .28 * (Math.sin(sl * .9 + k * 3) * .5 + .5))];
    }
    if (i >= 12) { // satellites
      const a = t * .45 + (i - 12) * 2.094;
      return [cx + Math.cos(a) * u * 4.4, cy + Math.sin(a) * u * 3.4, u * .32];
    }
    switch (formShape) {
      case 'structure': { // Data: 4x3 grid
        const c = i % 4, r = Math.floor(i / 4);
        return [cx + (c - 1.5) * u * 1.25, cy + (r - 1) * u * 1.25 + Math.sin(t * 1.4 + c) * u * .06, u * .74];
      }
      case 'ring': { // (unused for now)
        const a = i / 12 * Math.PI * 2 + t * .35;
        return [cx + Math.cos(a) * u * 2.5, cy + Math.sin(a) * u * 2.5, u * .66];
      }
      case 'connection': { // Backend: two systems with packets circulating between them
        if (i < 4 || i >= 8) {
          const side = i < 4 ? -1 : 1, a = (i % 4) / 4 * Math.PI * 2 + t * .6 * side;
          return [cx + side * u * 2.5 + Math.cos(a) * u * .3, cy + Math.sin(a) * u * .3, u * .74];
        }
        const s = ((i - 4) / 4 + t * .13) % 1 * Math.PI * 2;
        return [cx + Math.cos(s) * u * 2.5, cy + Math.sin(s) * u * .5, u * .56];
      }
      case 'interaction': { // Frontend: phone — 2 x 6 tall pill
        const c = i % 2, r = Math.floor(i / 2);
        return [cx + (c - .5) * u * 1.05, cy + (r - 2.5) * u * .95, u * .64];
      }
      case 'orchestration': { // DevOps: 3 separated layers
        const c = i % 4, r = Math.floor(i / 4);
        const sway = Math.sin(t * 1.2 + r * 1.3) * u * .35;
        return [cx + (c - 1.5) * u * 1.05 + sway, cy + (r - 1) * u * 1.75, u * .56];
      }
      default: { // AI ('evolution'): growing spiral
        const a = i * .72 + t * .4;
        const rad = u * (.25 + i * .27);
        return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, u * (.95 - i * .045)];
      }
    }
  },
  splash(i, t, W, H, S) { // marquee: scattered droplets drifting
    const x = ((i * .618 + t * .02 * (1 + (i % 3))) % 1) * (W + 300) - 150;
    const y = H * (.2 + .6 * ((i * .414) % 1)) + Math.sin(t + i) * S * .04;
    return [x, y, S * (.02 + .03 * ((i * .73) % 1))];
  },
  stream(i, t, W, H, S) {
    const [ax] = center(sceneAnchor.stream);
    S *= W < 860 ? .62 : 1;
    if (activeProj && i >= 9) {   // part of the stream pools next to the active project
      const r = activeProj.getBoundingClientRect();
      const a = (i - 9) / 6 * Math.PI * 2 + t * .9;
      return [ax + Math.cos(a) * S * .028, r.top + Math.min(r.height, 220) * .5 + Math.sin(a) * S * .04, S * .042];
    }
    const u = ((i / 15 + t * .045) % 1);
    const y = u * (H + 400) - 200;
    return [ax + Math.sin(y * .006 + t * 1.3) * S * .03, y, S * (.05 + .018 * Math.sin(i * 2.3))];
  },
  merge(i, t, W, H, S) {
    const [cx, cy] = center(dropBtn);
    const a = i / 15 * Math.PI * 2 + t * .5;
    const R = S * (.04 + .06 * ((i * .618) % 1)) * (1 + .35 * Math.sin(t * 1.3 + i));
    const big = Math.min(S * .075, 95) * (.75 + .5 * ((i * .37) % 1));
    return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, big * (1 + .06 * Math.sin(t * 2 + i))];
  }
};

/* --- shader --- */
const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes; uniform float uTime; uniform float uDpr; uniform vec4 uB[${NB}];   // x, y, radius, weight

float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
vec3 pal(float t){ // cyan -> violet -> pink -> amber -> cyan
  t = fract(t)*4.;
  vec3 c0=vec3(.18,1.,.84), c1=vec3(.52,.36,1.), c2=vec3(1.,.18,.46), c3=vec3(1.,.83,.42);
  vec3 a = t<1.?c0: t<2.?c1: t<3.?c2:c3;
  vec3 b = t<1.?c1: t<2.?c2: t<3.?c3:c0;
  return mix(a,b,smoothstep(0.,1.,fract(t)));
}
void main(){
  vec2 p = gl_FragCoord.xy;
  float f = 0.; vec2 g = vec2(0.);
  for(int i=0;i<${NB};i++){
    vec4 b = uB[i];
    if (b.w < .002) continue;                // inactive trail droplets cost nothing
    vec2 d = p - b.xy;
    float s2 = b.z*b.z*1.45 + 1e-4;          // gaussian kernel: surface sits at d = r when f = .5
    float v = b.w * exp(-dot(d,d)/s2);       // weight < 1 dissolves a drop smoothly into its neighbours
    f += v; g += v * (-2.*d/s2);
  }
  float n1 = noise(p/(220.*uDpr) + vec2(uTime*.12, -uTime*.08));
  f *= .9 + .2*n1;

  vec3 bg = vec3(.027,.027,.043);
  vec2 uv = p/uRes;
  bg += vec3(.02,.03,.05) * (1.-length(uv-vec2(.5,.6)));

  float aa = fwidth(f)*1.2;
  const float TH = .5;
  float m = smoothstep(TH-aa, TH+aa, f);

  // surface normal from field gradient: tilts outward near the rim, flat in the core
  // height = log(f): slope independent of how many drops merged; extra steepness at the meniscus
  float rimBoost = 1. + 1.6*(1. - smoothstep(TH, 1.15, f));
  vec2 nxy = -(g/max(f,1e-4)) * (60.*uDpr) * rimBoost;
  nxy /= max(1., length(nxy)*.4);
  vec3 N = normalize(vec3(nxy*1.15, 1.));
  float fres = pow(1.-N.z, 1.6);

  // thin-film iridescence driven by thickness (field), fresnel and slow drift
  float thick = log(1.+f)*.55 + n1*.35 + uTime*.04;
  vec3 film = pal(thick + fres*.9 + uv.x*.25);

  // studio reflection
  vec3 R = reflect(vec3(0.,0.,-1.), N);
  float soft = smoothstep(.35,.95, R.y*.7 + R.x*.3);
  float strip = smoothstep(.06,0., abs(R.x + .35 - R.y*.2)) * .6;
  vec3 L1 = normalize(vec3(-.5,.6,.65)), L2 = normalize(vec3(.7,-.4,.6));
  vec3 Hh = normalize(L1+vec3(0,0,1)), H2 = normalize(L2+vec3(0,0,1));
  float spec = pow(max(dot(N,Hh),0.),90.)*1.4 + pow(max(dot(N,H2),0.),40.)*.35;

  vec3 core = vec3(.035,.035,.06) + film*.07;
  // drifting caustics inside the liquid
  float ca = noise(p/(70.*uDpr) + uTime*.25) * noise(p/(130.*uDpr) - uTime*.18);
  core += film * smoothstep(.3,.62,ca) * .16;

  vec3 col = mix(core, film, clamp(fres*1.25,0.,1.));
  col += (soft*.22 + strip) * mix(vec3(1.), film, .35);
  col += spec;

  // halo: light leaking out of the liquid
  float halo = smoothstep(.06, TH, f) * (1.-m);
  vec3 c = bg + pal(uTime*.03 + uv.y*.4) * halo * halo * .28;
  c = mix(c, col, m);
  // vignette
  c *= 1. - .35*pow(length(uv-.5)*1.25, 2.4);
  o = vec4(c, 1.);
}`;

let prog, uRes, uTime, uDpr, uB, dpr = 1;
const ubuf = new Float32Array(NB * 4);
function initGL() {
  if (!gl) return false;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; } return s; };
  const vs = sh(gl.VERTEX_SHADER, VS), fs = sh(gl.FRAGMENT_SHADER, FS);
  if (!vs || !fs) return false;
  prog = gl.createProgram(); gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
  gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  uRes = gl.getUniformLocation(prog, 'uRes'); uTime = gl.getUniformLocation(prog, 'uTime');
  uDpr = gl.getUniformLocation(prog, 'uDpr'); uB = gl.getUniformLocation(prog, 'uB');
  return true;
}
function resize() {
  dpr = Math.min(devicePixelRatio || 1, innerWidth > 1600 ? 1.25 : 1.5);
  canvas.width = Math.round(innerWidth * dpr); canvas.height = Math.round(innerHeight * dpr);
  if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
}
const glOK = initGL();
if (!glOK) document.documentElement.classList.add('no-gl');
resize(); addEventListener('resize', resize);

let first = true;
function step(time, dtRatio) {
  const W = innerWidth, H = innerHeight, S = Math.min(W, H * 1.1);
  const t = REDUCED ? 0 : time;
  const v = gsap.utils.clamp(-80, 80, scrollVel());
  const layout = L[scene];
  for (let i = 0; i < N; i++) {
    const b = balls[i];
    let tx, ty, tr;
    if (i === CURSOR) {
      tx = mouse.x; ty = mouse.y; tr = mouse.active ? Math.min(S * .022, 22) * (pour.on ? 1.45 : 1) : 0;
    } else {
      [tx, ty, tr] = layout(i, t, W, H, S);
    }
    // teleport when a looping layout wraps around (avoid flying across the screen)
    if (Math.abs(tx - b.tx) > W * .8 || Math.abs(ty - b.ty) > H * .8) {
      if (scene === b.lastScene && (scene === 'river' || scene === 'stream' || scene === 'splash')) { b.x = tx; b.y = ty; b.vx = b.vy = 0; }
    }
    b.lastScene = scene; b.tx = tx; b.ty = ty;
    if (first) { b.x = tx; b.y = ty; }
    const k = i === CURSOR ? .35 : b.k, d = i === CURSOR ? .5 : b.d;
    b.vx += ((tx - b.x) * k - b.vx * d) * dtRatio;
    b.vy += ((ty - b.y) * k - b.vy * d) * dtRatio;
    if (i !== CURSOR) {
      // scrolling sloshes the liquid; heavier drops lag more
      b.vy -= v * .045 * (.6 + ((i * .618) % 1)) * dtRatio;
      // the cursor stirs nearby drops
      if (mouse.active) {
        const dx = b.x - mouse.x, dy = b.y - mouse.y, dist = Math.hypot(dx, dy), R = S * .22;
        if (dist < R) { const f = (1 - dist / R) * .09; b.vx += mouse.vx * f; b.vy += mouse.vy * f; }
      }
    }
    b.x += b.vx * dtRatio; b.y += b.vy * dtRatio;
    b.r += (tr - b.r) * Math.min(1, .07 * dtRatio);
  }
  mouse.vx *= .85; mouse.vy *= .85;
  first = false;

  // trail: while the button is held the cursor drop leaves liquid behind; each droplet
  // keeps a bit of the hand's momentum, then thins out and is reabsorbed
  const dt = dtRatio / 60;
  if (pour.on) {
    const cx = balls[CURSOR].x, cy = balls[CURSOR].y, gap = Math.min(S * .03, 26) * .8;
    const dx = cx - pour.lx, dy = cy - pour.ly, dist = Math.hypot(dx, dy);
    const n = Math.min(6, Math.floor(dist / gap));
    for (let s = 1; s <= n; s++) emitTrail(pour.lx + dx * s / n, pour.ly + dy * s / n, S);
    if (n) { pour.lx = cx; pour.ly = cy; }
  }
  for (const d of trail) {
    if (d.age > TRAIL_LIFE) { d.w = 0; continue; }
    d.age += dt;
    d.vx *= Math.pow(.9, dtRatio); d.vy *= Math.pow(.9, dtRatio);
    d.x += d.vx * dtRatio; d.y += d.vy * dtRatio;
    const k = Math.min(1, d.age / TRAIL_LIFE);   // clamp: pow() of a negative number would be NaN
    d.r = d.r0 * (k < .08 ? .6 + 5 * k : 1 + k * .25);     // swell in, then spread slightly…
    d.w = k < .08 ? 1 : Math.pow(1 - (k - .08) / .92, 1.3); // …while it dissolves back into the liquid
  }
}

function emitTrail(x, y, S) {
  const d = trail[trailNext++ % TRAIL];
  d.x = x; d.y = y; d.age = 0;
  d.vx = mouse.vx * .25; d.vy = mouse.vy * .25;
  const speed = Math.hypot(mouse.vx, mouse.vy);
  d.r0 = Math.min(S * .03, 26) * gsap.utils.clamp(.55, 1, 1.1 - speed / 120);  // faster strokes → thinner trail
  d.r = d.r0 * .6; d.w = 1;
}

/* press and drag (mouse/pen) → the cursor drop pours a trail of liquid.
   Not on links, buttons or form fields, so the UI keeps working normally. */
const INTERACTIVE = 'a, button, input, textarea, select, label';
addEventListener('pointerdown', e => {
  if (REDUCED || e.button !== 0 || e.target.closest(INTERACTIVE)) return;
  if (e.pointerType === 'touch') {           // touch: no cursor drop, a tap leaves a single droplet
    emitTrail(e.clientX, e.clientY, Math.min(innerWidth, innerHeight * 1.1));
    return;
  }
  pour.on = true; pour.lx = e.clientX; pour.ly = e.clientY;
  document.documentElement.classList.add('is-pouring');
  emitTrail(e.clientX, e.clientY, Math.min(innerWidth, innerHeight * 1.1));
});
const stopPour = () => { pour.on = false; document.documentElement.classList.remove('is-pouring'); };
addEventListener('pointerup', stopPour);
addEventListener('pointercancel', stopPour);
addEventListener('blur', stopPour);
function render(time) {
  if (!glOK) return;
  for (let i = 0; i < NB; i++) {
    const b = i < N ? balls[i] : trail[i - N];
    ubuf[i * 4] = b.x * dpr; ubuf[i * 4 + 1] = (innerHeight - b.y) * dpr;
    ubuf[i * 4 + 2] = Math.max(0, b.r) * dpr; ubuf[i * 4 + 3] = i < N ? 1 : b.w;
  }
  gl.uniform2f(uRes, canvas.width, canvas.height);
  gl.uniform1f(uTime, time); gl.uniform1f(uDpr, dpr);
  gl.uniform4fv(uB, ubuf);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
gsap.ticker.add((time, delta) => {
  const dtRatio = Math.min(delta / 16.667, 3);
  step(time, dtRatio); render(time);
});

/* scene switching — created after the pin so offsets include the pin spacer */
const initScenes = () => document.querySelectorAll('[data-scene]').forEach(sec => {
  const host = sec.parentElement.classList.contains('pin-spacer') ? sec.parentElement : sec;
  ScrollTrigger.create({
    trigger: host, start: 'top 55%', end: 'bottom 55%',
    onToggle: self => { if (self.isActive) scene = sec.dataset.scene; }
  });
});

/* =====================================================
   TYPE — pressure-sensitive hero title (variable font)
   ===================================================== */
const chars = [];
document.querySelectorAll('[data-pressure]').forEach(line => {
  const txt = line.textContent.trim(); line.textContent = '';
  [...txt].forEach(c => {
    const s = document.createElement('span'); s.className = 'ch'; s.textContent = c; s.setAttribute('aria-hidden', 'true');
    line.appendChild(s); chars.push({ el: s, w: 200, wd: 80 });
  });
});
const COMPACT = matchMedia('(max-width: 860px), (hover: none)');
let wasCompact = null;
/* on phones each line of the name is scaled to fill the column exactly */
function fitHero() {
  if (COMPACT.matches !== wasCompact) {
    wasCompact = COMPACT.matches;
    chars.forEach(c => { c.el.style.fontVariationSettings = ''; c.w = 200; c.wd = 70; });
  }
  const lines = [...document.querySelectorAll('.hero-title .line')];
  lines.forEach(l => l.style.fontSize = '');
  if (!COMPACT.matches) return;
  const W = lines[0].parentElement.clientWidth;
  lines.forEach(l => {
    const a = l.firstElementChild, b = l.lastElementChild;
    const w = b.offsetLeft + b.offsetWidth - a.offsetLeft;     // offsets ignore the intro transforms
    l.style.fontSize = parseFloat(getComputedStyle(l).fontSize) * W / w * .985 + 'px';
  });
}
addEventListener('resize', () => { clearTimeout(fitHero.t); fitHero.t = setTimeout(fitHero, 150); });
if (!REDUCED) {
  gsap.ticker.add(time => {
    if (COMPACT.matches || window.scrollY > innerHeight * 1.2) return;
    chars.forEach((c, i) => {
      const r = c.el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let p = 0;
      if (mouse.active) p = Math.max(0, 1 - Math.hypot(mouse.x - cx, mouse.y - cy) / Math.max(220, innerWidth * .16)) ** 1.4;
      const tw = 200 + 700 * p, twd = 70 + 80 * p;
      c.w += (tw - c.w) * .12; c.wd += (twd - c.wd) * .12;
      c.el.style.fontVariationSettings = `'wght' ${c.w.toFixed(1)}, 'wdth' ${c.wd.toFixed(1)}`;
    });
  });
}

/* =====================================================
   MOTION — intro, scroll reveals, pinned forms, marquee
   ===================================================== */
document.fonts.ready.then(() => {
  fitHero();
  if (REDUCED) { initForms(); initJourney(); initScenes(); return; }

  // intro
  gsap.timeline({ defaults: { ease: 'expo.out' } })
    // clearProps: leftover transforms keep each letter on its own compositing layer, and mobile WebKit/Chromium
    // then stop blending the title (mix-blend-mode: difference) with the liquid canvas behind it
    .from('.hero-title .ch', { yPercent: 110, rotate: 8, opacity: 0, duration: 1.6, stagger: .045, clearProps: 'transform,opacity' })
    .from('.hero .eyebrow span, .hero-sub, .hero-foot', { y: 24, opacity: 0, duration: 1.2, stagger: .08 }, '-=1.1')
    .from('.nav', { opacity: 0, duration: 1 }, '<');

  // manifesto: words fill in as you scroll
  const mSplit = SplitText.create('#manifesto', { type: 'words', wordsClass: 'word' });
  gsap.fromTo(mSplit.words, { opacity: .12, filter: 'blur(4px)' }, {
    opacity: 1, filter: 'blur(0px)', stagger: .1, ease: 'none',
    scrollTrigger: { trigger: '.manifesto', start: 'top 70%', end: 'bottom 75%', scrub: true }
  });

  initForms();
  initJourney();
  initScenes();

  // marquee coupled to scroll velocity
  document.querySelectorAll('.mq-row').forEach(row => {
    row.innerHTML += row.innerHTML;   // duplicate for seamless loop
    const dir = +row.dataset.dir; let x = 0;
    const setX = gsap.quickSetter(row, 'x', 'px'), setSkew = gsap.quickSetter(row, 'skewX', 'deg');
    let skew = 0;
    gsap.ticker.add((t, dt) => {
      const v = scrollVel();
      x -= (0.6 + Math.abs(v) * .5) * dir * (v < 0 ? -1 : 1) * (dt / 16.667);
      const half = row.scrollWidth / 2;
      if (x < -half) x += half; if (x > 0) x -= half;
      skew += (gsap.utils.clamp(-14, 14, -v * .6) - skew) * .12;
      setX(x); setSkew(skew);
    });
  });

  // projects & studies
  gsap.utils.toArray('.proj').forEach(row => gsap.from(row, {
    y: 50, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: row, start: 'top 92%' }
  }));
  gsap.from('.journey-intro', { y: 30, opacity: 0, duration: 1.1, ease: 'expo.out', scrollTrigger: { trigger: '.journey-head', start: 'top 75%' } });
  gsap.from('.studies-head > *, .study-grid li', {
    y: 50, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: .08, scrollTrigger: { trigger: '.studies', start: 'top 80%' }
  });
  SplitText.create('.journey-head h2', { type: 'lines', mask: 'lines', autoSplit: true, onSplit: s =>
    gsap.from(s.lines, { yPercent: 110, duration: 1.3, ease: 'expo.out', stagger: .1, scrollTrigger: { trigger: '.journey-head', start: 'top 80%' } })
  });

  // contact title
  SplitText.create('#contactTitle', { type: 'lines', mask: 'lines', autoSplit: true, onSplit: s =>
    gsap.from(s.lines, { yPercent: 110, duration: 1.3, ease: 'expo.out', stagger: .12, scrollTrigger: { trigger: '.contact', start: 'top 60%' } })
  });

  // magnetic drop button (the liquid follows it because the merge scene anchors to it)
  if (!TOUCH) {
    const qx = gsap.quickTo(dropBtn, 'x', { duration: .8, ease: 'elastic.out(1,.4)' });
    const qy = gsap.quickTo(dropBtn, 'y', { duration: .8, ease: 'elastic.out(1,.4)' });
    addEventListener('pointermove', e => {
      const r = dropBtn.getBoundingClientRect();
      const cx = r.left + r.width / 2 - gsap.getProperty(dropBtn, 'x'), cy = r.top + r.height / 2 - gsap.getProperty(dropBtn, 'y');
      const dx = e.clientX - cx, dy = e.clientY - cy, d = Math.hypot(dx, dy);
      if (d < r.width * 1.4) { qx(dx * .45); qy(dy * .45); } else { qx(0); qy(0); }
    }, { passive: true });
  }
});

/* contact form → POST /api/contact */
const form = document.getElementById('contactForm');
const statusEl = document.getElementById('formStatus');
const btnLabel = dropBtn.querySelector('span');
form.addEventListener('submit', async e => {
  e.preventDefault();
  const fields = [...form.querySelectorAll('input[required], textarea[required]')];
  fields.forEach(f => f.setAttribute('aria-invalid', String(!f.checkValidity())));
  const bad = fields.find(f => !f.checkValidity());
  if (bad) { statusEl.className = 'form-status mono err'; statusEl.textContent = I18N.msgs[bad.name] || I18N.msgs.error; bad.focus(); return; }
  dropBtn.disabled = true; btnLabel.textContent = I18N.button.sending;
  statusEl.className = 'form-status mono'; statusEl.textContent = '';
  try {
    const res = await fetch(form.action, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(Object.fromEntries(new FormData(form))) });
    if (!res.ok) throw new Error(res.status === 429 ? I18N.msgs.tooMany : res.status === 503 ? I18N.msgs.unavailable : I18N.msgs.error);
    form.reset(); btnLabel.textContent = I18N.button.sent;
    statusEl.className = 'form-status mono ok'; statusEl.textContent = I18N.msgs.ok;
  } catch (err) {
    btnLabel.textContent = I18N.button.retry;
    statusEl.className = 'form-status mono err'; statusEl.textContent = err instanceof TypeError ? I18N.msgs.error : err.message;
  } finally { dropBtn.disabled = false; }
});

/* every skill title gets the same size: the largest one that fits the column */
function fitTitles() {
  const hs = [...document.querySelectorAll('.form-panel h3')];
  hs.forEach(h => h.style.fontSize = '');
  let k = 1;
  // size is driven by the longest single word, so multi-word titles wrap instead of shrinking every title
  hs.forEach(h => { const w = Math.max(...[...h.querySelectorAll('.w')].map(s => s.offsetWidth)); if (w > h.clientWidth) k = Math.min(k, h.clientWidth / w); });
  if (k < 1) { const fs = parseFloat(getComputedStyle(hs[0]).fontSize) * k * .97; hs.forEach(h => h.style.fontSize = fs + 'px'); }
  const box = document.querySelector('.forms-panels');
  box.style.minHeight = '';
  const tallest = Math.max(...[...box.children].map(p => p.scrollHeight));
  if (tallest > box.clientHeight) box.style.minHeight = tallest + 'px';
}
addEventListener('resize', () => { clearTimeout(fitTitles.t); fitTitles.t = setTimeout(fitTitles, 150); });

function initJourney() {
  const projs = gsap.utils.toArray('.proj');
  const setActive = el => { if (activeProj === el) return; activeProj = el; projs.forEach(p => p.classList.toggle('is-active', p === el)); };
  projs.forEach(p => {
    ScrollTrigger.create({ trigger: p, start: 'top 58%', end: 'bottom 58%',
      onToggle: self => { if (self.isActive) setActive(p); else if (activeProj === p) setActive(null); } });
    if (!TOUCH) p.addEventListener('pointerenter', () => setActive(p));
  });
}

function initForms() {
  fitTitles();
  const panels = gsap.utils.toArray('.form-panel');
  const bars = gsap.utils.toArray('.forms-progress i');
  const shapeName = document.getElementById('shapeName');
  const count = document.getElementById('formCount');
  let current = -1;
  const show = (idx) => {
    if (idx === current) return;
    const prev = panels[current];
    current = idx; formShape = panels[idx].dataset.shape;
    shapeName.textContent = I18N.panels[idx];
    count.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(panels.length).padStart(2, '0')}`;
    panels.forEach((q, j) => { if (j !== idx && q !== prev) { gsap.killTweensOf(q); gsap.set(q, { autoAlpha: 0 }); } });
    if (prev) gsap.to(prev, { autoAlpha: 0, y: -24, duration: .3, ease: 'power2.in', overwrite: true });
    const p = panels[idx];
    gsap.killTweensOf(p);
    gsap.set(p, { autoAlpha: 1, y: 0 });
    if (REDUCED) { panels.forEach((q, j) => gsap.set(q, { autoAlpha: j === idx ? 1 : 0 })); return; }
    gsap.fromTo(p.querySelector('h3 span'), { yPercent: 105 }, { yPercent: 0, duration: .9, ease: 'expo.out', delay: .08, overwrite: true });
    gsap.fromTo(p.querySelectorAll('.idx, .tag, p, .chips li'), { y: 20, opacity: 0 },
      { y: 0, opacity: 1, duration: .7, ease: 'expo.out', stagger: .03, delay: .12, overwrite: true });
  };
  show(0);
  ScrollTrigger.create({
    trigger: '.forms', start: 'top top', end: () => '+=' + innerHeight * panels.length * .8, pin: true, scrub: true,
    onUpdate: self => {
      const pr = self.progress * panels.length;
      const idx = Math.min(panels.length - 1, Math.floor(pr));
      bars.forEach((b, j) => gsap.set(b, { scaleX: gsap.utils.clamp(0, 1, pr - j) }));
      show(idx);
    }
  });
}
})();
