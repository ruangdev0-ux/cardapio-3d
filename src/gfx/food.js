// Modelos 3D dos pratos. Pratos vistos por cima: largura 1 (vira o diâmetro pela escala) e altura em cm.
// Hambúrguer e açaí: modelados em cm no tamanho "base" do cardápio.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, shp } from '../data.js';
import { Q } from './core.js';

const { MathUtils: M } = THREE;
const pending = [];
export const ready = () => Promise.all(pending);
const memo = new Map();
const once = (k, f) => memo.has(k) ? memo.get(k) : (memo.set(k, f()), memo.get(k));

// ---------- ruído ----------
function noise2(seed) {
  const r = rng(seed), p = new Uint8Array(512);
  for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const g = (h, x, y) => { switch (h & 7) { case 0: return x + y; case 1: return x - y; case 2: return -x + y; case 3: return -x - y; case 4: return x; case 5: return -x; case 6: return y; default: return -y; } };
  const f = t => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const X = Math.floor(x), Y = Math.floor(y); x -= X; y -= Y;
    const xi = X & 255, yi = Y & 255, u = f(x), v = f(y), a = p[xi] + yi, b = p[xi + 1] + yi;
    return M.lerp(M.lerp(g(p[a], x, y), g(p[b], x - 1, y), u), M.lerp(g(p[a + 1], x, y - 1), g(p[b + 1], x - 1, y - 1), u), v) * .9;
  };
}
const N1 = noise2(7), N2 = noise2(21);
const fbm = (n, x, y, o = 4) => { let s = 0, a = .5, f = 1; for (let i = 0; i < o; i++) { s += a * n(x * f, y * f); f *= 2.03; a *= .5; } return s; };
// ruído que fecha a volta (para texturas que envolvem um objeto redondo)
const fbmWrap = (n, u, v, k, o) => M.lerp(fbm(n, u * k, v, o), fbm(n, (u - 1) * k, v, o), u);

// ---------- texturas ----------
function cv(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.userData.mimeType = 'image/jpeg'; return t;
}
function paint(w, h, fn) { // fn(u, v) -> [r,g,b] 0..255 (v = 1 no topo da textura)
  const c = cv(w, h), x = c.getContext('2d'), d = x.createImageData(w, h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const o = (j * w + i) * 4, k = fn(i / (w - 1), 1 - j / (h - 1));
    d.data[o] = k[0]; d.data[o + 1] = k[1]; d.data[o + 2] = k[2]; d.data[o + 3] = 255;
  }
  x.putImageData(d, 0, 0); return c;
}
function normalFrom(hf, w, h, k) { // hf(u,v) -> altura; devolve mapa de normais
  const H = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) H[j * w + i] = hf(i / (w - 1), 1 - j / (h - 1));
  return normalFromArr(H, w, h, k);
}
function normalFromArr(H, w, h, k) {
  const c = cv(w, h), x = c.getContext('2d'), d = x.createImageData(w, h), at = (i, j) => H[Math.min(h - 1, Math.max(0, j)) * w + ((i + w) % w)];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const dx = (at(i + 1, j) - at(i - 1, j)) * k, dy = -(at(i, j + 1) - at(i, j - 1)) * k, l = Math.hypot(dx, dy, 1), o = (j * w + i) * 4;
    d.data[o] = (-dx / l * .5 + .5) * 255; d.data[o + 1] = (-dy / l * .5 + .5) * 255; d.data[o + 2] = (1 / l * .5 + .5) * 255; d.data[o + 3] = 255;
  }
  x.putImageData(d, 0, 0); return tex(c, false);
}
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hex = h => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const sm = (a, b, x) => { const t = M.clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- fotos → cor, relevo, normais e brilho ----------
export function photoMaps(src, mode) {
  return once('ph:' + src + mode, () => {
    const N = 160, o = { N, h: new Float32Array(N * N).fill(.5), cb: [] };
    o.map = new THREE.Texture(); o.map.colorSpace = THREE.SRGBColorSpace; o.map.anisotropy = 8; o.map.userData.mimeType = 'image/jpeg';
    // texturas já no tamanho final (trocar o tamanho depois de enviadas à GPU deixa a textura preta)
    const nc = cv(512), rc = cv(512); { const x = nc.getContext('2d'); x.fillStyle = '#8080ff'; x.fillRect(0, 0, 512, 512); const y = rc.getContext('2d'); y.fillStyle = '#ffb3ff'; y.fillRect(0, 0, 512, 512); }
    o.normalMap = tex(nc, false); o.roughnessMap = tex(rc, false); o.nc = nc; o.rc = rc;
    o.ready = new Promise(res => {
      const im = new Image();
      im.onload = () => { o.map.image = im; o.map.needsUpdate = true; compute(o, im, mode); o.cb.forEach(f => f()); res(); };
      im.onerror = res; im.src = src;
    });
    pending.push(o.ready);
    return o;
  });
}
function lumSat(im, n) {
  const c = cv(n), x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, n, n);
  const d = x.getImageData(0, 0, n, n).data, L = new Float32Array(n * n), S = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) {
    const r = d[i * 4] / 255, g = d[i * 4 + 1] / 255, b = d[i * 4 + 2] / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    L[i] = .299 * r + .587 * g + .114 * b; S[i] = mx > 0 ? (mx - mn) / mx : 0;
  }
  return { L, S };
}
function blur(A, n, r) {
  const B = new Float32Array(A.length);
  for (let pass = 0; pass < 2; pass++) {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const ii = i + k; if (ii >= 0 && ii < n) { s += A[j * n + ii]; c++; } } B[j * n + i] = s / c; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -r; k <= r; k++) { const jj = j + k; if (jj >= 0 && jj < n) { s += B[jj * n + i]; c++; } } A[j * n + i] = s / c; }
  }
  return A;
}
function normalize(A) {
  const s = Float32Array.from(A).sort(), lo = s[Math.floor(s.length * .03)], hi = s[Math.floor(s.length * .97)];
  for (let i = 0; i < A.length; i++) A[i] = M.clamp((A[i] - lo) / (hi - lo || 1), 0, 1);
  return A;
}
function compute(o, im, mode) {
  const n = o.N, { L, S } = lumSat(im, n), H = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) H[i] = mode == 'pile' ? L[i] * .85 + S[i] * .15 : mode == 'pizza' ? L[i] * .55 + S[i] * .45 : L[i] * .7 + S[i] * .3;
  o.h.set(normalize(blur(H, n, mode == 'pile' ? 2 : 1)));
  if (mode == 'pile') for (let i = 0; i < n * n; i++) o.h[i] = Math.pow(o.h[i], .8);
  // detalhe fino (normais) e brilho em resolução maior
  const m = 512, D = lumSat(im, m), Hd = blur(Float32Array.from(D.L), m, 1);
  const nm = normalFromArr(Hd, m, m, mode == 'pile' ? 7 : 5);
  o.nc.getContext('2d').drawImage(nm.image, 0, 0); o.normalMap.needsUpdate = true; nm.dispose();
  const x = o.rc.getContext('2d'), d = x.createImageData(m, m);
  for (let i = 0; i < m * m; i++) {
    const l = D.L[i], s = D.S[i], r = M.clamp(.9 - .45 * sm(.5, .95, l) * Math.min(1, s * 1.6), .38, .94) * 255;
    d.data[i * 4] = 255; d.data[i * 4 + 1] = r; d.data[i * 4 + 2] = 255; d.data[i * 4 + 3] = 255;
  }
  x.putImageData(d, 0, 0); o.roughnessMap.needsUpdate = true;
}
function sampleH(o, u, v) {
  const n = o.N, x = M.clamp(u, 0, 1) * (n - 1), y = (1 - M.clamp(v, 0, 1)) * (n - 1), i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const a = o.h[j * n + i], b = o.h[j * n + Math.min(n - 1, i + 1)], c = o.h[Math.min(n - 1, j + 1) * n + i], d = o.h[Math.min(n - 1, j + 1) * n + Math.min(n - 1, i + 1)];
  return M.lerp(M.lerp(a, b, fx), M.lerp(c, d, fx), fy);
}
// as fotos já trazem a luz de quando foram tiradas: um pouco mais de brilho compensa a luz da cena
const photoMat = (o, extra) => new THREE.MeshPhysicalMaterial(Object.assign({ color: new THREE.Color(1.14, 1.14, 1.14), map: o.map, normalMap: o.normalMap, normalScale: new THREE.Vector2(1.1, 1.1), roughnessMap: o.roughnessMap, roughness: 1, metalness: 0 }, extra || {}));

