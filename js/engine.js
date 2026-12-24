/* Dreadlock try-on engine. Everything runs on the visitor's own device: no photo is ever uploaded.
   Input: a picture or video frame, 478 face points, and two masks (hair, person). Output: a canvas. */
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const mix = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  mad: (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
};
function rng(s) { return () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];

const VS = `#version 300 es
in vec3 p; in vec4 a; in vec4 b;
uniform vec4 view; out vec4 va, vb; out vec3 vp;
void main(){ va=a; vb=b; vp=p; gl_Position=vec4(p.x*view.x+view.z, p.y*view.y+view.w, -p.z*.2, 1.); }`;
/* a = across(-1..1), length in radii, seed, kind (0 loc, 1 halo, 2 scalp, 3 fuzz)   b = 0..1 along, radius, cuff, extra */
const FS = `#version 300 es
precision highp float;
in vec4 va, vb; in vec3 vp; out vec4 o;
uniform sampler2D mask; uniform vec3 root, tip; uniform float tipMix, expo, side, faceZ; uniform vec4 view; uniform vec3 warm;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
void main(){
  vec2 uv=vec2(vp.x*view.x+view.z, -(vp.y*view.y+view.w))*.5+.5;
  vec4 m=texture(mask,uv);
  float u=va.x, v=va.y, s=va.z, kind=va.w, al=1.;
  float zb=mix(-.16, faceZ, m.b);
  float zz=vp.z; vec3 c;
  if(kind>1.5 && kind<2.5){ if(vb.w<.02) discard;
    float g=n2(vec2(u*34.,v*26.))*.6+n2(vec2(u*90.,v*70.))*.4;
    c=root*(.25+.5*g); c*=.55+.6*max(0.,dot(normalize(vec3(vb.y,vb.z,.35)),normalize(vec3(side*.5,.8,.6))));
    al=smoothstep(.12,.9,vb.x+(g-.5)*.8*smoothstep(0.,.2,vb.x)*(1.-smoothstep(.8,1.,vb.x))); zz-=.02;
    o=vec4(c*expo*warm,1.)*al; if(al<.02) discard;
    gl_FragDepth=clamp(.5-zz*.1,0.,1.); return;
  }
  float occ=smoothstep(.35,.65,m.g)*(1.-smoothstep(zb-.03,zb+.03,zz));
  if(kind>2.5){
    al=(1.-abs(u))*.55*(1.-occ); if(al<.03) discard;
    o=vec4(mix(root,tip,vb.x*tipMix)*expo*warm*.9,1.)*al; gl_FragDepth=clamp(.5-zz*.1,0.,1.); return;
  }
  if(kind>.5){
    al=pow(1.-min(1.,abs(u)),1.6)*.62*(1.-occ)*smoothstep(0.,.06,vb.x);
    if(al<.01) discard; o=vec4(0.,0.,0.,al); gl_FragDepth=clamp(.5-(zz-.035)*.1,0.,1.); return;
  }
  float cuff=step(.5,vb.z);
  float edge=n2(vec2(v*1.7+s*31.,sign(u)*4.+s*9.))*.16+n2(vec2(v*5.+s*11.,sign(u)*7.))*.10;
  float lim=1.-edge*(1.-cuff);
  float aw=fwidth(u)*1.2;
  al=1.-smoothstep(lim-aw,lim,abs(u));
  al*=1.-occ; if(al<.02) discard;
  float x=clamp(u/lim,-1.,1.), nz=sqrt(1.-x*x), ang=asin(x);
  float tw=(fract(s*7.)>.5?1.:-1.);
  float lump=n2(vec2(ang*1.1+s*20.,v*.55));
  float knot=n2(vec2(ang*2.2+v*.8*tw+s*50.,v*1.35-ang*.7));
  float fib=n2(vec2(ang*8.+v*1.5*tw+s*90.,v*1.1));
  float fin=n2(vec2(ang*17.-v*2.3*tw+s*13.,v*3.4));
  float h=.30*lump+.32*knot+.24*fib+.14*fin;
  vec3 N=normalize(vec3(x+(knot-.5)*.9,(lump-.5)*.8+(fib-.5)*.5,nz+.15));
  vec3 L=normalize(vec3(side*.55,.62,.75));
  float d=max(0.,dot(N,L)), rim=pow(1.-nz,2.);
  float t=smoothstep(.45,.95,vb.x+(knot-.5)*.12)*tipMix;
  vec3 base=mix(root,tip,t)*(.86+.28*fract(s*17.3));
  float ao=mix(.42,1.,smoothstep(-.55,.45,zz))*mix(.55,1.,smoothstep(0.,.10,vb.x));
  float sp=pow(max(0.,dot(N,normalize(L+vec3(0,0,1)))),14.)*(.3+.7*fin);
  c=base*(.20+.98*d)*(.30+1.35*h)*ao*mix(1.,.72,rim)+sp*.085*ao*(.4+base);
  if(cuff>.5){ float q=pow(max(0.,1.-abs(x+side*.0-.28*side)),5.); c=vec3(.78,.52,.16)*(.28+.85*nz)+vec3(1.,.9,.6)*q*.8; c*=.8+.2*step(.25,fract(v*1.3)); }
  o=vec4(c*expo*warm,1.)*al; gl_FragDepth=clamp(.5-(zz+nz*vb.y)*.1,0.,1.);
}`;

