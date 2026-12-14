// Abertura: mesa de fotos reais vista de cima, com a rolagem conduzindo a câmera.
import * as THREE from 'three';
import { Q, makeRenderer, studioEnv, makeComposer, ContactShadow, FpsGuard, fitCanvas, onTier } from './core.js';
import { buildFood, buildRef, buildPhotoDisc, ready } from './food.js';
import { byId, scl } from '../data.js';

const M2 = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;

// pratos na mesa: [id, índice do tamanho, x, z, giro]
const TABLE = [
  ['calabresa', 2, 0, 0, 0], ['especial', 1, -50, -12, .4], ['tomate', 1, -12, -47, 1.2], ['acai', 1, 31, -31, 0],
  ['batata', 1, 47, 8, .3], ['crispy', 0, -41, 31, 2], ['mista', 1, 22, 40, -.18], ['combinado', 1, -13, 45, .12]
];

export function initHero({ canvas, section, stage, panels, labelBox, onDish }) {
  const r = makeRenderer(canvas);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x0c0705, 160, 330);
  scene.environment = studioEnv(r);
  scene.environmentIntensity = .9;
  const cam = new THREE.PerspectiveCamera(28, 1, 1, 600);
  const comp = makeComposer(r, scene, cam, { dof: true, aperture: .0007, bloom: .28, aoRadius: 2.5 });

  // fundo escuro com brilho quente
  const hc = document.createElement('canvas'); hc.width = 512; hc.height = 320;
  const bgTex = new THREE.CanvasTexture(hc); bgTex.colorSpace = THREE.SRGBColorSpace; scene.background = bgTex;
  let bgKey = '';
  function paintBg(mob) {
    const k = mob ? 'm' : 'd'; if (k == bgKey) return; bgKey = k;
    const x = hc.getContext('2d'), cx = mob ? 256 : 340, cy = mob ? 205 : 140;
    x.fillStyle = '#0c0705'; x.fillRect(0, 0, 512, 320);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, 300); g.addColorStop(0, 'rgba(255,104,38,.26)'); g.addColorStop(.35, 'rgba(255,90,31,.09)'); g.addColorStop(1, 'rgba(255,90,31,0)');
    x.fillStyle = g; x.fillRect(0, 0, 512, 320); bgTex.needsUpdate = true;
  }

  // mesa de ardósia escura
  const tc = document.createElement('canvas'); tc.width = tc.height = 512; {
    const x = tc.getContext('2d'), d = x.createImageData(512, 512);
    for (let i = 0; i < 512 * 512; i++) { const n = (Math.random() + Math.random() + Math.random()) / 3, v = 16 + n * 14; d.data[i * 4] = v * 1.08; d.data[i * 4 + 1] = v * .95; d.data[i * 4 + 2] = v * .88; d.data[i * 4 + 3] = 255; }
    x.putImageData(d, 0, 0);
  }
  const fa = document.createElement('canvas'); fa.width = fa.height = 256; { const x = fa.getContext('2d'), g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, '#fff'); g.addColorStop(.62, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }
  const st = new THREE.CanvasTexture(tc); st.colorSpace = THREE.SRGBColorSpace; st.wrapS = st.wrapT = THREE.RepeatWrapping; st.repeat.set(10, 10);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(230, 64).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ map: st, roughness: .62, clearcoat: .25, clearcoatRoughness: .5, alphaMap: new THREE.CanvasTexture(fa), transparent: true, depthWrite: false }));
  floor.receiveShadow = true; scene.add(floor);
  const cs = new ContactShadow(r, { size: 180, res: Q.name == 'high' ? 1024 : 512, blur: 3, opacity: .9, far: 14 });
  scene.add(cs.group);

  // luzes de estúdio
  const key = new THREE.SpotLight(0xfff1e4, 9000, 0, .62, .8, 2);
  key.position.set(-50, 95, 55); key.castShadow = true; key.shadow.mapSize.set(Q.shadow, Q.shadow); key.shadow.bias = -.0002; key.shadow.normalBias = .03; key.shadow.radius = 4; key.shadow.camera.near = 50; key.shadow.camera.far = 260;
  const rim = new THREE.SpotLight(0xff6a24, 7000, 0, .6, .9, 2); rim.position.set(70, 40, -80);
  scene.add(key, key.target, rim, rim.target);
  onTier(() => { key.shadow.mapSize.set(Q.shadow, Q.shadow); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } });

  // pratos de verdade (fotos com relevo)
  const dishes = TABLE.map(([id, si, x, z, ry]) => {
    const it = byId[id], s = it.s[si];
    const d = id == 'acai' ? buildPhotoDisc(it.f, { h: 4.5, amp: 1.1 }) : buildFood(it);
    if (id == 'acai') d.scale.set(17, 1, 17); else d.scale.set(...scl(it, s));
    const h = new THREE.Group(); h.add(d); h.position.set(x, 0, z); h.rotation.y = ry; h.userData = { it, s }; scene.add(h); return h;
  });
  const pizza = dishes[0];
  const can = buildRef('lata'); can.position.set(24.5, 0, 7); can.rotation.y = .7; scene.add(can);
  const fork = buildRef('garfo'); fork.position.set(-25, 0, 7); fork.rotation.y = .25; scene.add(fork);

  // anel que marca o prato em destaque e linha de medida
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a2a).multiplyScalar(3), toneMapped: false, transparent: true });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .012, 8, 160).rotateX(Math.PI / 2), glow); ring.position.y = .3; scene.add(ring);
  const mglow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a2a).multiplyScalar(3), toneMapped: false });
  const meas = new THREE.Group(); scene.add(meas);
  { const m = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 35, 8), mglow); m.rotation.z = Math.PI / 2; meas.add(m); for (const s of [-1, 1]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 2, 8), mglow); c.rotation.x = Math.PI / 2; c.position.x = s * 17.5; meas.add(c); } }
  meas.position.set(0, .35, 20.5);

  // brasas
  const EN = Math.round(200 * Q.fx), ep = new Float32Array(EN * 3), es = new Float32Array(EN);
  for (let i = 0; i < EN; i++) { ep[i * 3] = (Math.random() - .5) * 160; ep[i * 3 + 1] = Math.random() * 60; ep[i * 3 + 2] = -30 - Math.random() * 100; es[i] = Math.random(); }
  const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.BufferAttribute(ep, 3)); eg.setAttribute('seed', new THREE.BufferAttribute(es, 1));
  const em = new THREE.ShaderMaterial({
    uniforms: { t: { value: 0 }, px: { value: r.getPixelRatio() }, op: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'attribute float seed;uniform float t,px;varying float vA;void main(){vec3 p=position;p.y=mod(p.y+t*(1.2+seed*2.),60.);p.x+=sin(t*.3+seed*20.)*2.;vec4 mv=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*mv;gl_PointSize=(1.5+seed*4.)*px*(90./-mv.z);vA=(.35+.65*sin(t*(1.+seed*3.)+seed*40.)*.5+.5)*smoothstep(0.,8.,p.y)*smoothstep(60.,45.,p.y);}',
    fragmentShader: 'uniform float op;varying float vA;void main(){float d=length(gl_PointCoord-.5);float a=smoothstep(.5,0.,d);gl_FragColor=vec4(vec3(1.,.45,.15)*a*vA*op*1.6,a*vA*op);}'
  });
  const embers = new THREE.Points(eg, em); embers.frustumCulled = false; scene.add(embers);

  // etiquetas: ingredientes de verdade na foto da pizza (posição em pixels da foto 512 × 512)
  const SPOTS = [['Cebola', 410, 112], ['Orégano', 300, 160], ['Calabresa fatiada', 455, 232]];
  const mk = (cls, txt) => { const e = document.createElement('div'); e.className = 'tag3 ' + cls; e.innerHTML = `<span>${txt}</span>`; labelBox.appendChild(e); return e; };
  const lab = SPOTS.map(([t]) => mk('', t)), ld = mk('c', 'Ø 35 cm'), lc = mk('c', 'Lata 350 ml');

  let W = 1, H = 1, mobile = false;
  const resize = fitCanvas(r, canvas, cam, comp, (w, h) => { W = w; H = h; mobile = w / h < .9; paintBg(mobile); em.uniforms.px.value = r.getPixelRatio(); });

  // quadros-chave da câmera: [posição, alvo]
  const K = [[[0, 50, 68], [0, 1, 0]], [[10, 47, 64], [3, 0, 0]], [[17, 58, 74], [11, 1, 3]], [[-14, 172, 64], [-14, 0, 0]]];
  const STOP = [[0, .1], [.27, .42], [.56, .7], [.86, 1]];
  const OX = [.2, .21, .12, .1], MF = [1.6, 1.85, 2.3, 1.6], OYm = [.14, .18, .17, .2];
  const pos = new THREE.Vector3(), tgt = new THREE.Vector3(), v = new THREE.Vector3(), lv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
  function camAt(p, t) {
    let i = 0; while (i < 3 && p > STOP[i][1]) i++;
    const a = Math.max(0, i - 1); let k = 1;
    if (i > 0 && p < STOP[i][0]) k = ease((p - STOP[a][1]) / (STOP[i][0] - STOP[a][1]));
    pos.fromArray(K[a][0]).lerp(v.fromArray(K[i][0]), k); tgt.fromArray(K[a][1]).lerp(v.fromArray(K[i][1]), k);
    const mk = mobile ? Math.min(1, Math.max(0, (.95 - W / H) / .5)) : 0, f = 1 + (M2(MF[a], MF[i], k) - 1) * mk;
    pos.sub(tgt).multiplyScalar(f).add(tgt);
    if (!RM) { pos.x += Math.sin(t * .22) * 1.4; pos.z += Math.cos(t * .18) * .8; }
    cam.position.copy(pos); cam.lookAt(tgt);
    if (mobile) cam.setViewOffset(W, H, 0, -H * M2(OYm[a], OYm[i], k), W, H); else cam.setViewOffset(W, H, -W * M2(OX[a], OX[i], k), 0, W, H);
    return tgt;
  }
  function place(el, p3, dx, dy, op) {
    if (op < .02) { el.style.opacity = 0; return; }
    lv.copy(p3).project(cam); el.style.opacity = op;
    el.style.transform = `translate(${((lv.x + 1) / 2 * W + dx).toFixed(1)}px,${((1 - lv.y) / 2 * H + dy).toFixed(1)}px)`;
  }

  const rails = [...stage.querySelectorAll('.rail i')];
  let p = 0, ps = 0, t = 0, last = performance.now(), front = -1, vis = true, frame = 0;
  const guard = new FpsGuard();
  const prog = () => { const b = section.getBoundingClientRect(), span = b.height - innerHeight; vis = b.bottom > 0 && b.top < innerHeight; return Math.min(1, Math.max(0, -b.top / (span || 1))); };
  addEventListener('scroll', () => { p = prog(); }, { passive: true });
  p = ps = prog();

  function update(dt) {
    ps += (p - ps) * Math.min(1, dt * 7);
    const q = ps;
    const detail = sm(.18, .3, q) * (1 - sm(.44, .52, q));
    const measure = sm(.5, .6, q) * (1 - sm(.74, .8, q));
    const feast = sm(.8, .9, q);
    const ops = [1 - sm(.07, .13, q), sm(.17, .24, q) * (1 - sm(.4, .46, q)), sm(.53, .6, q) * (1 - sm(.72, .76, q)), sm(.84, .9, q)];
    panels.forEach((e, i) => { e.style.opacity = ops[i]; e.style.visibility = ops[i] > .01 ? 'visible' : 'hidden'; e.style.setProperty('--o', ((1 - ops[i]) * 18).toFixed(1) + 'px'); });
    rails.forEach((e, i) => e.style.setProperty('--f', Math.min(1, Math.max(0, (q - i * .25) / .25)).toFixed(3)));
    stage.style.setProperty('--hint', 1 - sm(.02, .06, q));
    pizza.rotation.y = (RM ? 0 : t * .05) * (1 - feast) + q * .6;
    // prato em destaque na mesa
    const fi = feast > .5 ? Math.floor(t / 2.6) % dishes.length : 0;
    if (fi != front) { front = fi; onDish && onDish(dishes[fi].userData); }
    const fd = dishes[front], [sx, , sz] = fd.userData.it.k == 'acai' ? [17, 1, 17] : scl(fd.userData.it, fd.userData.s), k = Math.min(1, dt * 5);
    ring.position.x += (fd.position.x - ring.position.x) * k; ring.position.z += (fd.position.z - ring.position.z) * k;
    const rs = Math.max(sx, sz) * .6 + 1.5; ring.scale.x += (rs - ring.scale.x) * k; ring.scale.z = ring.scale.x;
    if (dt == 0) { ring.position.x = fd.position.x; ring.position.z = fd.position.z; ring.scale.set(rs, 1, rs); }
    ring.visible = feast > .05; glow.opacity = feast;
    meas.visible = measure > .02; meas.scale.x = Math.max(.001, ease(measure));
    em.uniforms.t.value = t; em.uniforms.op.value = 1 - sm(.3, .5, q);
    embers.visible = q < .5;
    const target = camAt(q, t);
    key.target.position.copy(target); rim.target.position.copy(target);
    if (comp.bokeh) { comp.bokeh.uniforms.focus.value = cam.position.distanceTo(target); comp.bokeh.uniforms.aperture.value = .0006 * (1 - feast * .8); }
    SPOTS.forEach(([, px, py], i) => { v.set((px / 512 - .5) * 35, 1.6, (py / 512 - .5) * 35).applyAxisAngle(UP, pizza.rotation.y).add(pizza.position); place(lab[i], v, mobile ? 8 : 14, -14, (mobile && i == 2 ? 0 : 1) * sm(.5, 1, detail)); });
    const mo = sm(.5, 1, measure);
    meas.getWorldPosition(v); place(ld, v, -40, 8, mo);
    can.getWorldPosition(v); v.y += 13.5; place(lc, v, -50, -26, mo);
  }

  const hide = [floor, embers, ring, meas];
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!vis || document.hidden) return;
    t += dt; frame++;
    update(dt);
    if (Q.name != 'low' || frame % 2 == 0) cs.update(scene, hide);
    comp.render(t);
    guard.tick(dt);
  }
  window.__hero = { set(q, tt) { p = ps = q; t = tt ?? t; update(0); cs.update(scene, hide); comp.render(t); }, r, scene, cam };
  return ready().then(() => { update(0); cs.update(scene, hide); comp.render(0); requestAnimationFrame(loop); return { resize }; });
}