// superfície redonda com relevo (raio R no plano XZ)
function reliefDisc(o, { R = .5, rings = 60, segs = 150, uvs = 1, height }) {
  rings = Math.max(16, Math.round(rings * Q.seg)); segs = Math.max(48, Math.round(segs * Q.seg));
  const pos = [], uv = [], idx = [], meta = [];
  pos.push(0, 0, 0); uv.push(.5, .5); meta.push(0, .5, .5);
  for (let i = 1; i <= rings; i++) for (let j = 0; j < segs; j++) {
    const t = i / rings, a = j / segs * Math.PI * 2, x = Math.cos(a) * R * t, z = Math.sin(a) * R * t, u = .5 + Math.cos(a) * t * .5 * uvs, v = .5 + Math.sin(a) * t * .5 * uvs;
    pos.push(x, 0, z); uv.push(u, 1 - v); meta.push(t, u, 1 - v);
  }
  for (let j = 0; j < segs; j++) idx.push(0, 1 + (j + 1) % segs, 1 + j);
  for (let i = 1; i < rings; i++) for (let j = 0; j < segs; j++) {
    const a = 1 + (i - 1) * segs + j, b = 1 + (i - 1) * segs + (j + 1) % segs, c = 1 + i * segs + j, d = 1 + i * segs + (j + 1) % segs;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const apply = () => { const p = g.attributes.position; for (let k = 0; k < p.count; k++) p.setY(k, height(meta[k * 3], sampleH(o, meta[k * 3 + 1], meta[k * 3 + 2]))); p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox(); };
  apply(); o.cb.push(apply);
  return g;
}
// superfície retangular com relevo (1 × 1 no plano XZ)
function reliefRect(o, { W = 1, D = 1, nx = 120, nz = 120, inset = 0, height }) {
  nx = Math.round(nx * Q.seg); nz = Math.round(nz * Q.seg);
  const g = new THREE.PlaneGeometry(W, D, nx, nz).rotateX(-Math.PI / 2), uv = g.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, inset + uv.getX(k) * (1 - 2 * inset), inset + uv.getY(k) * (1 - 2 * inset));
  const apply = () => {
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) { const u = (p.getX(k) / W + .5), w = (.5 - p.getZ(k) / D); p.setY(k, height(u, w, sampleH(o, uv.getX(k), uv.getY(k)))); }
    p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox();
  };
  apply(); o.cb.push(apply);
  return g;
}
function lathe(pts, segs, smooth = 0) {
  let P = pts.map(p => new THREE.Vector2(p[0], p[1]));
  if (smooth) { const c = new THREE.SplineCurve(P); P = c.getSpacedPoints(smooth); }
  return new THREE.LatheGeometry(P, Math.max(24, Math.round(segs * Q.seg)));
}
const phys = o => new THREE.MeshPhysicalMaterial(o);
function shadowAll(g) { g.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return g; }

