// Renderizador, luz de estúdio, pós-processamento e qualidade adaptável.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { HorizontalBlurShader } from 'three/addons/shaders/HorizontalBlurShader.js';
import { VerticalBlurShader } from 'three/addons/shaders/VerticalBlurShader.js';

// ---------- Níveis de qualidade ----------
export const TIERS = {
  high: { name: 'high', dpr: 2, ao: true, dof: true, bloom: true, grain: true, shadow: 2048, seg: 1, fx: 1, transmission: true },
  mid: { name: 'mid', dpr: 1.75, ao: false, dof: false, bloom: true, grain: true, shadow: 1024, seg: .75, fx: .6, transmission: true },
  low: { name: 'low', dpr: 1, ao: false, dof: false, bloom: false, grain: false, shadow: 512, seg: .5, fx: .3, transmission: false }
};
const ORDER = ['high', 'mid', 'low'];
function detect() {
  const q = new URLSearchParams(location.search).get('q');
  if (TIERS[q]) return q;
  const touch = matchMedia('(pointer: coarse)').matches, cores = navigator.hardwareConcurrency || 4, mem = navigator.deviceMemory || 4;
  if (!touch && cores >= 8) return 'high';
  if (touch && (cores < 6 || mem < 4)) return 'low';
  return 'mid';
}
export const Q = { ...TIERS[detect()], fixed: !!new URLSearchParams(location.search).get('q') };
const listeners = new Set();
export const onTier = fn => listeners.add(fn);
export function downgrade() {
  const i = ORDER.indexOf(Q.name);
  if (Q.fixed || i >= ORDER.length - 1) return false;
  Object.assign(Q, TIERS[ORDER[i + 1]]);
  listeners.forEach(f => f(Q));
  return true;
}
// mede o tempo dos quadros e baixa a qualidade se o aparelho não acompanhar
export class FpsGuard {
  constructor() { this.t = []; this.skip = 30; }
  tick(dt) {
    if (this.skip > 0) { this.skip--; return; }
    this.t.push(dt); if (this.t.length < 90) return;
    const avg = this.t.reduce((a, b) => a + b, 0) / this.t.length; this.t = [];
    if (avg > 1 / 38 && downgrade()) this.skip = 60;
  }
}

// ---------- Renderizador ----------
export function makeRenderer(canvas, alpha = false) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha, powerPreference: 'high-performance' });
  r.setPixelRatio(Math.min(Q.dpr, window.devicePixelRatio || 1));
  r.outputColorSpace = THREE.SRGBColorSpace;
  r.toneMapping = THREE.NeutralToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;
  onTier(() => r.setPixelRatio(Math.min(Q.dpr, window.devicePixelRatio || 1)));
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); console.warn('Contexto WebGL perdido; baixando a qualidade'); downgrade(); });
  return r;
}

// Estúdio fotográfico virtual: painéis de luz refletidos nos materiais
export function studioEnv(renderer) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x060403);
  const panel = (w, h, k, color, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); s.add(m);
  };
  panel(7, 7, 4.2, 0xfff4ea, [0, 8, 1]);        // softbox de cima
  panel(3.5, 7, 3.2, 0xfff0e0, [-7, 3.5, 4]);  // luz principal
  panel(2.2, 9, 3.6, 0xff7a33, [7, 2.5, -5]);  // contraluz laranja
  panel(10, 1.6, 1.1, 0xffffff, [0, .6, 8]);    // faixa de preenchimento
  panel(3, 3, .9, 0x9ab4ff, [5, 5, 6]);         // toque frio
  const fl = new THREE.Mesh(new THREE.CircleGeometry(30, 32), new THREE.MeshBasicMaterial({ color: 0x1a120c }));
  fl.rotation.x = -Math.PI / 2; fl.position.y = -2; s.add(fl);
  const pm = new THREE.PMREMGenerator(renderer);
  const t = pm.fromScene(s, .035).texture; pm.dispose();
  return t;
}

