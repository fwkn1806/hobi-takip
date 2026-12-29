import { h } from './dom.js';
import { TYPES } from './model.js';
import { ticks } from './stats.js';

const fmt = new Intl.NumberFormat('tr-TR');

const tip = h('div', { class: 'tip', role: 'status', hidden: true });

function showTip(target, title, rows) {
  tip.replaceChildren(
    h('div', { class: 'tip-title' }, title),
    ...rows.map(([type, value, label]) =>
      h('div', { class: 'tip-row' }, type && h('i', { class: `key t-${type}` }), h('strong', {}, value), ` ${label}`)));
  if (!tip.isConnected) document.body.append(tip);
  tip.hidden = false;
  const r = target.getBoundingClientRect();
  const w = tip.offsetWidth;
  tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  tip.style.top = `${Math.max(8, r.top - tip.offsetHeight - 8)}px`;
}
export const hideTip = () => { tip.hidden = true; };

const table = (head, rows) => h('details', { class: 'table-view' },
  h('summary', {}, 'Tablo olarak göster'),
  h('div', { class: 'scroll' }, h('table', {},
    h('thead', {}, h('tr', {}, head.map((c) => h('th', { scope: 'col' }, c)))),
    h('tbody', {}, rows.map((r) => h('tr', {}, r.map((c, i) => (i ? h('td', {}, c) : h('th', { scope: 'row' }, c)))))))));

/** Zamana göre yığılmış sütunlar. types: sütunu oluşturan hobiler; name: grafiğin adı. */
export function timelineChart(timeline, width, types, name) {
  const H = 240, L = 32, T = 22, B = 26;
  const t = ticks(Math.max(...timeline.map((b) => b.sum)));
  const top = t.at(-1);
  const y = (v) => H - B - (v / top) * (H - B - T);
  const band = (width - L) / timeline.length;
  const bar = Math.min(24, band * 0.62);
  const every = Math.ceil(34 / band);

  const svg = h('svg', { viewBox: `0 0 ${width} ${H}`, width, height: H, role: 'group', 'aria-label': name },
    t.map((v) => [
      h('line', { x1: L, x2: width, y1: y(v), y2: y(v), class: v ? 'grid' : 'base' }),
      h('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end' }, fmt.format(v)),
    ]));

  timeline.forEach((b, i) => {
    const cx = L + band * (i + 0.5);
    const x = cx - bar / 2;
    const present = types.filter((k) => b.counts[k]);
    const show = () => showTip(hit, b.label, present.length
      ? present.map((k) => [k, fmt.format(b.counts[k]), TYPES[k].label.toLocaleLowerCase('tr')])
      : [[null, '0', 'kayıt']]);
    let acc = 0;
    const marks = present.map((k, n) => {
      const y1 = y(acc) - (n ? 2 : 0);
      acc += b.counts[k];
      const y0 = y(acc);
      const r = n === present.length - 1 ? Math.min(4, y1 - y0) : 0;
      return h('path', {
        class: `mark t-${k}`,
        d: `M${x} ${y1}V${y0 + r}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}V${y1}Z`,
      });
    });
    const hit = h('rect', {
      x: L + band * i, y: T, width: band, height: H - B - T, class: 'hit', tabindex: 0, role: 'img',
      'aria-label': `${b.label}: ${types.map((k) => `${b.counts[k]} ${TYPES[k].label.toLocaleLowerCase('tr')}`).join(', ')}`,
      onpointerenter: show, onfocus: show, onpointerleave: hideTip, onblur: hideTip,
    });
    svg.append(h('g', { class: 'col' }, marks, hit,
      b.sum > 0 && h('text', { x: cx, y: y(b.sum) - 7, 'text-anchor': 'middle', class: 'val' }, fmt.format(b.sum)),
      i % every === 0 && h('text', { x: cx, y: H - 7, 'text-anchor': 'middle' }, b.label)));
  });

  return h('div', {},
    types.length > 1 && h('div', { class: 'legend' }, types.map((k) => h('span', {}, h('i', { class: `swatch t-${k}` }), TYPES[k].label))),
    svg,
    table(['Dönem', ...types.map((k) => TYPES[k].label), ...(types.length > 1 ? ['Toplam'] : [])],
      timeline.map((b) => [b.label, ...types.map((k) => fmt.format(b.counts[k])), ...(types.length > 1 ? [fmt.format(b.sum)] : [])])));
}

/** Türlere göre yatay çubuklar; değerler çubuğun ucunda yazdığı için ayrı tablo gerekmez. */
export function genreChart(genres) {
  const max = Math.max(...genres.map((g) => g.count));
  return h('ul', { class: 'bars' }, genres.map((g) => h('li', {},
    h('span', { class: 'bar-name', title: g.name }, g.name),
    h('span', { class: 'bar-track' },
      h('i', { style: `width:${(g.count / max) * 100}%` }),
      h('b', {}, fmt.format(g.count))))));
}