// ---------- materiais procedurais ----------
const crustTex = () => once('crust', () => tex(paint(256, 256, (u, v) => { const n = fbm(N1, u * 9, v * 9, 4); return mix(hex(0xb5722f), hex(0xe2ad62), M.clamp(.55 + n * 1.1, 0, 1)).map((c, i) => c * (n < -.32 ? .55 : 1)); })));
const kraft = () => once('kraft', () => { const t = tex(paint(256, 256, (u, v) => { const n = fbm(N2, u * 3, v * 60, 3) * .5 + fbm(N1, u * 40, v * 40, 2) * .3; return mix(hex(0xb48c5e), hex(0xd6b487), M.clamp(.5 + n, 0, 1)); })); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; });
const crinkle = () => once('crinkle', () => { const t = normalFrom((u, v) => fbm(N1, u * 14, v * 14, 4) * .7 + Math.sin(u * 140 + fbm(N2, u * 4, v * 4) * 6) * .04, 256, 256, 9); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; });

// ---------- pratos ----------
function pizza(it) {
  const o = photoMaps(it.f, 'pizza'), g = new THREE.Group();
  const h = (t, s) => { const crust = t < .82 ? 0 : 1.05 * Math.pow(Math.sin(M.clamp((t - .82) / .18, 0, 1) * Math.PI * .9), .8); return .85 + crust + s * .5 * (1 - sm(.92, 1, t)) - (t > .985 ? (t - .985) * 30 : 0); };
  g.add(new THREE.Mesh(reliefDisc(o, { rings: 70, segs: 180, height: h }), photoMat(o, { clearcoat: .18, clearcoatRoughness: .5, sheen: .25, sheenColor: 0xffd9a0, sheenRoughness: .7 })));
  const cm = phys({ map: crustTex(), roughness: .85, sheen: .3, sheenColor: 0xffe0b0 });
  const sk = new THREE.Mesh(new THREE.CylinderGeometry(.5, .49, .55, 96, 1, true), cm); sk.position.y = .275; g.add(sk);
  const bt = new THREE.Mesh(new THREE.CircleGeometry(.49, 96).rotateX(Math.PI / 2), cm); bt.position.y = .002; g.add(bt);
  return g;
}
function bowlFries(it) {
  const o = photoMaps(it.f, 'pile'), g = new THREE.Group();
  const cer = phys({ color: 0xf2eee7, roughness: .16, clearcoat: 1, clearcoatRoughness: .06, sheen: .2 });
  g.add(new THREE.Mesh(lathe([[0, .2], [.3, .2], [.33, 0], [.37, 0], [.39, .35], [.45, 2.0], [.49, 4.5], [.5, 5.55], [.497, 5.95], [.485, 6.02], [.472, 5.7], [.44, 4.4], [.38, 2.3], [.31, 1.2], [0, 1.0]], 128), cer));
  g.add(new THREE.Mesh(reliefDisc(o, { R: .47, uvs: .84, height: (t, s) => 4.3 + 2.3 * (1 - t * t) + s * 1.5 * (1 - sm(.9, 1, t)) - sm(.93, 1, t) * .9 }), photoMat(o, { clearcoat: .08, clearcoatRoughness: .5, sheen: .35, sheenColor: 0xfff0c0, sheenRoughness: .6 })));
  return g;
}
function sushiRound(it) {
  const o = photoMaps(it.f, 'pile'), g = new THREE.Group();
  g.add(new THREE.Mesh(lathe([[0, 0], [.4, 0], [.44, .12], [.48, .55], [.5, 1.1], [.5, 1.25], [.49, 1.32], [.465, .95], [.43, .65], [0, .6]], 128), phys({ color: 0x18191e, roughness: .2, clearcoat: 1, clearcoatRoughness: .05, metalness: .1 })));
  g.add(new THREE.Mesh(reliefDisc(o, { R: .458, uvs: .9, height: (t, s) => .62 + s * 2.1 * (1 - sm(.88, 1, t)) }), photoMat(o, { clearcoat: .5, clearcoatRoughness: .25, sheen: .2 })));
  return g;
}
function sushiBox(it) {
  const o = photoMaps(it.f, 'pile'), g = new THREE.Group(), km = phys({ map: kraft(), roughness: .92, side: THREE.DoubleSide });
  const s = new THREE.Shape(); s.moveTo(-.5, -.5); s.lineTo(.5, -.5); s.lineTo(.5, .5); s.lineTo(-.5, .5); s.closePath();
  const hl = new THREE.Path(); hl.moveTo(-.48, -.47); hl.lineTo(-.48, .47); hl.lineTo(.48, .47); hl.lineTo(.48, -.47); hl.closePath(); s.holes.push(hl);
  const w = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 4, bevelEnabled: false }).rotateX(-Math.PI / 2), km); g.add(w);
  const b = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), km); b.position.y = .05; g.add(b);
  g.add(new THREE.Mesh(reliefRect(o, { W: .96, D: .94, inset: .035, height: (u, v, s) => { const e = Math.min(u, v, 1 - u, 1 - v); return .3 + s * 2.3 * sm(.0, .07, e); } }), photoMat(o, { clearcoat: .45, clearcoatRoughness: .3 })));
  return g;
}
function rrLoop(w, d, r, n) { // contorno de retângulo arredondado (sentido anti-horário)
  const pts = [], cs = [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, 1], [-w / 2 + r, -d / 2 + r, 2], [w / 2 - r, -d / 2 + r, 3]];
  for (const [cx, cz, q] of cs) for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; pts.push([cx + Math.cos(a) * r, cz + Math.sin(a) * r]); }
  return pts;
}
function marmita(it) {
  const o = photoMaps(it.f, 'food'), g = new THREE.Group();
  const k = 1 / 1.046, loops = [[0, .86 * k, .1], [4.15, .985 * k, .12], [4.42, k, .125], [4.52, 1.03 * k, .13], [4.36, 1, .135]];
  const P = [], idx = []; let n = 0;
  loops.forEach(([y, s, r]) => { const L = rrLoop(s, s, r * s, 8); n = L.length; L.forEach(([x, z]) => P.push(x, y, z)); });
  for (let k = 0; k < loops.length - 1; k++) for (let i = 0; i < n; i++) { const a = k * n + i, b = k * n + (i + 1) % n, c = a + n, d = b + n; idx.push(a, c, b, b, c, d); }
  const wall = new THREE.BufferGeometry(); wall.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); wall.setIndex(idx); wall.computeVertexNormals();
  const uvw = []; for (let k = 0; k < P.length / 3; k++) uvw.push(P[k * 3] * 4, P[k * 3 + 1] / 4.5 * 3); wall.setAttribute('uv', new THREE.Float32BufferAttribute(uvw, 2));
  const al = phys({ color: 0xdfe3e7, metalness: 1, roughness: .3, normalMap: crinkle(), normalScale: new THREE.Vector2(.35, .35), side: THREE.DoubleSide });
  g.add(new THREE.Mesh(wall, al));
  const sh = new THREE.Shape(rrLoop(.86 * k, .86 * k, .086, 8).map(([x, z]) => new THREE.Vector2(x, -z)));
  const bot = new THREE.Mesh(new THREE.ShapeGeometry(sh).rotateX(-Math.PI / 2), al); g.add(bot);
  g.add(new THREE.Mesh(reliefRect(o, { W: .935 * k, D: .935 * k, height: (u, v, s) => { const e = Math.min(u, v, 1 - u, 1 - v), dome = (1 - (2 * u - 1) ** 2) * (1 - (2 * v - 1) ** 2); return 3.35 + dome * .9 + s * 1.1 * sm(0, .08, e) - (1 - sm(0, .05, e)) * .3; } }), photoMat(o, { clearcoat: .2, clearcoatRoughness: .4 })));
  return g;
}
function acai(it) {
  const o = photoMaps(it.f, 'food'), g = new THREE.Group();
  const cupMat = Q.transmission ? phys({ color: 0xffffff, transmission: 1, roughness: .06, thickness: .15, ior: 1.45, side: THREE.DoubleSide, clearcoat: 1 }) : phys({ color: 0xffffff, transparent: true, opacity: .22, roughness: .05, side: THREE.DoubleSide, depthWrite: false, clearcoat: 1 });
  g.add(new THREE.Mesh(lathe([[3.25, 0], [3.3, .08], [4.5, 10.85], [4.62, 10.92], [4.64, 11.0], [4.5, 11.0]], 96), cupMat));
  const r = y => 3.16 + 1.25 * y / 10.8;
  const purple = phys({ color: 0x3d0f40, roughness: .32, clearcoat: .6, clearcoatRoughness: .3, normalMap: crinkle(), normalScale: new THREE.Vector2(.15, .15) });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r(9.3), r(.12), 9.18, 72), purple); body.position.y = .12 + 9.18 / 2; g.add(body);
  const cream = new THREE.Mesh(new THREE.CylinderGeometry(r(5.5) + .02, r(4.6) + .02, .9, 72, 1, true), phys({ color: 0xf2e7d3, roughness: .45, sheen: .3 })); cream.position.y = 5.05; g.add(cream);
  const top = new THREE.Mesh(reliefDisc(o, { R: r(9.3) + .01, uvs: .82, rings: 40, segs: 120, height: (t, s) => 9.3 + 1.0 * (1 - t * t) + s * .8 * (1 - sm(.85, 1, t)) }), photoMat(o, { clearcoat: .4, clearcoatRoughness: .3 }));
  g.add(top);
  return g;
}