// ---------- Pós-processamento ----------
const Grade = {
  uniforms: { tDiffuse: { value: null }, time: { value: 0 }, grain: { value: .035 }, vig: { value: .55 }, res: { value: new THREE.Vector2(1, 1) } },
  vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;uniform float time,grain,vig;uniform vec2 res;varying vec2 vUv;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
void main(){vec4 c=texture2D(tDiffuse,vUv);vec2 d=(vUv-.5)*vec2(res.x/res.y,1.);
float v=smoothstep(1.15,.25,length(d));c.rgb*=mix(1.,v,vig);
c.rgb+=(h(vUv*res+fract(time)*91.7)-.5)*grain;gl_FragColor=c;}`
};
export function makeComposer(r, scene, cam, opt = {}) {
  const o = { c: null, bokeh: null, grade: null, scene, cam, opt };
  o.build = () => {
    if (o.c) o.c.dispose();
    if (!Q.ao && !Q.dof && !Q.bloom && !Q.grain) { o.c = null; return; }
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    const c = new EffectComposer(r, rt);
    c.addPass(new RenderPass(scene, cam));
    const s = r.getDrawingBufferSize(new THREE.Vector2());
    if (Q.ao && opt.ao !== false) {
      const ao = new GTAOPass(scene, cam, s.x, s.y);
      ao.updateGtaoMaterial({ radius: opt.aoRadius || 2.5, distanceExponent: 1.4, thickness: 2, scale: 1 });
      ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
      ao.blendIntensity = .85; c.addPass(ao);
    }
    o.bokeh = null;
    if (Q.dof && opt.dof) { o.bokeh = new BokehPass(scene, cam, { focus: opt.focus || 40, aperture: opt.aperture || .0012, maxblur: .006 }); c.addPass(o.bokeh); }
    if (Q.bloom) c.addPass(new UnrealBloomPass(new THREE.Vector2(s.x, s.y), opt.bloom || .32, .55, .82));
    c.addPass(new OutputPass());
    o.grade = null;
    if (Q.grain) { o.grade = new ShaderPass(Grade); o.grade.uniforms.vig.value = opt.vig ?? .55; c.addPass(o.grade); }
    o.c = c; o.setSize(o.w || 1, o.h || 1);
  };
  o.setSize = (w, h) => {
    o.w = w; o.h = h;
    if (!o.c) return;
    o.c.setPixelRatio(r.getPixelRatio()); o.c.setSize(w, h);
    if (o.grade) o.grade.uniforms.res.value.set(w * r.getPixelRatio(), h * r.getPixelRatio());
  };
  o.render = t => {
    if (!o.c) { r.render(scene, cam); return; }
    if (o.grade) o.grade.uniforms.time.value = t;
    o.c.render();
  };
  o.build();
  onTier(() => o.build());
  return o;
}

// ---------- Sombra de contato (sombra suave colada no chão) ----------
export class ContactShadow {
  constructor(renderer, { size = 60, res = 512, blur = 3.2, opacity = .82, far = 14, color = 0x000000 } = {}) {
    this.r = renderer; this.blur = blur; this.group = new THREE.Group();
    this.rt = new THREE.WebGLRenderTarget(res, res); this.rt.texture.generateMipmaps = false;
    this.rtb = new THREE.WebGLRenderTarget(res, res); this.rtb.texture.generateMipmaps = false;
    const pg = new THREE.PlaneGeometry(size, size).rotateX(Math.PI / 2);
    this.plane = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ map: this.rt.texture, opacity, transparent: true, depthWrite: false, color }));
    this.plane.renderOrder = 1; this.plane.scale.y = -1; this.plane.position.y = .02;
    this.group.add(this.plane);
    this.bp = new THREE.Mesh(pg); this.bp.visible = false; this.group.add(this.bp);
    this.cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0, far);
    this.cam.rotation.x = Math.PI / 2; this.group.add(this.cam);
    this.dm = new THREE.MeshDepthMaterial();
    this.dm.userData.darkness = { value: 1.6 };
    this.dm.onBeforeCompile = sh => {
      sh.uniforms.darkness = this.dm.userData.darkness;
      sh.fragmentShader = 'uniform float darkness;\n' + sh.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'gl_FragColor = vec4( vec3( 0.0 ), ( 1.0 - fragCoordZ ) * darkness );');
    };
    this.dm.depthTest = this.dm.depthWrite = false;
    this.hb = new THREE.ShaderMaterial(HorizontalBlurShader); this.hb.depthTest = false;
    this.vb = new THREE.ShaderMaterial(VerticalBlurShader); this.vb.depthTest = false;
  }
  blurPass(amount) {
    const r = this.r, bp = this.bp; bp.visible = true;
    bp.material = this.hb; this.hb.uniforms.tDiffuse.value = this.rt.texture; this.hb.uniforms.h.value = amount / 256;
    r.setRenderTarget(this.rtb); r.render(bp, this.cam);
    bp.material = this.vb; this.vb.uniforms.tDiffuse.value = this.rtb.texture; this.vb.uniforms.v.value = amount / 256;
    r.setRenderTarget(this.rt); r.render(bp, this.cam);
    bp.visible = false;
  }
  update(scene, hide = []) {
    const r = this.r, bg = scene.background, fog = scene.fog, cc = r.getClearAlpha(), tm = r.toneMapping;
    scene.background = null; scene.fog = null; scene.overrideMaterial = this.dm;
    hide.forEach(o => o.visible = false); this.plane.visible = false;
    r.setClearAlpha(0); r.toneMapping = THREE.NoToneMapping;
    r.setRenderTarget(this.rt); r.clear(); r.render(scene, this.cam);
    scene.overrideMaterial = null;
    this.blurPass(this.blur); this.blurPass(this.blur * .4);
    r.setRenderTarget(null); r.setClearAlpha(cc); r.toneMapping = tm;
    scene.background = bg; scene.fog = fog; this.plane.visible = true; hide.forEach(o => o.visible = true);
  }
}

export function fitCanvas(r, el, cam, comp, after) {
  const fn = () => {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix();
    comp && comp.setSize(w, h); after && after(w, h);
  };
  new ResizeObserver(fn).observe(el); onTier(fn); fn();
  return fn;
}
