import { ITEMS, KIND, CATS, REFD, byId, shp, dims, defIdx, facts, cmpText, bestIdx, sizeLabel, money, num, P, rng } from './data.js';
import { Q } from './gfx/core.js';

const $ = id => document.getElementById(id);
const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const has3 = (() => { try { return !!document.createElement('canvas').getContext('webgl2'); } catch (e) { return false; } })();
document.documentElement.dataset.q = Q.name;
let uid = 0;

/* ---------- Desenhos 2D (modo Medidas) ---------- */
function draw2(it) {
  if (it.k == 'acai') return acaiSvg();
  if (it.k == 'burger') return burgerSvg(it.v);
  const id = 'cp' + (++uid);
  if (shp(it) == 'round') return `<circle cx=".04" cy=".05" r="1" fill="var(--sh)"/><clipPath id="${id}"><circle r="1"/></clipPath><image href="${it.f}" x="-1" y="-1" width="2" height="2" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>`;
  if (it.k == 'marmita') return `<rect x="-.96" y="-.93" width="2" height="2" rx=".14" fill="var(--sh)"/><rect x="-1" y="-1" width="2" height="2" rx=".14" fill="url(#gT)"/><clipPath id="${id}"><rect x="-.88" y="-.88" width="1.76" height="1.76" rx=".1"/></clipPath><image href="${it.f}" x="-.88" y="-.88" width="1.76" height="1.76" clip-path="url(#${id})" preserveAspectRatio="none"/>`;
  return `<rect x="-.96" y="-.93" width="2" height="2" rx=".08" fill="var(--sh)"/><clipPath id="${id}"><rect x="-1" y="-1" width="2" height="2" rx=".08"/></clipPath><image href="${it.f}" x="-1" y="-1" width="2" height="2" clip-path="url(#${id})" preserveAspectRatio="none"/>`;
}
function acaiSvg() {
  const r = rng(43);
  let s = '<ellipse rx=".46" ry=".035" fill="var(--sh)"/><path d="M-.4804 -.86L.4804 -.86L.36 0L-.36 0Z" fill="#4a174f"/><path d="M-.4328 -.52L.4328 -.52L.4216 -.44L-.4216 -.44Z" fill="#efe3cc"/><path d="M-.48 -.86Q0 -1.08 .48 -.86Z" fill="#5a1d60"/>';
  for (let i = 0; i < 20; i++) s += `<circle cx="${P(-.36 + r() * .72)}" cy="${P(-.97 + r() * .09)}" r=".022" fill="#b98546"/>`;
  s += [[-.25, -.93, '#3f4f8f'], [.02, -.99, '#d42a3d'], [.26, -.92, '#3f4f8f'], [-.1, -.95, '#2a1a2e'], [.15, -.93, '#d42a3d']].map(([x, y, c]) => `<ellipse cx="${x}" cy="${y}" rx=".06" ry=".045" fill="${c}"/>`).join('');
  return s + '<path d="M-.5 -1L.5 -1L.36 0L-.36 0Z" fill="rgba(255,255,255,.12)" stroke="rgba(255,255,255,.75)" stroke-width="1.4" vector-effect="non-scaling-stroke"/><rect x="-.52" y="-1.015" width="1.04" height=".03" rx=".01" fill="rgba(255,255,255,.85)"/>';
}
function burgerSvg(v) {
  const br = v == 'brioche', b1 = br ? '#c97a2a' : '#b8682a', b2 = br ? '#b06a24' : '#9e5a20', wave = y => `M-.53 ${y}Q-.44 ${P(y - .07)} -.35 ${y}T-.17 ${y}T.01 ${y}T.19 ${y}T.37 ${y}T.53 ${y}L.5 ${P(y - .06)}H-.5Z`;
  let s = `<ellipse rx=".54" ry=".035" fill="var(--sh)"/><rect x="-.47" y="-.2" width=".94" height=".2" rx=".07" fill="${b2}"/>`;
  if (br) s += `<path d="${wave(-.19)}" fill="#5aa335"/><rect x="-.5" y="-.47" width="1" height=".23" rx=".08" fill="#3b1c0e"/><rect x="-.5" y="-.53" width="1" height=".07" rx=".03" fill="#d8700f"/><path d="M-.36 -.47h.1l-.05 .09zM.06 -.47h.12l-.06 .12zM.32 -.47h.1l-.05 .07z" fill="#d8700f"/><rect x="-.48" y="-.575" width=".96" height=".05" rx=".02" fill="#7a2a18"/>`;
  else s += `<rect x="-.5" y="-.42" width="1" height=".22" rx=".08" fill="#3b1c0e"/><rect x="-.5" y="-.465" width="1" height=".05" fill="#f2a514"/><path d="M-.3 -.42h.1l-.05 .06zM.28 -.42h.13l-.06 .08z" fill="#f2a514"/><path d="${wave(-.46)}" fill="#5aa335"/><rect x="-.45" y="-.58" width=".9" height=".06" rx=".03" fill="#c2261a"/>`;
  s += `<path d="M-.5 -.56Q-.52 -1 0 -1Q.52 -1 .5 -.56Z" fill="${b1}"/>`;
  if (!br) s += [[-.3, -.75], [-.15, -.86], [0, -.92], [.16, -.85], [.3, -.74], [-.05, -.72], [.12, -.68], [-.22, -.64], [.36, -.63], [-.38, -.66]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx=".028" ry=".014" fill="#f3e3bd"/>`).join('');
  return s;
}
function fork(f) { return `<path d="M-.32 -1.9L-.78 8.7Q0 9.7 .78 8.7L.32 -1.9Z" fill="${f}"/><rect x="-.32" y="-4" width=".64" height="2.3" fill="${f}"/><path d="M-1.3 -6Q-1.3 -4.1 -.32 -3.8L.32 -3.8Q1.3 -4.1 1.3 -6Z" fill="${f}"/>${[0, 1, 2, 3].map(i => `<rect x="${P(-1.26 + i * .7)}" y="-9.5" width=".42" height="3.8" rx=".2" fill="${f}"/>`).join('')}`; }
function phone(sh) { return (sh ? '<rect x="-3.2" y="-7.15" width="7" height="15" rx="1.1" fill="var(--sh)"/>' : '') + '<rect x="-3.5" y="-7.5" width="7" height="15" rx="1.1" fill="#0b0b0d" stroke="#3a3a40" stroke-width=".12"/><rect x="-3.15" y="-7.15" width="6.3" height="14.3" rx=".8" fill="url(#gS)"/><rect x="-.9" y="-6.75" width="1.8" height=".5" rx=".25" fill="#0b0b0d"/>'; }
function refSvg(k, v) {
  if (k == 'lata' && v == 'top') return '<circle cx=".3" cy=".35" r="3.3" fill="var(--sh)"/><circle r="3.3" fill="url(#gM)"/><circle r="2.85" fill="#c3c8ce" stroke="#8f979f" stroke-width=".07"/><ellipse cy="1.35" rx="1" ry=".5" fill="#7f8891"/><rect x="-.75" y="-2" width="1.5" height="2.6" rx=".6" fill="#aeb5bd" stroke="#858d95" stroke-width=".06"/><circle r=".25" fill="#98a0a8"/>';
  if (k == 'lata') return '<ellipse rx="3.6" ry=".35" fill="var(--sh)"/><path d="M-2.7 -12.2L2.7 -12.2L3.3 -11.4L3.3 -.6L2.8 0L-2.8 0L-3.3 -.6L-3.3 -11.4Z" fill="url(#gMs)"/><rect x="-3.3" y="-10.3" width="6.6" height="9.6" fill="#c9222a"/><path d="M-3.3 -4.6Q0 -6.6 3.3 -5.2" stroke="#fff" stroke-width=".45" fill="none"/><rect x="-2.3" y="-11.3" width=".6" height="10.6" fill="#fff" opacity=".3"/>';
  if (k == 'garfo') return `<g transform="translate(.3 .35)">${fork('var(--sh)')}</g>${fork('url(#gF)')}`;
  return v == 'side' ? `<ellipse rx="3.7" ry=".32" fill="var(--sh)"/><g transform="translate(0 -7.5)">${phone(0)}</g>` : phone(1);
}

let cur = byId.calabresa, si = defIdx(cur), rk = 'garfo', qn = 1, tab = 'Todos', L = null, cart = [], lw = 0, mode = has3 ? '3d' : '2d', viewer = null;
const st = $('st');
function render() {
  const kd = KIND[cur.k], v = kd.view;
  if (!kd.refs.includes(rk)) rk = kd.refs[0];
  const D = cur.s.map(dims), fw = Math.max(...D.map(d => d[0])), fh = Math.max(...D.map(d => d[1]));
  const rd = REFD[rk][v], m = 1.6, gap = 2.6, ex = v == 'side' ? 2.4 : 0;
  const Hc = Math.max(fh, rd[1]), W0 = m + ex + fw + gap + rd[0] + m, cw = st.clientWidth || 320, ln = REFD[rk].n.length;
  let W = W0, fs = 14 * W / cw;
  for (let k = 0; k < 3; k++) { W = W0 + Math.max(0, ln * .3 * fs - rd[0] / 2 - m + .6); fs = 14 * W / cw; }
  const H = m + Hc + 1 + fs * 1.6, cx = m + ex + fw / 2, rx = m + ex + fw + gap + rd[0] / 2, base = m + Hc, cy = v == 'top' ? m + Hc / 2 : base, ty = base + .9 + fs;
  L = { v, cx, cy, base, ty, fs, fw };
  st.setAttribute('viewBox', `0 0 ${P(W)} ${P(H)}`); st.style.fontSize = P(fs) + 'px';
  st.innerHTML = `<g transform="translate(${P(rx)} ${P(cy)})">${refSvg(rk, v)}</g><g id="fg">${draw2(cur)}</g><g id="gh" fill="none" stroke="currentColor" stroke-opacity=".5"></g><g id="dm" stroke="currentColor" stroke-opacity=".75" fill="none"></g><text id="dt" x="${P(cx)}" y="${P(ty)}" text-anchor="middle"></text><text x="${P(rx)}" y="${P(ty)}" text-anchor="middle">${REFD[rk].n}</text>`;
}
function paint() {
  const s = cur.s[si], [w, h] = dims(s), { v, cx, cy, base, fs, fw } = L, px = fs / 14, rnd = shp(cur) == 'round';
  $('fg').style.transform = v == 'top' ? `translate(${P(cx)}px,${P(cy)}px) scale(${P(w / 2)},${P(h / 2)})` : `translate(${P(cx)}px,${P(base)}px) scale(${P(w)},${P(h)})`;
  const gh = $('gh'); gh.setAttribute('stroke-width', P(1.4 * px)); gh.setAttribute('stroke-dasharray', `${P(5 * px)} ${P(4 * px)}`);
  gh.innerHTML = cur.s.map((o, i) => {
    if (i == si) return ''; const [a, b] = dims(o);
    if (v == 'top') return rnd ? `<circle cx="${P(cx)}" cy="${P(cy)}" r="${P(a / 2)}"/>` : `<rect x="${P(cx - a / 2)}" y="${P(cy - b / 2)}" width="${a}" height="${b}" rx="${P(a * .06)}"/>`;
    if (cur.k == 'burger') return `<rect x="${P(cx - a / 2)}" y="${P(base - b)}" width="${a}" height="${b}" rx="${P(a * .22)}" ry="${P(b * .2)}"/>`;
    return `<path d="M${P(cx - a / 2)} ${P(base - b)}L${P(cx + a / 2)} ${P(base - b)}L${P(cx + .36 * a)} ${P(base)}L${P(cx - .36 * a)} ${P(base)}Z"/>`;
  }).join('');
  const dm = $('dm'), t = .7; dm.setAttribute('stroke-width', P(1.4 * px));
  if (v == 'top') { const y = base + .45; dm.innerHTML = `<path d="M${P(cx - w / 2)} ${P(y)}H${P(cx + w / 2)}M${P(cx - w / 2)} ${P(y - t / 2)}v${t}M${P(cx + w / 2)} ${P(y - t / 2)}v${t}"/>`; $('dt').textContent = rnd ? `Ø ${num(w)} cm` : `${num(w)} × ${num(h)} cm`; }
  else { const x = cx - fw / 2 - 1.2; dm.innerHTML = `<path d="M${P(x)} ${P(base)}V${P(base - h)}M${P(x - t / 2)} ${P(base)}h${t}M${P(x - t / 2)} ${P(base - h)}h${t}"/>`; $('dt').textContent = `Altura ${num(h)} cm`; }
  $('pr').textContent = money(s.p);
  $('fx').innerHTML = facts(cur, s).map(([a, b]) => `<div><span>${a}</span><b>${b}</b></div>`).join('');
  $('cp').innerHTML = cmpText(cur, si);
  for (const b of $('sz').children) b.setAttribute('aria-pressed', b.dataset.i == si);
  for (const b of $('rf').children) b.setAttribute('aria-pressed', b.dataset.r == rk);
  $('qn').textContent = qn;
  if (viewer) viewer.show(cur, si, rk);
  const mv = $('mv'), src = `modelos/${cur.id}-${si}.glb`; if (mv.getAttribute('src') != src) mv.setAttribute('src', src);
}
function chips() {
  const be = bestIdx(cur);
  $('sz').innerHTML = cur.s.map((o, i) => `<button class="chip" data-i="${i}" aria-pressed="false">${o.t}<small>${money(o.p)}</small>${i == be ? '<span class="best">Rende mais</span>' : ''}</button>`).join('');
  $('rf').innerHTML = KIND[cur.k].refs.map(k => `<button class="chip sm" data-r="${k}" aria-pressed="false">${REFD[k].c}</button>`).join('');
  $('cat').textContent = cur.c; $('nm').textContent = cur.n; $('ds').textContent = cur.d;
}
function card(it) {
  const rd = shp(it) == 'round' || it.k == 'acai';
  return `<button class="card" data-id="${it.id}" aria-current="${it == cur}"><span class="ph"><img src="${it.f}" alt="" loading="lazy" decoding="async"${rd ? ' class="rd"' : ''}><span class="tag">${it.s.length} tamanhos</span></span><span class="cb"><span class="h">${it.n}</span><span class="d">${it.d}</span><span class="cf"><b><small>a partir de</small>${money(it.s[0].p)}</b><span class="go">Ver tamanho</span></span></span></button>`;
}
function list() {
  $('tb').innerHTML = CATS.map(c => `<button data-c="${c}" aria-pressed="${c == tab}">${c}</button>`).join('');
  $('ls').innerHTML = ITEMS.filter(i => tab == 'Todos' || i.c == tab).map(card).join('');
}
function select(id) { cur = byId[id]; si = defIdx(cur); rk = KIND[cur.k].refs[0]; qn = 1; render(); chips(); paint(); for (const b of $('ls').children) b.setAttribute('aria-current', b.dataset.id == id); }
const goSize = () => $('tamanho').scrollIntoView({ behavior: RM ? 'auto' : 'smooth' });

/* ---------- Pedido ---------- */
const total = () => cart.reduce((a, c) => a + byId[c.id].s[c.si].p * c.q, 0);
const msgText = () => 'Olá! Quero fazer um pedido:\n' + cart.map(c => { const it = byId[c.id], s = it.s[c.si]; return `- ${c.q}x ${it.n} (${s.t}): ${money(s.p * c.q)}`; }).join('\n') + `\nTotal: ${money(total())}\n\nNome:\nEndereço:\nForma de pagamento:`;
function bar() {
  const n = cart.reduce((a, c) => a + c.q, 0);
  $('bar').classList.toggle('on', n > 0);
  $('bc').textContent = money(total()); $('bt').textContent = n + (n == 1 ? ' item no pedido' : ' itens no pedido');
  $('cn').textContent = n; $('cb').setAttribute('aria-label', n ? `Seu pedido: ${n} ${n == 1 ? 'item' : 'itens'}, ${money(total())}` : 'Seu pedido: nenhum item');
}
function sheet() {
  if (!cart.length) { $('dl').classList.remove('on'); bar(); return; }
  $('dr').innerHTML = cart.map((c, i) => { const it = byId[c.id], s = it.s[c.si]; return `<div class="row"><div><b>${it.n}</b><small>${s.t} · ${money(s.p)}</small></div><div class="qty"><button data-k="${i}" data-a="-1" aria-label="Diminuir ${it.n}">−</button><span>${c.q}</span><button data-k="${i}" data-a="1" aria-label="Aumentar ${it.n}">+</button></div></div>`; }).join('');
  $('tt').textContent = money(total());
  const m = msgText(); $('msg').value = m; $('wa').href = 'https://wa.me/?text=' + encodeURIComponent(m);
  bar();
}
function openSheet() { if (!cart.length) { $('cardapio').scrollIntoView({ behavior: RM ? 'auto' : 'smooth' }); return; } sheet(); $('dl').classList.add('on'); $('dx').focus(); }
function flash(b, t) { const o = b.textContent; b.textContent = t; setTimeout(() => b.textContent = o, 1400); }

$('sz').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { si = +b.dataset.i; paint(); } });
$('rf').addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) { rk = b.dataset.r; render(); paint(); } });
$('qm').onclick = () => { qn = Math.max(1, qn - 1); $('qn').textContent = qn; };
$('qp').onclick = () => { qn = Math.min(20, qn + 1); $('qn').textContent = qn; };
$('ad').onclick = () => { const ex = cart.find(c => c.id == cur.id && c.si == si); ex ? ex.q += qn : cart.push({ id: cur.id, si, q: qn }); qn = 1; $('qn').textContent = 1; bar(); flash($('ad'), 'Adicionado'); };
$('tb').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { tab = b.dataset.c; list(); reveal(); } });
$('ls').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (!b) return; select(b.dataset.id); goSize(); });
$('bo').onclick = openSheet; $('cb').onclick = openSheet;
$('dx').onclick = () => { $('dl').classList.remove('on'); $('bo').focus(); };
$('dl').addEventListener('click', e => { if (e.target == $('dl')) $('dl').classList.remove('on'); });
document.addEventListener('keydown', e => { if (e.key == 'Escape' && $('dl').classList.contains('on')) $('dx').click(); });
$('dr').addEventListener('click', e => { const b = e.target.closest('[data-k]'); if (!b) return; const c = cart[+b.dataset.k]; c.q += +b.dataset.a; if (c.q < 1) cart.splice(+b.dataset.k, 1); sheet(); });
$('cpy').onclick = async () => { try { await navigator.clipboard.writeText($('msg').value); flash($('cpy'), 'Copiada'); } catch (e) { $('msg').select(); flash($('cpy'), 'Selecionada: copie com Ctrl+C'); } };
customElements.whenDefined('model-viewer').then(() => { const mv = $('mv'), b = $('ar'), up = () => { b.hidden = false; b.textContent = mv.canActivateAR ? 'Ver na sua mesa' : 'Abra no celular para ver na mesa'; b.disabled = !mv.canActivateAR; }; mv.addEventListener('load', up); up(); b.onclick = () => mv.activateAR(); });

function setMode(m) { mode = m; $('sg').classList.toggle('m3', m == '3d'); $('h3').hidden = m != '3d'; if (viewer) viewer.active = m == '3d'; for (const b of $('tg').querySelectorAll('[data-m]')) b.setAttribute('aria-pressed', b.dataset.m == m); if (m == '2d') { lw = 0; render(); paint(); } }
$('tg').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) setMode(b.dataset.m); });
new ResizeObserver(() => { const w = st.clientWidth; if (Math.abs(w - lw) < 2) return; lw = w; render(); paint(); }).observe(st);

/* ---------- Animações de entrada e efeito 3D nos cards ---------- */
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
function reveal() { document.querySelectorAll('[data-r]:not(.in), #ls .card:not(.in)').forEach((el, i) => { el.style.setProperty('--d', (i % 6) * 60 + 'ms'); io.observe(el); }); }
if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  $('ls').addEventListener('pointermove', e => { const c = e.target.closest('.card'); if (!c) return; const b = c.getBoundingClientRect(), x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height; c.style.setProperty('--rx', ((.5 - y) * 9).toFixed(2) + 'deg'); c.style.setProperty('--ry', ((x - .5) * 11).toFixed(2) + 'deg'); c.style.setProperty('--mx', (x * 100).toFixed(1) + '%'); c.style.setProperty('--my', (y * 100).toFixed(1) + '%'); });
  $('ls').addEventListener('pointerout', e => { const c = e.target.closest('.card'); if (c && !c.contains(e.relatedTarget)) { c.style.removeProperty('--rx'); c.style.removeProperty('--ry'); } });
}

/* ---------- Abertura ---------- */
let heroDish = null;
$('dv').onclick = () => { if (heroDish) { select(heroDish.it.id); goSize(); } };
const loadDone = () => { $('load').classList.add('done'); document.body.classList.add('ready'); };
setTimeout(loadDone, 9000);
async function start3d() {
  const { initHero } = await import('./gfx/hero.js');
  const { initViewer } = await import('./gfx/viewer.js');
  viewer = initViewer($('g3'), $('l3'));
  select(cur.id);
  const panels = [...document.querySelectorAll('.scn')];
  initHero({ canvas: $('fx'), section: $('cine'), stage: $('cs'), panels, labelBox: $('lbls'), onDish: d => { heroDish = d; $('dn').textContent = d.it.n; $('dz').textContent = sizeLabel(d.it, d.s); } })
    .then(loadDone, e => { console.error(e); loadDone(); });
}
list(); reveal(); bar();
if (has3) { setMode('3d'); start3d().catch(e => { console.error(e); document.body.classList.add('no3'); setMode('2d'); loadDone(); }); }
else { document.body.classList.add('no3'); $('tg').querySelector('.seg').hidden = true; setMode('2d'); select(cur.id); loadDone(); }
