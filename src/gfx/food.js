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

// hambúrguer: foto real recortada, em pé sobre a mesa (no visualizador ela sempre fica de frente para a câmera)
function burgerPhoto(it, exportMode) {
  const c = it.cut, g = new THREE.Group(), kx = c.w / c.bun;
  const t = once('cut:' + c.src, () => { const tx = new THREE.Texture(); tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8; tx.userData.mimeType = 'image/png'; const im = new Image(); pending.push(new Promise(r => { im.onload = () => { tx.image = im; tx.needsUpdate = true; r(); }; im.onerror = r; })); im.src = c.src; return tx; });
  const ar = c.h / c.bun, geo = new THREE.PlaneGeometry(kx, ar).translate(kx / 2 - c.cx / c.bun, ar / 2, 0);
  const mat = exportMode
    ? phys({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .75, roughness: 1, transparent: true, alphaTest: .4, side: THREE.DoubleSide })
    : new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: .05, side: THREE.DoubleSide, toneMapped: false });
  const bill = new THREE.Mesh(geo, mat); bill.name = 'foto'; g.add(bill);
  const sc = once('blob', () => { const cv2 = cv(128), x = cv2.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(0,0,0,.75)'); gr.addColorStop(.55, 'rgba(0,0,0,.35)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); const tt = new THREE.CanvasTexture(cv2); tt.userData.mimeType = 'image/png'; return tt; });
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.25, .55).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sc, transparent: true, depthWrite: false, toneMapped: false }));
  blob.position.y = .004; blob.renderOrder = 2; g.add(blob);
  if (!exportMode) g.userData.bill = bill;
  return g;
}
export function buildFood(it, { exportMode = false } = {}) {
  let g;
  switch (it.k) {
    case 'pizza': g = pizza(it); break;
    case 'porcao': g = bowlFries(it); break;
    case 'sushi': g = shp(it) == 'round' ? sushiRound(it) : sushiBox(it); break;
    case 'marmita': g = marmita(it); break;
    case 'burger': g = burgerPhoto(it, exportMode); break;
    default: g = acai(it);
  }
  if (exportMode) g.traverse(o => { o.userData = {}; });
  if (it.k == 'burger') return g;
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
