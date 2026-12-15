// Visualizador de tamanho real: prato e objeto de referência na mesa.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Q, makeRenderer, studioEnv, makeComposer, ContactShadow, FpsGuard, fitCanvas, onTier } from './core.js';
import { buildFood, buildRef, buildTable } from './food.js';
import { KIND, REFD, dims, scl, shp, num } from '../data.js';

const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
export function initViewer(box, label) {
  const canvas = document.createElement('canvas'); box.prepend(canvas);
  const r = makeRenderer(canvas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x150d09); scene.fog = new THREE.Fog(0x150d09, 160, 340);
  scene.environment = studioEnv(r); scene.environmentIntensity = 1.05;
  const cam = new THREE.PerspectiveCamera(32, 1, 1, 1000);
  const ctl = new OrbitControls(cam, canvas);
  Object.assign(ctl, { enableDamping: true, enablePan: false, maxPolarAngle: 1.36, minDistance: 14, maxDistance: 240, autoRotate: !RM, autoRotateSpeed: .6 });
  const comp = makeComposer(r, scene, cam, { dof: false, bloom: .22, aoRadius: 2.2, vig: .35 });
  const table = buildTable(); scene.add(table);
  const cs = new ContactShadow(r, { size: 110, res: 512, blur: 3, opacity: .85, far: 16 }); scene.add(cs.group);
  const key = new THREE.SpotLight(0xfff0e2, 3600, 0, .6, .8, 2); key.position.set(-30, 52, 36); key.castShadow = true;
  key.shadow.mapSize.set(Q.shadow, Q.shadow); key.shadow.bias = -.0002; key.shadow.normalBias = .03; key.shadow.radius = 4; key.shadow.camera.near = 30; key.shadow.camera.far = 160;
  const rim = new THREE.SpotLight(0xff7a33, 3000, 0, .6, .9, 2); rim.position.set(40, 26, -44);
  scene.add(key, key.target, rim, rim.target);
  onTier(() => { key.shadow.mapSize.set(Q.shadow, Q.shadow); if (key.shadow.map) { key.shadow.map.dispose(); key.shadow.map = null; } });
  const st = { food: null, ref: null, key: '', tgt: new THREE.Vector3(1, 1, 1), vis: false, on: true };
  fitCanvas(r, box, cam, comp);
  new IntersectionObserver(e => st.vis = e[0].isIntersecting).observe(box);
  const guard = new FpsGuard(); let last = performance.now(), t = 0, still = 0;
  ctl.addEventListener('start', () => still = 0);
  function loop(now) {
    requestAnimationFrame(loop);
    const dt = Math.min(.05, (now - last) / 1000); last = now;
    if (!st.on || !st.vis || document.hidden) return;
    t += dt;
    if (st.food) { st.food.scale.lerp(st.tgt, Math.min(1, dt * 7)); const b = st.food.userData.bill; if (b) { const dx = cam.position.x - st.food.position.x, dz = cam.position.z - st.food.position.z, dy = cam.position.y - st.food.scale.y * .6; b.rotation.order = 'YXZ'; b.rotation.y = Math.atan2(dx, dz); b.rotation.x = -Math.atan2(dy, Math.hypot(dx, dz)) * .85; } }
    ctl.update(dt);
    cs.update(scene, [table]);
    comp.render(t); guard.tick(dt);
  }
  requestAnimationFrame(loop);
  function drop(o) { if (!o) return; scene.remove(o); o.traverse(m => { if (m.isMesh) m.geometry.dispose(); }); }
  return {
    show(it, si, rk) {
      const s = it.s[si], k = it.id + '|' + rk, side = KIND[it.k].view == 'side';
      if (st.key != k) {
        drop(st.food); drop(st.ref); st.key = k;
        const D = it.s.map(dims), fw = Math.max(...D.map(d => d[0])), fd = Math.max(...D.map(d => d[side ? 0 : 1])), rw = REFD[rk].top[0], gap = 4.5;
        st.food = buildFood(it); st.food.position.x = -(gap + rw) / 2; st.food.scale.set(...scl(it, s));
        st.ref = buildRef(rk); st.ref.position.x = (fw + gap) / 2; scene.add(st.food, st.ref);
        const S = Math.max(fw + gap + rw, fd, rk == 'garfo' ? 19 : 0), d = S * 1.5 + 10;
        cam.position.set(d * .1, d * .7, d * .8); ctl.target.set(0, side ? 4.5 : 1.5, 0); ctl.update();
        key.target.position.copy(ctl.target); rim.target.position.copy(ctl.target);
      }
      st.tgt.set(...scl(it, s));
      const [w, h] = dims(s);
      label.textContent = (side ? (it.k == 'acai' ? `${s.q} ml · ${num(h)} cm de altura` : `Ø ${num(w)} cm · ${num(h)} cm de altura`) : shp(it) == 'round' ? `Ø ${num(w)} cm` : `${num(w)} × ${num(h)} cm`) + ' · ao lado: ' + REFD[rk].n.toLowerCase();
    },
    set active(v) { st.on = v; },
    r, scene, cam
  };
}