// ---------- hambúrguer em camadas (cm, tamanho Médio: Ø 12 × 8,5) ----------
function bunTex(kind, brioche) {
  return once('bun' + kind + brioche, () => {
    const top = brioche ? [hex(0xd9822e), hex(0xa04a12)] : [hex(0xc9772c), hex(0x8e4614)];
    const c = paint(512, 256, (u, v) => {
      const n = fbmWrap(N1, u, v * 6, 12, 4), sp = fbmWrap(N2, u, v * 30, 60, 2);
      let col;
      if (kind == 'top') col = v < .06 ? hex(0xe7caa0) : v < .24 ? mix(hex(0xe9b26a), top[0], sm(.06, .24, v)) : mix(top[0], top[1], sm(.3, 1, v));
      else col = v < .2 ? mix(top[1], top[0], sm(0, .2, v)) : v < .78 ? mix(top[0], hex(0xdc9a4e), sm(.25, .75, v)) : mix(hex(0xd99b55), hex(0xc58440), sm(.8, 1, v) * (.5 + n));
      const k = 1 + n * .22 + (sp > .38 ? -.18 : 0);
      return col.map(c => M.clamp(c * k, 0, 255));
    });
    return tex(c);
  });
}
const bunNormal = () => once('bunN', () => normalFrom((u, v) => fbmWrap(N2, u, v * 8, 16, 4) * .6 + fbmWrap(N1, u, v * 40, 70, 2) * .25, 512, 256, 6));
function displaceLathe(g, amt, freq, seed) {
  const p = g.attributes.position, nrm = g.attributes.normal, n = seed ? N2 : N1;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), r = Math.hypot(x, z);
    if (r < .05) continue;
    const d = (fbm(n, Math.cos(a) * freq + 5, Math.sin(a) * freq + y * .9, 3)) * amt;
    p.setXYZ(i, x + nrm.getX(i) * d, y + nrm.getY(i) * d, z + nrm.getZ(i) * d);
  }
  g.computeVertexNormals(); return g;
}
function burger(it, exportMode) {
  const br = it.v == 'brioche', g = new THREE.Group(), r = rng(br ? 11 : 4), layers = [];
  const L = (name, label, y, ...meshes) => { const l = new THREE.Group(); l.name = name; l.userData = { y0: y, label }; l.position.y = y; meshes.forEach(m => l.add(m)); g.add(l); layers.push(l); return l; };
  const bunMat = kind => phys({ map: bunTex(kind, br), normalMap: bunNormal(), normalScale: new THREE.Vector2(.45, .45), roughness: br ? .34 : .46, clearcoat: br ? .75 : .35, clearcoatRoughness: br ? .22 : .4, sheen: .55, sheenColor: 0xffd7a0, sheenRoughness: .6 });
  // pão de baixo
  const bb = displaceLathe(lathe([[0, 0], [5.55, 0], [5.92, .25], [6.05, .8], [5.97, 1.4], [5.75, 1.74], [5.3, 1.82], [0, 1.82]], 128, 28), .05, 3);
  L('bunB', br ? 'Pão brioche selado' : 'Pão selado', 0, new THREE.Mesh(bb, bunMat('bot')));
  // carne
  const pg = lathe([[0, 0], [5.8, 0], [6.12, .3], [6.24, 1.0], [6.12, 1.72], [5.75, 2.04], [0, 2.08]], 140, 30);
  { const p = pg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), rr = Math.hypot(x, z); if (rr < .01) continue; const k = 1 + .03 * fbm(N1, Math.cos(a) * 2 + 3, Math.sin(a) * 2, 3) + .015 * fbm(N2, Math.cos(a) * 9, Math.sin(a) * 9 + y, 2); p.setXYZ(i, x * k, y + (y > 1.9 || y < .1 ? fbm(N2, x * .5, z * .5, 3) * .12 : 0), z * k); } pg.computeVertexNormals(); }
  const pt = once('patty', () => tex(paint(512, 256, (u, v) => { const n = fbmWrap(N1, u, v * 10, 30, 5), s = fbmWrap(N2, u, v * 40, 90, 2); const base = mix(hex(0x2b1309), hex(0x6a3a1c), M.clamp(.45 + n * 1.3, 0, 1)); return s > .3 ? mix(base, hex(0x9a6a40), .5) : s < -.35 ? base.map(c => c * .45) : base; })));
  const pn = once('pattyN', () => normalFrom((u, v) => fbmWrap(N1, u, v * 10, 30, 5) + fbmWrap(N2, u, v * 40, 90, 2) * .5, 512, 256, 10));
  const patty = new THREE.Mesh(pg, phys({ map: pt, normalMap: pn, normalScale: new THREE.Vector2(1.2, 1.2), roughness: .55, clearcoat: .35, clearcoatRoughness: .45 }));
  const greenMat = phys({ vertexColors: true, roughness: .42, sheen: .7, sheenColor: 0xe6ffcc, sheenRoughness: .5, clearcoat: .25, side: THREE.DoubleSide });
  const lettuce = (seed) => {
    const rings = 20, segs = Math.round(180 * Q.seg), pos = [], col = [], idx = [], nz = noise2(seed);
    for (let i = 0; i <= rings; i++) for (let j = 0; j < segs; j++) {
      const t = i / rings, rr = .05 + t * 6.9, a = j / segs * Math.PI * 2, amp = sm(4.6, 6.95, rr) * .6;
      const y = Math.sin(a * 13 + fbm(nz, Math.cos(a) * 2, Math.sin(a) * 2, 2) * 4) * amp + fbm(nz, Math.cos(a) * 4 + rr * .3, Math.sin(a) * 4, 3) * .2 - sm(5.8, 6.95, rr) * .5;
      const rx = rr * (1 + fbm(nz, Math.cos(a) * 3, Math.sin(a) * 3, 2) * .05);
      pos.push(Math.cos(a) * rx, y, Math.sin(a) * rx);
      const c = mix(hex(0xd8edae), hex(0x4f9a2c), sm(3, 6.9, rr) * (.8 + .2 * Math.sin(a * 37))); col.push(c[0] / 255, c[1] / 255, c[2] / 255);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = i * segs + j, b = i * segs + (j + 1) % segs, c = a + segs, d = b + segs; idx.push(a, c, b, b, c, d); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    const cc = new THREE.Float32BufferAttribute(col, 3); geo.setAttribute('color', cc);
    // cores em sRGB -> linear
    for (let i = 0; i < cc.count; i++) { const k = new THREE.Color().setRGB(cc.getX(i), cc.getY(i), cc.getZ(i), THREE.SRGBColorSpace); cc.setXYZ(i, k.r, k.g, k.b); }
    geo.setIndex(idx); geo.computeVertexNormals(); return new THREE.Mesh(geo, greenMat);
  };
  if (br) {
    L('lettuce', 'Alface fresca', 1.88, lettuce(3));
    L('patty', 'Blend bovino 150 g', 2.45, patty);
    const chm = phys({ color: 0xd8700f, roughness: .16, clearcoat: 1, clearcoatRoughness: .08, sheen: .4, sheenColor: 0xffc070 });
    const rings = 34, segs = Math.round(200 * Q.seg), pos = [], idx = [];
    for (let i = 0; i <= rings; i++) for (let j = 0; j < segs; j++) {
      const rr = i / rings * 7.6, a = j / segs * Math.PI * 2, len = .35 + 1.5 * Math.pow(Math.max(0, fbm(N2, Math.cos(a) * 2.2 + 9, Math.sin(a) * 2.2, 3) + .15), .9);
      let R = rr, y = .32 - (rr / 5.9) ** 2 * .12;
      if (rr > 5.9) { const dd = Math.min(rr - 5.9, len); R = 5.9 + .5 * sm(0, .55, dd) - .1 * sm(.8, 1.7, dd); y = .2 - dd * 1.35; }
      pos.push(Math.cos(a) * R, y, Math.sin(a) * R);
    }
    for (let i = 0; i < rings; i++) for (let j = 0; j < segs; j++) { const a = i * segs + j, b = i * segs + (j + 1) % segs, c = a + segs, d = b + segs; idx.push(a, c, b, b, c, d); }
    const cg = new THREE.BufferGeometry(); cg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); cg.setIndex(idx); cg.computeVertexNormals();
    chm.side = THREE.DoubleSide;
    L('cheese', 'Molho de cheddar', 4.55, new THREE.Mesh(cg, chm));
    const bx = once('bacon', () => tex(paint(512, 128, (u, v) => { const w = Math.sin(v * 22 + fbm(N1, u * 6, v * 3, 3) * 5); const base = w > .55 ? hex(0xe8c3a5) : w > .2 ? hex(0xb4523a) : hex(0x6e1d10); const e = Math.min(v, 1 - v); return e < .08 ? mix(hex(0x3a0e06), base, e / .08) : base.map(c => c * (1 + fbm(N2, u * 30, v * 8, 2) * .25)); })));
    const bm = phys({ map: bx, roughness: .42, clearcoat: .55, clearcoatRoughness: .3, side: THREE.DoubleSide });
    const strips = [];
    for (let i = 0; i < 3; i++) { const s = new THREE.PlaneGeometry(11.6, 1.9, 90, 4), p = s.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k); p.setZ(k, Math.sin(x * 1.05 + i * 2) * .22 + fbm(N2, x * .3 + i * 5, y * .5, 2) * .15); } s.rotateX(-Math.PI / 2); s.rotateY((r() - .5) * .5); s.translate(0, i * .05, (i - 1) * 2.5); s.computeVertexNormals(); strips.push(s); }
    L('bacon', 'Bacon crocante', 5.0, new THREE.Mesh(mergeGeometries(strips), bm));
  } else {
    L('patty', 'Blend bovino 150 g', 1.88, patty);
    const ch = new THREE.PlaneGeometry(9.9, 9.9, 60, 60).rotateX(-Math.PI / 2).rotateY(Math.PI / 4), p = ch.attributes.position;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), z = p.getZ(k), d = Math.hypot(x, z), ov = Math.max(0, d - 5.5), s = 1 - ov * .06; p.setXYZ(k, x * s, -.75 * Math.pow(ov, 1.5) - .2 * ov + fbm(N1, x * .4, z * .4, 2) * .05, z * s); }
    ch.computeVertexNormals();
    L('cheese', 'Queijo derretido', 4.02, new THREE.Mesh(ch, phys({ color: 0xf2a514, roughness: .3, clearcoat: .6, clearcoatRoughness: .25, sheen: .35, sheenColor: 0xffe08a, side: THREE.DoubleSide })));
    L('lettuce', 'Alface americana', 4.18, lettuce(5));
    const tt = once('tomato', () => tex(paint(256, 256, (u, v) => { const x = u * 2 - 1, y = v * 2 - 1, d = Math.hypot(x, y), a = Math.atan2(y, x); if (d > .93) return hex(0xb81d12); if (d > .84) return hex(0xd7301f); const lob = Math.cos(a * 4) * .5 + .5, inLoc = d > .28 && d < .72 && lob > .38; if (inLoc) { const seed = Math.sin(a * 46) * Math.sin(d * 60) > .55; return seed ? hex(0xf3d27a) : hex(0xf08a52); } return d < .26 ? hex(0xf4b394) : hex(0xe14a32); })));
    const tm = [phys({ color: 0xc2261a, roughness: .25, clearcoat: .8, clearcoatRoughness: .1 }), phys({ map: tt, roughness: .28, clearcoat: .7, clearcoatRoughness: .12 })];
    const tom = new THREE.Group();
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2 + .4, m = new THREE.Mesh(new THREE.CylinderGeometry(3.05, 3.05, .48, 56), [tm[0], tm[1], tm[1]]); m.position.set(Math.cos(a) * 2.35, .24 + i * .04, Math.sin(a) * 2.35); m.rotation.set((r() - .5) * .08, r() * 3, (r() - .5) * .08); tom.add(m); }
    L('tomato', 'Tomate', 4.72, tom);
  }
  // pão de cima
  const top = displaceLathe(lathe([[0, 0], [5.7, .02], [5.98, .22], [6.05, .62], [5.75, 1.28], [4.95, 2.08], [3.75, 2.72], [2.0, 3.13], [0, 3.25]], 140, 40), .06, 2.5, 1);
  const tb = [new THREE.Mesh(top, bunMat('top'))];
  if (!br) {
    const seedG = new THREE.SphereGeometry(.17, 7, 5).scale(1, .38, .55), prof = new THREE.SplineCurve([[5.98, .22], [6.05, .62], [5.75, 1.28], [4.95, 2.08], [3.75, 2.72], [2.0, 3.13], [0, 3.25]].map(p => new THREE.Vector2(...p)));
    const cnt = Math.round(190 * (exportMode ? 1 : Math.max(.6, Q.seg))), mats = [], up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion(), qa = new THREE.Quaternion();
    for (let i = 0; i < cnt; i++) {
      const t = .34 + Math.pow(r(), .8) * .64, pt = prof.getPoint(t), tg = prof.getTangent(t), a = r() * Math.PI * 2;
      const nrm = new THREE.Vector3(tg.y, -tg.x, 0).normalize(); if (nrm.y < 0) nrm.negate();
      const n3 = new THREE.Vector3(nrm.x * Math.cos(a), nrm.y, nrm.x * Math.sin(a)).normalize();
      const pos = new THREE.Vector3(Math.cos(a) * pt.x, pt.y, Math.sin(a) * pt.x).addScaledVector(n3, .03);
      q.setFromUnitVectors(up, n3); qa.setFromAxisAngle(up, r() * Math.PI); q.multiply(qa);
      mats.push(new THREE.Matrix4().compose(pos, q, new THREE.Vector3(1, 1, 1)));
    }
    const sm2 = phys({ color: 0xf3e3bd, roughness: .42, sheen: .6, sheenColor: 0xffffff, clearcoat: .3 });
    if (exportMode) tb.push(new THREE.Mesh(mergeGeometries(mats.map(m => seedG.clone().applyMatrix4(m))), sm2));
    else { const im = new THREE.InstancedMesh(seedG, sm2, mats.length); mats.forEach((m, i) => im.setMatrixAt(i, m)); tb.push(im); }
  }
  L('bunT', br ? 'Pão brioche' : 'Pão com gergelim', 5.25, ...tb);
  g.userData.layers = layers;
  return g;
}