export const STYLES = [
  { id: 'loose', name: 'Long and loose', n: 120, r: .036, len: 2.0, part: .02, lift: .3 },
  { id: 'side', name: 'Side sweep', n: 115, r: .036, len: 1.55, part: -.3, lift: .3, sweep: 1 },
  { id: 'bob', name: 'Short crop', n: 120, r: .036, len: .72, part: .0, lift: .8, wild: .5 },
  { id: 'half', name: 'Half up bun', n: 125, r: .034, len: 1.75, gather: 'half', bun: .21, lift: .1 },
  { id: 'bun', name: 'Top knot', n: 120, r: .034, len: 1.3, gather: 'all', bun: .27 },
  { id: 'pony', name: 'Pineapple updo', n: 120, r: .034, len: 1.9, gather: 'all', tail: 1 },
  { id: 'free', name: 'Freeform', n: 58, r: .062, len: 1.35, part: .03, lift: .55, wild: 1 },
  { id: 'micro', name: 'Micro locs', n: 250, r: .0205, len: 1.7, part: -.12, lift: .14 },
  { id: 'fade', name: 'Fade with top locs', n: 70, r: .038, len: .78, part: .0, lift: 1.6, top: 1, wild: .7 },
  { id: 'curl', name: 'Curly ends', n: 115, r: .032, len: 1.75, part: .1, lift: .2, curl: 1 }
];
export const COLOURS = [
  { id: 'black', name: 'Natural black', c: '#211b19' }, { id: 'espresso', name: 'Dark brown', c: '#4a3023' },
  { id: 'chestnut', name: 'Chestnut', c: '#7a4629' }, { id: 'copper', name: 'Copper', c: '#a5532c' },
  { id: 'honey', name: 'Honey', c: '#b38a56' }, { id: 'blonde', name: 'Blonde', c: '#dcc9a0' },
  { id: 'wine', name: 'Wine', c: '#7d1730' }, { id: 'red', name: 'Fire red', c: '#c81f24' },
  { id: 'blue', name: 'Ocean blue', c: '#1f5fbd' }, { id: 'purple', name: 'Purple', c: '#6b35a8' },
  { id: 'pink', name: 'Pink', c: '#e0558f' }, { id: 'silver', name: 'Silver', c: '#b9bac0' }
];
const rgb = h => [1, 3, 5].map(i => Math.pow(parseInt(h.slice(i, i + 2), 16) / 255, 1));

