// Cardápio, medidas e textos. Tudo em centímetros.
export const P = n => +n.toFixed(3);
export const money = n => 'R$ ' + n.toFixed(2).replace('.', ',');
export const num = n => String(n).replace('.', ',');
export function rng(a) {
  return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// view: 'top' = medido por cima (largura × profundidade); 'side' = medido de lado (diâmetro × altura)
// base: tamanho em que o modelo 3D foi feito (o resto é escala)
export const KIND = {
  pizza: { view: 'top', sh: 'round', refs: ['garfo', 'lata', 'cel'], w: 'pizza' },
  burger: { view: 'side', refs: ['lata', 'cel'], w: 'carne' },
  sushi: { view: 'top', refs: ['lata', 'garfo', 'cel'], w: 'peças' },
  marmita: { view: 'top', sh: 'rect', refs: ['garfo', 'lata', 'cel'], w: 'comida' },
  porcao: { view: 'top', sh: 'round', refs: ['lata', 'garfo', 'cel'], w: 'batata' },
  acai: { view: 'side', refs: ['lata', 'cel'], w: 'açaí', base: [9, 11] }
};
const PZ = (a, b, c, d) => [{ t: 'Broto', d: 25, p: a, f: 4, sv: '1 pessoa' }, { t: 'Média', d: 30, p: b, f: 6, sv: '2 pessoas' }, { t: 'Grande', d: 35, p: c, f: 8, sv: '3 pessoas' }, { t: 'Família', d: 40, p: d, f: 12, sv: '4 a 5 pessoas' }];
// hambúrguer: a altura sai da proporção da própria foto (largura do pão × altura)
const BG = (ar, ws, ps) => ws.map((w, i) => ({ t: ['P', 'M', 'G'][i], w, h: +(w * ar).toFixed(1), q: [120, 150, 180][i], p: ps[i] }));
const MX = (a, b, c) => [{ t: 'P', w: 15, h: 11, q: 500, p: a, sv: '1 pessoa' }, { t: 'M', w: 18, h: 13, q: 750, p: b, sv: '1 com fome' }, { t: 'G', w: 21, h: 15, q: 1000, p: c, sv: '2 pessoas' }];
const PO = (a, b) => [{ t: 'Meia', d: 16, q: 300, p: a, sv: 'até 2 pessoas' }, { t: 'Inteira', d: 22, q: 600, p: b, sv: '3 a 4 pessoas' }];

export const ITEMS = [
  { id: 'calabresa', c: 'Pizzas', k: 'pizza', f: 'fotos/calabresa.jpg', n: 'Pizza calabresa', d: 'Calabresa, cebola, mussarela e orégano.', s: PZ(39.9, 52.9, 64.9, 76.9) },
  { id: 'tomate', c: 'Pizzas', k: 'pizza', f: 'fotos/tomate.jpg', n: 'Meio a meio da casa', d: 'Metade tomate, cebola e presunto; metade carne moída e cebola.', s: PZ(37.9, 49.9, 61.9, 72.9) },
  { id: 'carne', c: 'Pizzas', k: 'pizza', f: 'fotos/carne.jpg', n: 'Carne com azeitonas', d: 'Carne, linguiça, azeitonas pretas e mussarela.', s: PZ(41.9, 54.9, 67.9, 79.9) },
  { id: 'classico', c: 'Hambúrgueres', k: 'burger', f: 'fotos/hamburguer-classico.jpg', cut: { src: 'fotos/hamburguer-classico-recorte.png', w: 565, h: 558, bun: 434, cx: 295 }, n: 'Completo da casa', d: 'Blend bovino, bacon, queijo, cebola roxa, tomate e alface no pão brioche.', s: BG(558 / 434, [9, 10, 11], [26.9, 31.9, 36.9]) },
  { id: 'cheddar', c: 'Hambúrgueres', k: 'burger', f: 'fotos/hamburguer-cheddar.jpg', cut: { src: 'fotos/hamburguer-cheddar-recorte.png', w: 599, h: 441, bun: 466, cx: 290 }, n: 'Cheddar e bacon', d: 'Blend bovino, bacon, molho de cheddar e alface no pão brioche.', s: BG(441 / 466, [10, 11, 12], [24.9, 29.9, 34.9]) },
  { id: 'combinado', c: 'Sushi', k: 'sushi', sh: 'rect', f: 'fotos/sushi-combinado.jpg', n: 'Combinado salmão', d: 'Sashimi e niguiri de salmão, uramaki, hot roll e califórnia.', s: [{ t: '12 peças', w: 16, h: 9, q: 12, p: 44.9, sv: '1 pessoa' }, { t: '20 peças', w: 21, h: 12, q: 20, p: 64.9, sv: '2 pessoas' }, { t: '30 peças', w: 26, h: 15, q: 30, p: 89.9, sv: '3 pessoas' }] },
  { id: 'especial', c: 'Sushi', k: 'sushi', sh: 'round', f: 'fotos/sushi-barca.jpg', n: 'Barca especial', d: 'Sashimis de salmão, atum e peixe branco, com niguiris e uramakis variados.', s: [{ t: '40 peças', d: 30, q: 40, p: 119.9, sv: '2 a 3 pessoas' }, { t: '60 peças', d: 36, q: 60, p: 164.9, sv: '4 pessoas' }] },
  { id: 'mista', c: 'Marmitex', k: 'marmita', f: 'fotos/marmitex-mista.jpg', n: 'Marmitex mista', d: 'Arroz com feijão, linguiça, carne, frango grelhado e milho.', s: MX(21.9, 26.9, 32.9) },
  { id: 'frango', c: 'Marmitex', k: 'marmita', f: 'fotos/marmitex-frango.jpg', n: 'Marmitex de frango', d: 'Arroz branco, farofa e frango frito.', s: MX(18.9, 23.9, 29.9) },
  { id: 'batata', c: 'Porções', k: 'porcao', f: 'fotos/batata.jpg', n: 'Batata frita', d: 'Batata palito sequinha, com parmesão e salsinha.', s: PO(22.9, 36.9) },
  { id: 'crispy', c: 'Porções', k: 'porcao', f: 'fotos/batata-crispy.jpg', n: 'Fritas com cebola crispy', d: 'Batata ondulada, creme azedo, cebola crispy e cebolinha.', s: PO(26.9, 42.9) },
  { id: 'acai', c: 'Açaí', k: 'acai', f: 'fotos/acai.jpg', n: 'Açaí com frutas e granola', d: 'Açaí cremoso com granola, mirtilo, framboesa, amora e coco.', s: [{ t: '300 ml', w: 8, h: 9, q: 300, p: 14.9 }, { t: '500 ml', w: 9, h: 11, q: 500, p: 19.9 }, { t: '700 ml', w: 10, h: 12.5, q: 700, p: 25.9 }] }
];
export const byId = Object.fromEntries(ITEMS.map(i => [i.id, i]));
export const CATS = ['Todos', ...new Set(ITEMS.map(i => i.c))];
export const shp = it => it.sh || KIND[it.k].sh;
export const dims = s => s.d ? [s.d, s.d] : [s.w, s.h];
export const Qty = (it, s) => it.k == 'pizza' ? Math.PI * (s.d / 2) ** 2 : s.q;
export const defIdx = it => Math.min(it.s.length - 1, Math.floor(it.s.length / 2));
// escala do modelo 3D para um tamanho
export function scl(it, s) {
  const [w, h] = dims(s), b = KIND[it.k].base;
  if (KIND[it.k].view == 'top') return [w, 1, h];
  if (it.k == 'burger') return [w, w, w]; // foto em pé: escala uniforme (a altura vem da proporção da foto)
  return b ? [w / b[0], h / b[1], w / b[0]] : [w, h, w];
}
export function sizeLabel(it, s) {
  const [w, h] = dims(s);
  if (it.k == 'acai') return s.q + ' ml';
  if (it.k == 'burger' || shp(it) == 'round') return `Ø ${num(w)} cm`;
  return `${num(w)} × ${num(h)} cm`;
}
export function facts(it, s) {
  const sv = ['Serve', s.sv];
  switch (it.k) {
    case 'pizza': return [['Diâmetro', num(s.d) + ' cm'], ['Fatias', s.f], sv];
    case 'burger': return [['Diâmetro', num(s.w) + ' cm'], ['Altura', num(s.h) + ' cm'], ['Carne', s.q + ' g']];
    case 'sushi': return [['Peças', s.q], s.d ? ['Diâmetro', num(s.d) + ' cm'] : ['Caixa', `${num(s.w)} × ${num(s.h)} cm`], sv];
    case 'porcao': return [['Diâmetro', num(s.d) + ' cm'], ['Peso', s.q + ' g'], sv];
    case 'acai': return [['Copo', s.q + ' ml'], ['Altura', num(s.h) + ' cm'], ['Boca', num(s.w) + ' cm']];
    default: return [['Embalagem', `${s.w} × ${s.h} cm`], ['Peso', s.q >= 1000 ? num(s.q / 1000) + ' kg' : s.q + ' g'], sv];
  }
}
export function cmpText(it, i) {
  const s = it.s; if (s.length < 2) return '';
  const [a, b] = i > 0 ? [s[i - 1], s[i]] : [s[0], s[1]];
  const dq = Math.round((Qty(it, b) / Qty(it, a) - 1) * 100), dp = Math.round((b.p / a.p - 1) * 100);
  return `${b.t} × ${a.t}: <strong>${dq}% mais ${KIND[it.k].w}</strong> por ${dp}% a mais no preço.`;
}
export const bestIdx = it => it.s.reduce((bi, s, i, a) => Qty(it, s) / s.p > Qty(it, a[bi]) / a[bi].p ? i : bi, 0);
export const REFD = {
  lata: { top: [6.6, 6.6], side: [6.6, 12.2], n: 'Lata 350 ml', c: 'Lata 350 ml' },
  garfo: { top: [2.6, 19.2], n: 'Garfo 19 cm', c: 'Garfo' },
  cel: { top: [7, 15], side: [7, 15], n: 'Celular 15 cm', c: 'Celular' }
};