// ---------- objetos de referência ----------
function can() {
  const g = new THREE.Group();
  const metal = phys({ color: 0xd2d6da, metalness: 1, roughness: .22 });
  g.add(new THREE.Mesh(lathe([[0, .55], [2.4, .3], [2.95, 0], [3.2, .1], [3.3, .55], [3.3, .62]], 64), metal));
  g.add(new THREE.Mesh(lathe([[3.3, 10.88], [3.3, 10.95], [3.0, 11.65], [2.74, 11.98], [2.76, 12.2], [2.6, 12.22], [2.52, 11.98], [0, 11.92]], 64), metal));
  const lab = once('label', () => {
    const c = cv(1024, 512), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, '#8f0c14'); gr.addColorStop(.5, '#d9222a'); gr.addColorStop(1, '#8f0c14'); x.fillStyle = gr; x.fillRect(0, 0, 1024, 512);
    x.strokeStyle = 'rgba(255,255,255,.9)'; x.lineWidth = 26; x.beginPath(); x.moveTo(0, 330); x.bezierCurveTo(300, 200, 700, 470, 1024, 300); x.stroke();
    x.fillStyle = '#fff'; x.font = '900 92px Arial Black, Arial, sans-serif'; x.textAlign = 'center'; x.fillText('REFRI', 280, 210); x.fillText('REFRI', 790, 210);
    x.font = '700 34px Arial, sans-serif'; x.fillText('350 ml', 280, 440); x.fillText('350 ml', 790, 440);
    return tex(c);
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(3.3, 3.3, 10.28, 96, 1, true), phys({ map: lab, metalness: .55, roughness: .26, clearcoat: 1, clearcoatRoughness: .05 }));
  body.position.y = .62 + 10.28 / 2; g.add(body);
  const tab = new THREE.Mesh(new RoundedBoxGeometry(1.4, .08, 2.2, 2, .04), metal); tab.position.set(0, 12.0, .6); g.add(tab);
  return g;
}
function fork() {
  const s = new THREE.Shape();
  s.moveTo(-.38, 0); s.lineTo(.38, 0); s.quadraticCurveTo(.62, 5, .3, 9.2); s.lineTo(.32, 10.5); s.quadraticCurveTo(1.2, 11.4, 1.25, 13.4);
  for (let i = 0; i < 4; i++) { const xr = 1.25 - i * .7, xl = xr - .4; s.lineTo(xr, 19.2); s.lineTo(xl, 19.2); if (i < 3) { s.lineTo(xl, 15.2); s.lineTo(xl - .3, 15.2); } }
  s.lineTo(-1.25, 13.4); s.quadraticCurveTo(-1.2, 11.4, -.32, 10.5); s.lineTo(-.3, 9.2); s.quadraticCurveTo(-.62, 5, -.38, 0);
  const geo = new THREE.ExtrudeGeometry(s, { depth: .14, bevelEnabled: true, bevelThickness: .06, bevelSize: .06, bevelSegments: 3, curveSegments: 16 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, .07, 9.6);
  const m = new THREE.Mesh(geo, phys({ color: 0xe3e6ea, metalness: 1, roughness: .16 }));
  const g = new THREE.Group(); g.add(m); return g;
}
function phone() {
  const g = new THREE.Group();
  const b = new THREE.Mesh(new RoundedBoxGeometry(7, .8, 15, 6, .6), phys({ color: 0x0d0d10, metalness: .6, roughness: .3, clearcoat: 1 })); b.position.y = .4; g.add(b);
  const sc = once('screen', () => { const c = cv(256, 512), x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 256, 512); gr.addColorStop(0, '#1b2a52'); gr.addColorStop(.6, '#4b1f3c'); gr.addColorStop(1, '#ff5a1f'); x.fillStyle = gr; x.fillRect(0, 0, 256, 512); return tex(c); });
  const s = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 14.4).rotateX(-Math.PI / 2), phys({ map: sc, emissiveMap: sc, emissive: 0xffffff, emissiveIntensity: .35, roughness: .05, clearcoat: 1, clearcoatRoughness: 0 }));
  s.position.y = .81; g.add(s);
  return g;
}