export class LocEngine {
  constructor(out) {
    this.out = out; this.ctx = out.getContext('2d');
    this.glc = canvas(8, 8);
    const gl = this.gl = this.glc.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('no-webgl');
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const pr = this.pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(pr); gl.useProgram(pr);
    this.u = {}; for (const n of ['view', 'mask', 'root', 'tip', 'tipMix', 'expo', 'side', 'faceZ', 'warm']) this.u[n] = gl.getUniformLocation(pr, n);
    this.vb = gl.createBuffer(); this.ib = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vb); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ib);
    let o = 0; for (const [n, k] of [['p', 3], ['a', 4], ['b', 4]]) { const l = gl.getAttribLocation(pr, n); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, k, gl.FLOAT, false, 44, o); o += k * 4; }
    this.tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.tex);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    this.opt = { style: 'loose', colour: '#211b19', tips: null, length: 1, thick: 1, cuffs: false };
    this.shadow = canvas(8, 8); this.strands = []; this.wind = 0; this.time = 0;
    this.exp = 1; this.warm = [1, 1, 1]; this.sideL = 1;
  }

  /* ---------- the photo ---------- */
  setPhoto(img, iw, ih, lm, maskImg, live) {
    let xs = lm.map(p => p[0] * iw), ys = lm.map(p => p[1] * ih);
    const W = Math.hypot(xs[454] - xs[234], ys[454] - ys[234], (lm[454][2] - lm[234][2]) * iw);
    if (!live) {
      /* frame it like a portrait: enough room above for the hair, down to the chest where the photo allows */
      const cx = (xs[234] + xs[454]) / 2, topY = Math.min(ys[10], ys[151]);
      const wantW = Math.min(iw, W * 3.3), x0 = clamp(cx - wantW / 2, 0, iw - wantW);
      const y0 = topY - W * .86, y1 = Math.min(ih, y0 + wantW * 1.25);
      const S = Math.min(2, 1000 / Math.max(wantW, y1 - y0)), w = Math.round(wantW * S), h = Math.round((y1 - y0) * S);
      this.crop = { x0, y0, S }; this.size(w, h);
      this.pts = lm.map((p, i) => [(xs[i] - x0) * S, (ys[i] - y0) * S, p[2] * iw * S]);
      this.photo = canvas(w, h); const c = this.photo.getContext('2d', { willReadFrequently: true });
      c.imageSmoothingQuality = 'high'; c.drawImage(img, -x0 * S, -y0 * S, iw * S, ih * S);
      this.m = canvas(256, Math.round(256 * h / w)); const mc = this.m.getContext('2d', { willReadFrequently: true }), k = 256 / w;
      mc.fillStyle = '#000'; mc.fillRect(0, 0, 256, this.m.height);
      mc.drawImage(maskImg, -x0 * S * k, -y0 * S * k, iw * S * k, ih * S * k);
      this.padTop = Math.max(0, -y0 * S * k);
      this.pose(); this.clean(); this.light(); this.maskTexture();
    } else {
      this.size(iw, ih); this.pts = lm.map((p, i) => [xs[i], ys[i], p[2] * iw]);
      this.photo = img; this.base = img; this.pose();
      if (maskImg) { this.m = maskImg; this.maskTexture(); this.light(); }
    }
  }
  size(w, h) {
    this.view = null;
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; this.out.width = w; this.out.height = h; this.glc.width = w; this.glc.height = h; this.gl.viewport(0, 0, w, h);
    this.shadow.width = Math.max(8, w >> 4); this.shadow.height = Math.max(8, h >> 4);
  }
  /* head position and direction, in units of one face width */
  pose() {
    const q = this.pts, a = q[234], b = q[454], P = i => [q[i][0], -q[i][1], -q[i][2]];
    const A = P(234), B = P(454), mid = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2, (A[2] + B[2]) / 2], W = Math.hypot(...V.sub(B, A));
    const R = V.norm(V.sub(B, A)); let U = V.sub(P(10), P(152)); U = V.norm(V.mad(U, R, -V.dot(U, R))); const F = V.cross(R, U);
    const loc = i => { const d = V.sub(P(i), mid); return [V.dot(d, R) / W, V.dot(d, U) / W, V.dot(d, F) / W]; };
    const t = loc(10), ch = loc(152), k = this.H ? .5 : 1;
    const sk = { y: t[1] - .30, z: -.07, rx: .555, ry: .665 }; sk.rz = clamp((t[2] - sk.z) / .89 + .012, .58, .82);
    if (this.H && this.live) for (const n in sk) sk[n] = mix(this.H.sk[n], sk[n], .15);
    this.H = { W, mid, R, U, F, sk, top: t[1], chin: ch[1], a, b };
    this.chinW = this.toWorld([0, ch[1], 0])[1];
    this.view = [2 * W / this.w, 2 * W / this.h, 2 * mid[0] / this.w - 1, 2 * mid[1] / this.h + 1];
  }
  toWorld(l) { const { R, U, F } = this.H; return [R[0] * l[0] + U[0] * l[1] + F[0] * l[2], R[1] * l[0] + U[1] * l[1] + F[1] * l[2], R[2] * l[0] + U[2] * l[1] + F[2] * l[2]]; }
  toLocal(w) { const { R, U, F } = this.H; return [V.dot(w, R), V.dot(w, U), V.dot(w, F)]; }
  px(l) { const w = this.toWorld(l), { W, mid } = this.H; return [w[0] * W + mid[0], -(w[1] * W + mid[1])]; }
  oval(c, k) { c.beginPath(); OVAL.forEach((i, j) => c[j ? 'lineTo' : 'moveTo'](this.pts[i][0] * k, this.pts[i][1] * k)); c.closePath(); }
  skullPath(c, k, grow) {
    const { sk } = this.H, e = []; c.beginPath();
    for (let i = 0; i <= 48; i++) { /* silhouette of the skull, seen from the front */
      const a = i / 48 * TAU, w = [Math.cos(a), Math.sin(a), 0], l = this.toLocal(w);
      const g = [l[0] * sk.rx ** 2, l[1] * sk.ry ** 2, l[2] * sk.rz ** 2], n = Math.sqrt(g[0] * l[0] + g[1] * l[1] + g[2] * l[2]);
      const p = this.px([g[0] / n * grow, g[1] / n * grow + sk.y, g[2] / n * grow + sk.z]); c[i ? 'lineTo' : 'moveTo'](p[0] * k, p[1] * k);
    } c.closePath();
  }
  /* take away hair that the new style will not cover, and extend the background upwards */
  clean() {
    const w = 256, h = this.m.height, k = w / this.w, md = this.m.getContext('2d').getImageData(0, 0, w, h).data;
    const reg = canvas(w, h), rc = reg.getContext('2d', { willReadFrequently: true });
    rc.fillStyle = '#f00'; this.skullPath(rc, k, 1.0); rc.fill(); const skull = rc.getImageData(0, 0, w, h).data;
    rc.clearRect(0, 0, w, h); rc.fillStyle = '#f00'; this.oval(rc, k); rc.fill(); const face = rc.getImageData(0, 0, w, h).data;
    const sm0 = canvas(w, h), sc = sm0.getContext('2d', { willReadFrequently: true }); sc.imageSmoothingQuality = 'high'; sc.drawImage(this.photo, 0, 0, w, h);
    const src = sc.getImageData(0, 0, w, h), S = src.data, N = w * h, need = new Float32Array(N), bgK = new Float32Array(N), skK = new Float32Array(N);
    const hairAt = (x, y, r) => { let v = 0; for (let j = -r; j <= r; j += r) for (let i = -r; i <= r; i += r) { const X = clamp(x + i, 0, w - 1), Y = clamp(y + j, 0, h - 1); v = Math.max(v, md[(Y * w + X) * 4]); } return v / 255; };
    this.fringe = 0; let fr = 0, fn = 0, TL = w, TR = 0;
    for (let y = Math.ceil(this.padTop) + 1; y < Math.min(h, 2 * this.padTop + 2); y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (md[i] > 20 || md[i + 1] > 40) { if (x < TL) TL = x; if (x > TR) TR = x; } }
    TL -= 5; TR += 5; const tiles = this.padTop > 0 && TL > 14 && w - TR > 14;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, hr = hairAt(x, y, 3), per = md[i * 4 + 1] / 255, inF = face[i * 4 + 3] > 127, inS = skull[i * 4 + 3] > 127, pad = tiles ? y < Math.floor(this.padTop) : y < this.padTop + 1;
      if (pad && tiles) need[i] = 0; else if (pad) { const my = Math.min(h - 1, Math.round(2 * this.padTop - y) + 2), q = hairAt(x, my, 4), pr = md[(my * w + clamp(x, 0, w - 1)) * 4 + 1] / 255; need[i] = Math.max(sm(.05, .3, q), sm(.05, .3, pr), sm(.75, 1, (this.padTop - y) / (h - this.padTop))); } else if (inF) need[i] = sm(.25, .7, hr) * 2; else if (!inS || (tiles && y < this.padTop + 3)) need[i] = sm(.12, .5, hr);
      if (!pad && per < .15 && hr < .06) bgK[i] = 1;
      if (inF && md[i * 4] < 12) skK[i] = 1;
      if (inF) { fn++; fr += hr > .5 ? 1 : 0; }
    }
    this.fringe = fr / fn;
    if (this.padTop > 0 && !tiles) { const P = Math.min(h, this.padTop + 14 | 0); for (let it = 0; it < 3; it++) { const t = need.slice(0, w * P); for (let y = 0; y < P - 12; y++) for (let x = 0; x < w; x++) { let v = 0, n = 0; for (let j = -8; j <= 8; j += 4) for (let i = -8; i <= 8; i += 4) { const X = x + i, Y = y + j; if (X >= 0 && X < w && Y >= 0 && Y < P) { v += Math.min(1, t[Y * w + X]); n++; } } need[y * w + x] = Math.max(v / n, y > this.padTop ? need[y * w + x] : 0); } } }
    const fill = (K) => { /* pull-push fill */
      const lev = [{ w, h, c: new Float32Array(N * 4) }]; for (let i = 0; i < N; i++) { const q = K[i]; lev[0].c[i * 4] = S[i * 4] * q; lev[0].c[i * 4 + 1] = S[i * 4 + 1] * q; lev[0].c[i * 4 + 2] = S[i * 4 + 2] * q; lev[0].c[i * 4 + 3] = q; }
      while (lev[lev.length - 1].w > 1 || lev[lev.length - 1].h > 1) { const a = lev[lev.length - 1], W2 = a.w + 1 >> 1, H2 = a.h + 1 >> 1, c = new Float32Array(W2 * H2 * 4); for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const j = ((y >> 1) * W2 + (x >> 1)) * 4, i = (y * a.w + x) * 4; for (let q = 0; q < 4; q++) c[j + q] += a.c[i + q]; } for (let j = 0; j < c.length; j += 4) if (c[j + 3] > 1) { const s = 1 / c[j + 3]; c[j] *= s; c[j + 1] *= s; c[j + 2] *= s; c[j + 3] = 1; } lev.push({ w: W2, h: H2, c }); }
      for (let l = lev.length - 2; l >= 0; l--) { const a = lev[l], b = lev[l + 1]; for (let y = 0; y < a.h; y++) for (let x = 0; x < a.w; x++) { const i = (y * a.w + x) * 4, f = a.c[i + 3]; if (f >= 1) continue; const fx = clamp(x / 2 - .25, 0, b.w - 1), fy = clamp(y / 2 - .25, 0, b.h - 1), x0 = fx | 0, y0 = fy | 0, x1 = Math.min(b.w - 1, x0 + 1), y1 = Math.min(b.h - 1, y0 + 1), tx = fx - x0, ty = fy - y0; for (let q = 0; q < 4; q++) { const v = mix(mix(b.c[(y0 * b.w + x0) * 4 + q], b.c[(y0 * b.w + x1) * 4 + q], tx), mix(b.c[(y1 * b.w + x0) * 4 + q], b.c[(y1 * b.w + x1) * 4 + q], tx), ty); a.c[i + q] += v * (1 - f); } } }
      return lev[0].c;
    };
    const A = fill(bgK), B = fill(skK), g = rng(5), y0f = i => (i / w | 0) > this.padTop;
    for (let i = 0; i < N; i++) { const q = need[i], s = q > 1 || y0f(i) && face[i * 4 + 3] > 127 ? B : A, n = (g() - .5) * 5, z = s[i * 4 + 3] || 1; S[i * 4] = s[i * 4] / z + n; S[i * 4 + 1] = s[i * 4 + 1] / z + n; S[i * 4 + 2] = s[i * 4 + 2] / z + n; S[i * 4 + 3] = clamp(q > 1 ? q / 2 : q, 0, 1) * 255; if (q === 2) S[i * 4 + 3] = 255; }
    sc.putImageData(src, 0, 0);
    this.base = canvas(this.w, this.h); const b = this.base.getContext('2d'); b.imageSmoothingQuality = 'high'; b.drawImage(this.photo, 0, 0); if (this.padTop > 0) { const py = this.padTop / k; b.save(); b.beginPath(); b.rect(0, 0, this.w, py + 1); b.clip(); b.translate(0, 2 * py); b.scale(1, -1); b.drawImage(this.photo, 0, 0);
      if (tiles) { const mid = this.w / 2, a = Math.floor(TL / k), z = Math.floor(this.w - TR / k); /* repeat the clean background from both sides behind the hair */
        for (let n = 1; n * a < mid + this.w * .2; n++) { b.save(); b.beginPath(); b.rect(n * a - 1, 0, a + 1, this.h); b.clip(); if (n % 2) { b.translate(2 * Math.ceil(n / 2) * a, 0); b.scale(-1, 1); } else b.translate(n * a, 0); b.drawImage(this.photo, 0, 0); b.restore(); }
        const R = canvas(this.w, Math.ceil(py) + 2), q = R.getContext('2d'); q.translate(0, -py + 1);
        for (let n = 1; n * z < mid + this.w * .2; n++) { const x0 = this.w - (n + 1) * z; q.save(); q.beginPath(); q.rect(x0, 0, z + 1, this.h); q.clip(); if (n % 2) { q.translate(2 * (this.w - Math.ceil(n / 2) * z), 0); q.scale(-1, 1); } else q.translate(-n * z, 0); q.drawImage(this.photo, 0, 0); q.restore(); }
        q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'destination-in'; const gr = q.createLinearGradient(mid - this.w * .16, 0, mid + this.w * .16, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); q.fillStyle = gr; q.fillRect(0, 0, this.w, R.height); b.beginPath(); b.save(); b.beginPath(); b.rect(mid - this.w * .16, 0, this.w - z - mid + this.w * .16, this.h); b.clip(); b.drawImage(R, 0, py - 1); b.restore(); }
      b.restore(); } b.drawImage(sm0, 0, 0, this.w, this.h);
  }
  light() {
    const c = this._lc || (this._lc = canvas(48, 48)), x = c.getContext('2d', { willReadFrequently: true }), p = this.pts;
    x.drawImage(this.photo, 0, 0, 48, 48);
    const at = i => { const d = x.getImageData(clamp(p[i][0] / this.w * 48 | 0, 0, 47), clamp(p[i][1] / this.h * 48 | 0, 0, 47), 1, 1).data; return [d[0], d[1], d[2], (d[0] * .3 + d[1] * .59 + d[2] * .11) / 255]; };
    const l = (at(205)[3] + at(50)[3]) / 2, r = (at(425)[3] + at(280)[3]) / 2, d = x.getImageData(0, 0, 48, 48).data; let s = 0, cr = 0, cb = 0;
    for (let i = 0; i < d.length; i += 4) { s += d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11; cr += d[i]; cb += d[i + 2]; }
    s /= 255 * 48 * 48; this.sideL = clamp((r - l) * 7, -1, 1) || .3; if (Math.abs(this.sideL) < .25) this.sideL = .25 * (Math.sign(this.sideL) || 1);
    this.exp = clamp(.72 + .55 * s + .25 * Math.max(l, r), .75, 1.32); const q = clamp((cr / cb - 1) * .12, -.05, .07); this.warm = [1 + q, 1, 1 - q];
  }
  maskTexture() {
    const w = 256, h = this.live ? 256 : this.m.height, gl = this.gl, c = this._mt || (this._mt = canvas(w, h)); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }), keep = STYLES.find(s => s.id === this.opt.style).top;
    x.drawImage(this.m, 0, 0, w, h); const d = x.getImageData(0, 0, w, h), f = canvas(w, h).getContext('2d'); f.fillStyle = '#fff';
    f.save(); f.scale(w / this.w, h / this.h); this.oval(f, 1); f.restore(); f.fill(); const g = f.getImageData(0, 0, w, h).data, a = d.data;
    for (let i = 0; i < a.length; i += 4) { const hair = a[i], on = g[i + 3] / 255, o = keep ? Math.max(a[i + 1], hair) : a[i + 1] * (1 - sm(40, 160, hair)); a[i + 1] = mix(o, 255, on); a[i + 2] = on * 255; a[i + 3] = 255; }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, d);
  }

  /* ---------- growing the locs ---------- */
  hairline(az) { /* lowest root height (relative to the forehead point) for an angle around the head: 0 front, PI back */
    const T = [[0, .045], [.35, .035], [.62, -.01], [.9, -.10], [1.15, -.27], [1.45, -.40], [1.9, -.50], [2.5, -.70], [3.15, -.78]]; az = Math.abs(az);
    for (let i = 1; i < T.length; i++) if (az <= T[i][0]) return mix(T[i - 1][1], T[i][1], (az - T[i - 1][0]) / (T[i][0] - T[i - 1][0])); return -.78;
  }
  onSkull(l, off) { const { sk } = this.H, q = [l[0], l[1] - sk.y, l[2] - sk.z], n = Math.hypot(q[0] / (sk.rx + off), q[1] / (sk.ry + off), q[2] / (sk.rz + off)) || 1; return [q[0] / n, q[1] / n + sk.y, q[2] / n + sk.z]; }
  normal(l) { const { sk } = this.H; return V.norm([l[0] / sk.rx ** 2, (l[1] - sk.y) / sk.ry ** 2, (l[2] - sk.z) / sk.rz ** 2]); }
  grow() {
    const st = STYLES.find(s => s.id === this.opt.style), { sk, top } = this.H, g = rng(11), T = this.opt.thick, roots = [];
    this.st = st; const want = Math.round(st.n / Math.pow(T, 1.15)); let M = want * 2.2 | 0;
    for (let tr = 0; tr < 14; tr++) { /* even spacing over the scalp */
      roots.length = 0;
      for (let i = 0; i < M; i++) {
        const y = 1 - 2 * (i + .5) / M, a = i * 2.399963, r = Math.sqrt(1 - y * y), l = [Math.sin(a) * r * sk.rx, y * sk.ry + sk.y, Math.cos(a) * r * sk.rz + sk.z];
        const az = Math.atan2(l[0] / sk.rx, (l[2] - sk.z) / sk.rz), lim = st.top ? Math.max(this.hairline(az), Math.abs(az) < .7 ? -1 : .13) : this.hairline(az) + .015;
        if (l[1] - top > lim) roots.push(l);
      } if (Math.abs(roots.length - want) < 4) break; M = Math.round(M * want / Math.max(4, roots.length));
    }
    const G = st.gather ? (st.bun ? [0, sk.y + sk.ry * .93, sk.z + (st.gather === 'half' ? .0 : .12)] : [.0, sk.y + sk.ry * .9, sk.z - .3]) : null, NN = 18;
    this.strands = roots.map((r0, id) => {
      const s = g(), n = this.normal(r0), S = { s, r: st.r * T * mix(.86, 1.16, g()), pin: [], off: 0 }, part = st.part || 0, pd = r0[0] - part;
      const L = st.len * this.opt.length * mix(.88, 1.1, g()), up = (r0[1] - sk.y) / sk.ry, fr = (r0[2] - sk.z) / sk.rz;
      const gath = G && (st.gather === 'all' || (r0[1] > sk.y + sk.ry * .42 && fr > -.75));
      S.off = .02 + S.r + sm(-.3, 1, up) * .10 * (gath ? .3 : 1) + g() * .045; S.L = L; S.cuff = g() < .3 ? mix(.35, .8, g()) : -1; S.curl = st.curl || 0;
      S.back = fr < -.12 || (fr < .15 && g() < .35);
      if (gath) {
        const m = 9, end = G; for (let i = 0; i <= m; i++) { const t = i / m, p = [mix(r0[0], end[0], t), mix(r0[1], end[1], t), mix(r0[2], end[2], t)]; S.pin.push(this.onSkull(p, S.r * .6 + .03 * Math.sin(t * Math.PI) + t * t * .05)); }
        if (st.bun) { /* wound into a knot */
          const R = st.bun * (st.gather === 'half' ? .9 : 1), a0 = g() * TAU, tilt = g() * Math.PI, dr = g() < .5 ? 1 : -1, K = 22, cy = G[1] + R * .86, q = Math.pow(g(), .5);
          const ax = V.norm([Math.sin(tilt) * .8, .75, Math.cos(tilt * 2) * .7]), e1 = V.norm(V.cross(ax, [0, 0, 1])), e2 = V.cross(ax, e1), lat = (g() - .5) * 1.5;
          for (let i = 1; i <= K; i++) { const t = i / K, a = a0 + dr * t * TAU * .95, rr = R * mix(.6, 1, sm(0, .25, t)) * mix(.8, 1.02, q), cl = Math.cos(lat), sl = Math.sin(lat); let p = [0, 1, 2].map(j => (e1[j] * Math.cos(a) * cl + e2[j] * Math.sin(a) * cl + ax[j] * sl) * rr); S.pin.push([G[0] + p[0], cy + p[1] * .86, G[2] + p[2]]); }
          S.fixed = 1;
        } else { const a = g() * TAU, q = Math.sqrt(g()); S.pin.push([G[0] + Math.cos(a) * q * .1, G[1] + .10 + g() * .05, G[2] - .04 + Math.sin(a) * q * .1]); const o = Math.cos(a); S.dir = [o * .95, .1 + g() * .3, -.25 - g() * .3]; S.back = true; S.off += g() * .22; S.tail = 1; }
      } else {
        let d = [Math.sign(pd || 1) * mix(.8, 1, sm(0, .3, Math.abs(pd))), -.3, fr > .3 ? -.1 : -.25 * (st.sweep ? 1 : .4)];
        if (st.sweep && r0[0] < part) d[0] = -1; if (st.sweep && fr > 0) { d[1] += .35; }
        if (st.top) { d = [Math.sign(pd || 1) * (.3 + g() * .5), .25, .55 * (g() + .15)]; }
        d = V.mad(d, [g() - .5, g() - .5, g() - .5], .5 + (st.wild || 0) * .8); d = V.norm(V.mad(V.norm(d), n, (st.lift || .4) * mix(.7, 1.3, g()) * sm(-.2, .7, up)));
        const p1 = V.mad(r0, d, .055 + S.r * .5); S.pin.push(r0, (st.lift || .4) < .4 ? this.onSkull(p1, S.r * .8) : p1); S.dir = d;
      }
      if (!S.fixed) { S.k = NN; S.seg = L / NN; S.p = new Float32Array(NN * 3); S.q = new Float32Array(NN * 3); const w = this.toWorld(S.pin[S.pin.length - 1]), d = this.toWorld(S.dir); for (let i = 0; i < NN; i++) for (let j = 0; j < 3; j++) S.q[i * 3 + j] = S.p[i * 3 + j] = w[j] + d[j] * S.seg * (i + 1); }
      return S;
    });
    this.settle(170);
  }
  settle(n) { const w = this.wind; this.wind = 0; this.gr = .006; for (let i = 0; i < n; i++) this.step(i < n * .7 ? .9 : .8); this.wind = w; this.gr = .006; }
  nudge(f) { for (const S of this.strands) if (!S.fixed) for (let i = 0; i < S.k; i++) { S.q[i * 3] -= f * (i / S.k) * (.7 + S.s * .6);  } }
  step(damp = .9) {
    const { sk } = this.H, { R, U, F } = this.H, cy = this.chinW, wild = this.st.wild || 0, face = !this.st.top; this.time += .016;
    const W = this.wind, tm = this.time;
    for (const S of this.strands) {
      if (S.fixed) continue; const p = S.p, q = S.q, k = S.k, m = S.pin.length, r1 = this.toWorld(S.pin[m - 1]), r0 = this.toWorld(S.pin[m - 2]), off = S.off;
      for (let i = 0; i < k; i++) { const j = i * 3; for (let a = 0; a < 3; a++) { const v = clamp((p[j + a] - q[j + a]) * damp, -.06, .06); q[j + a] = p[j + a]; p[j + a] += v; } p[j + 1] -= this.gr; if (W) p[j] += W * Math.sin(tm * 1.7 + S.s * 5 + i * .16) * .00016 * i; }
      for (let it = 0; it < 3; it++) {
        let ax = r0[0], ay = r0[1], az = r0[2], bx = r1[0], by = r1[1], bz = r1[2];
        for (let i = 0; i < k; i++) {
          const j = i * 3; let x = p[j], y = p[j + 1], z = p[j + 2];
          let dx = bx - ax, dy = by - ay, dz = bz - az, l = Math.hypot(dx, dy, dz) || 1; const sf = (i < 2 ? .22 : i < 4 ? .06 : .006 + wild * .02) / (1 + it), g = S.seg / l;
          x += (bx + dx * g - x) * sf; y += (by + dy * g - y) * sf; z += (bz + dz * g - z) * sf;
          /* head */
          let lx = x * R[0] + y * R[1] + z * R[2], ly = x * U[0] + y * U[1] + z * U[2], lz = x * F[0] + y * F[1] + z * F[2], ch = 0;
          const of = off * (i < 5 ? .25 + i * .15 : 1), rx = sk.rx + of, ry = sk.ry + of, rz = sk.rz + of; let ex = lx / rx, ey = (ly - sk.y) / ry, ez = (lz - sk.z) / rz, e = Math.sqrt(ex * ex + ey * ey + ez * ez);
          if (e < 1) { const f = 1 / Math.max(e, .05); lx *= f; ly = (ly - sk.y) * f + sk.y; lz = (lz - sk.z) * f + sk.z; ch = 1; }
          /* keep the face clear */
          if (face && ly < this.H.top + .06 && lz > .02 && !S.tail && ly > this.H.chin - .5) { const lim = sm(this.H.top + .06, this.H.top - .2, ly) * (.50 + off * .35 - (ly < this.H.chin + .3 ? .1 * sm(.3, -.2, ly - this.H.chin) : 0)) , sd = S.side || (S.side = Math.sign(S.pin[0][0] - (this.st.part || 0)) || 1); if (lx * sd < lim) { lx += (sd * lim - lx) * .35; ch = 1; } }
          if (S.tail) { const zl = -.34 - S.s * .25; if (lz > zl && ly < sk.y + .8) { lz += (zl - lz) * .5; ch = 1; } }
          if (ch) { x = R[0] * lx + U[0] * ly + F[0] * lz; y = R[1] * lx + U[1] * ly + F[1] * lz; z = R[2] * lx + U[2] * ly + F[2] * lz; }
          /* neck and shoulders */
          if (y < cy + .1) { const nr = .37 + off * .6, d = Math.hypot(x, z + .15); if (y > cy - .5 && d < nr) { const f = nr / Math.max(d, .05); x *= f; z = (z + .15) * f - .15; }
            const sh = cy - .30 - .32 * sm(.3, 1.5, Math.abs(x)); if (y < sh) { if (S.back) { if (z > -.5 - off) z += (-.5 - off - z) * .3; } else { const zf = .16 + off * .8 + .12 * sm(0, .8, sh - y); if (z < zf) z += (zf - z) * .3; } } }
          dx = x - bx; dy = y - by; dz = z - bz; l = Math.hypot(dx, dy, dz) || 1e-4; const f = S.seg / l; x = bx + dx * f; y = by + dy * f; z = bz + dz * f;
          p[j] = x; p[j + 1] = y; p[j + 2] = z; ax = bx; ay = by; az = bz; bx = x; by = y; bz = z;
        }
      }
    }
  }

  /* ---------- drawing ---------- */
  build() {
    if (!this.VB) { this.VB = new Float32Array(3e6); this.IB = new Uint32Array(1.2e6); } const VB = this.VB, IB = this.IB; let nv = 0, vo = 0, io = 0; const is = { push(a, b, c, d, e, f) { if (io + 6 > IB.length) return; IB[io++] = a; IB[io++] = b; IB[io++] = c; IB[io++] = d; IB[io++] = e; IB[io++] = f; } }; const { sk, top } = this.H, st = this.st;
    const put = (x, y, z, a, b, c, d, e, f, g, h) => { if (vo + 11 > VB.length) return nv - 1; VB[vo++] = x; VB[vo++] = y; VB[vo++] = z; VB[vo++] = a; VB[vo++] = b; VB[vo++] = c; VB[vo++] = d; VB[vo++] = e; VB[vo++] = f; VB[vo++] = g; VB[vo++] = h; return nv++; };
    /* scalp under the roots */
    const A = 56, B = 30, row = []; for (let j = 0; j <= B; j++) for (let i = 0; i <= A; i++) {
      const az = i / A * TAU - Math.PI, ph = j / B * 2.25, l = [Math.sin(az) * Math.sin(ph) * (sk.rx + .012), Math.cos(ph) * (sk.ry + .012) + sk.y, Math.cos(az) * Math.sin(ph) * (sk.rz + .012) + sk.z], w = this.toWorld(l), n = this.toWorld(this.normal(l));
      const lim = st.top ? Math.max(this.hairline(az), Math.abs(az) < .7 ? -1 : .10) : this.hairline(az); row.push(put(w[0], w[1], w[2], az * .5, ph, 0, 2, clamp((l[1] - top - lim) / .07 + .15, 0, 1), n[0], n[1], n[2]));
    }
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const o = j * (A + 1) + i; is.push(row[o], row[o + 1], row[o + A + 1], row[o + 1], row[o + A + 2], row[o + A + 1]); }
    const list = this.strands.map(S => {
      const c = S.pin.map(l => this.toWorld(l)); if (!S.fixed) for (let i = 0; i < S.k; i++) c.push([S.p[i * 3], S.p[i * 3 + 1], S.p[i * 3 + 2]]);
      let z = 0; for (const q of c) z += q[2]; return [z / c.length, S, c];
    }).sort((a, b) => a[0] - b[0]);
    const SUB = this.strands.length > 180 || this.live ? 2 : this.fast ? 3 : 4;
    for (const [, S, c] of list) {
      const P = [], n = c.length; for (let i = 0; i < n - 1; i++) { const a = c[Math.max(0, i - 1)], b = c[i], d = c[i + 1], e = c[Math.min(n - 1, i + 2)]; for (let k = 0; k < SUB; k++) { const t = k / SUB, t2 = t * t, t3 = t2 * t; P.push([0, 1, 2].map(j => .5 * (2 * b[j] + (d[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * d[j] - e[j]) * t2 + (3 * b[j] - a[j] - 3 * d[j] + e[j]) * t3))); } } P.push(c[n - 1]);
      const m = P.length - 1; let len = 0; const D = [0]; for (let i = 1; i <= m; i++) { len += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]); D.push(len); }
      if (S.curl) for (let i = 0; i <= m; i++) { const t = D[i] / len, a = sm(.45, .75, t) * .062, w = D[i] * 21 + S.s * 9; P[i] = [P[i][0] + Math.cos(w) * a, P[i][1] + Math.sin(w) * a * .35, P[i][2] + Math.sin(w) * a]; }
      const Nx = [], Ny = []; for (let i = 0; i <= m; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(m, i + 1)], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy); if (l > S.r * .12) { Nx.push(-dy / l); Ny.push(dx / l); } else { Nx.push(i ? Nx[i - 1] : 1); Ny.push(i ? Ny[i - 1] : 0); } }
      for (let i = 1; i <= m; i++) { if (Nx[i] * Nx[i - 1] + Ny[i] * Ny[i - 1] < -.2) { Nx[i] *= -1; Ny[i] *= -1; } const x = Nx[i] * .6 + Nx[i - 1] * .4, y = Ny[i] * .6 + Ny[i - 1] * .4, l = Math.hypot(x, y) || 1; Nx[i] = x / l; Ny[i] = y / l; }
      const cuffs = this.opt.cuffs && S.cuff > 0 && !S.fixed;
      for (const kind of [1, 0]) {
        let pa = -1, pb; for (let i = 0; i <= m; i++) {
          const t = D[i] / len, end = 1 - Math.pow(Math.max(0, (t - .93) / .07), 2.2) * .72, bump = 1 + .13 * Math.sin(D[i] / S.r * .42 + S.s * 40) + .08 * Math.sin(D[i] / S.r * 1.03 + S.s * 80); let r = S.r * mix(1.02, .78, t) * end * bump * mix(.72, 1, sm(0, .05, t)); const cu = cuffs && Math.abs(D[i] - S.cuff * len) < S.r * 1.1; if (cu) r = S.r * 1.12; const w = kind ? r * 2.1 : r, o = kind ? -.01 * this.sideL : 0, oy = kind ? -.014 : 0, x = P[i][0], y = P[i][1], z = P[i][2], v = D[i] / S.r;
          const a = put(x - Nx[i] * w + o, y - Ny[i] * w + oy, z, -1, v, S.s, kind, t, r, cu ? 1 : 0, 0), b = put(x + Nx[i] * w + o, y + Ny[i] * w + oy, z, 1, v, S.s, kind, t, r, cu ? 1 : 0, 0);
          if (pa >= 0) is.push(pa, pb, a, pb, b, a); pa = a; pb = b;
        }
      }
      if (!this.live && S.r > .024) { const g = rng(S.s * 1e6 | 0); for (let h = 0; h < 7; h++) { /* loose little hairs */
        const i = 1 + (g() * (m - 2) | 0), sd = g() < .5 ? -1 : 1, L = S.r * mix(.5, 1.5, g()), t = D[i] / len, bx = P[i][0] + Nx[i] * S.r * .75 * sd, by = P[i][1] + Ny[i] * S.r * .75 * sd, ang = Math.atan2(Ny[i] * sd, Nx[i] * sd) + (g() - .5) * 1.8, w = .0032; let pa = -1, pb; for (let k = 0; k <= 4; k++) { const f = k / 4, an = ang + f * (g() - .3) * 1.4, x = bx + Math.cos(an) * L * f, y = by + Math.sin(an) * L * f, a = put(x - Math.sin(an) * w, y + Math.cos(an) * w, P[i][2] + S.r * .6, -.6 - f * .4, 0, 0, 3, t, 0, 0, 0), b = put(x + Math.sin(an) * w, y - Math.cos(an) * w, P[i][2] + S.r * .6, .6 + f * .4, 0, 0, 3, t, 0, 0, 0); if (pa >= 0) is.push(pa, pb, a, pb, b, a); pa = a; pb = b; } } }
    }
    return [VB.subarray(0, vo), IB.subarray(0, io)];
  }
  draw(bare) {
    const c = this.ctx, gl = this.gl, u = this.u, o = this.opt;
    if (bare) { c.drawImage(this.photo, 0, 0, this.w, this.h); return; }
    const [vs, is] = this.build();
    gl.bufferData(gl.ARRAY_BUFFER, vs, gl.DYNAMIC_DRAW); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, is, gl.DYNAMIC_DRAW);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const v = this.view; gl.uniform4f(u.view, v[0], v[1], v[2], v[3]); gl.uniform1i(u.mask, 0);
    gl.uniform3fv(u.root, rgb(o.colour)); gl.uniform3fv(u.tip, rgb(o.tips || o.colour)); gl.uniform1f(u.tipMix, o.tips ? 1 : 0);
    gl.uniform1f(u.expo, this.exp); gl.uniform1f(u.side, this.sideL); gl.uniform1f(u.faceZ, .12); gl.uniform3fv(u.warm, this.warm);
    gl.drawElements(gl.TRIANGLES, is.length, gl.UNSIGNED_INT, 0);
    c.globalAlpha = 1; c.drawImage(this.base, 0, 0, this.w, this.h);
    /* soft shadow of the locs on skin and clothes */
    const s = this.shadow, x = s.getContext('2d'); x.globalCompositeOperation = 'source-over'; x.clearRect(0, 0, s.width, s.height); x.imageSmoothingQuality = 'high'; x.drawImage(this.glc, 0, 0, s.width, s.height); x.globalCompositeOperation = 'source-in'; x.fillStyle = '#0a0302'; x.fillRect(0, 0, s.width, s.height);
    c.globalAlpha = .42; c.imageSmoothingQuality = 'high'; c.drawImage(s, -this.sideL * this.H.W * .025, this.H.W * .045, this.w, this.h); c.globalAlpha = 1;
    c.drawImage(this.glc, 0, 0, this.w, this.h);
  }
  set(o, regrow) { const s0 = this.opt.style; Object.assign(this.opt, o); if (this.H) { if (o.style && o.style !== s0) this.maskTexture(); if (regrow || o.style || o.length || o.thick) this.grow(); } }
}