export function buildFood(it, { exportMode = false } = {}) {
  let g;
  switch (it.k) {
    case 'pizza': g = pizza(it); break;
    case 'porcao': g = bowlFries(it); break;
    case 'sushi': g = shp(it) == 'round' ? sushiRound(it) : sushiBox(it); break;
    case 'marmita': g = marmita(it); break;
    case 'burger': g = burger(it, exportMode); break;
    default: g = acai(it);
  }
  if (exportMode) g.traverse(o => { o.userData = {}; });
  return shadowAll(g);
}
// prato redondo fotografado de cima, com o próprio recipiente da foto (usado na abertura)
export function buildPhotoDisc(src, { h = 3, side = 0xece6dc, amp = .9, mode = 'food' } = {}) {
  const o = photoMaps(src, mode), g = new THREE.Group();
  g.add(new THREE.Mesh(reliefDisc(o, { rings: 50, segs: 140, height: (t, s) => h + s * amp * (1 - sm(.86, 1, t)) - sm(.96, 1, t) * .4 }), photoMat(o, { clearcoat: .3, clearcoatRoughness: .35 })));
  const sk = new THREE.Mesh(new THREE.CylinderGeometry(.5, .44, h, 96, 1, true), phys({ color: side, roughness: .25, clearcoat: 1, clearcoatRoughness: .1 })); sk.position.y = h / 2; g.add(sk);
  return shadowAll(g);
}
export function buildRef(k) { return shadowAll(k == 'lata' ? can() : k == 'garfo' ? fork() : phone()); }
export function buildTable(size = 320) {
  const map = once('wood', () => { const t = tex(paint(1024, 1024, (u, v) => { const plank = Math.floor(v * 6), pv = v * 6 - plank, n = fbm(N1, u * 3 + plank * 7, pv * .6 + plank, 4), grain = Math.sin((u * 40 + n * 6 + plank * 3) * Math.PI) * .5 + .5; let c = mix(hex(0x2a170d), hex(0x5a3520), M.clamp(.45 + n * .9 + grain * .15, 0, 1)); if (pv < .012 || pv > .988) c = c.map(x => x * .35); return c; })); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); return t; });
  const nm = once('woodN', () => { const t = normalFrom((u, v) => { const plank = Math.floor(v * 6), pv = v * 6 - plank; return Math.sin((u * 40 + fbm(N1, u * 3 + plank * 7, pv * .6 + plank, 4) * 6) * Math.PI) * .15 + (pv < .012 || pv > .988 ? -1 : 0); }, 512, 512, 4); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(4, 4); return t; });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), phys({ map, normalMap: nm, normalScale: new THREE.Vector2(.6, .6), roughness: .55, clearcoat: .25, clearcoatRoughness: .5 }));
  m.receiveShadow = true; return m;
}
