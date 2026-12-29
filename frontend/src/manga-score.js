import { h } from './dom.js';
import { ASPECTS } from './model.js';
import { scoreField } from './score-field.js';

const WORDS = [[9, 'Efsane'], [7, 'Çok iyi'], [5, 'Güzel'], [3, 'İdare eder'], [0, 'Vakit kaybı']];
export const wordFor = (score) => (score ? WORDS.find(([min]) => score >= min)[1] : 'Puan vermedin');

/** Verilen ayrıntı puanlarının ortalaması; boş bırakılanlar sayılmaz. */
export function averageOf(scores) {
  const given = scores.filter(Boolean);
  return given.length ? Math.round((given.reduce((a, b) => a + b, 0) / given.length) * 10) / 10 : 0;
}

const R = 74;
const corner = (i, r) => {
  const a = (i * 72 - 90) * (Math.PI / 180);
  return [Math.cos(a) * r, Math.sin(a) * r].map((v) => v.toFixed(1));
};
const shape = (r) => ASPECTS.map((_, i) => corner(i, r).join()).join(' ');
const FLOWER = `${ASPECTS.map((_, i) => `<circle cx="${corner(i, 5)[0]}" cy="${corner(i, 5)[1]}" r="4.1"/>`).join('')}<circle class="heart" r="2.4"/>`;
const NAMES = [[0, -90], [84, -38], [54, 86], [-54, 86], [-84, -38]];

/** Beş yönlü mürekkep çizimi: verilen her puan köşesine doğru açan bir erik çiçeğidir. */
function drawChart(scores) {
  const given = scores.map((s, i) => [s, i]).filter(([s]) => s);
  const points = given.map(([s, i]) => corner(i, (s / 10) * R));
  return `<svg viewBox="-118 -106 236 204"><defs><filter id="ink-edge" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="2" seed="4"/><feDisplacementMap in="SourceGraphic" scale="3.4"/></filter></defs>
    <g class="web">${[2.5, 5, 7.5, 10].map((n) => `<polygon points="${shape((n / 10) * R)}"/>`).join('')}${ASPECTS.map((_, i) => `<path d="M0 0L${corner(i, R).join(' ')}"/>`).join('')}</g>
    ${points.length > 1 ? `<polygon class="wash" filter="url(#ink-edge)" points="${points.map((p) => p.join()).join(' ')}"/>` : ''}
    ${points.map((p) => `<g class="bloom" transform="translate(${p.join(' ')})">${FLOWER}</g>`).join('')}
    ${ASPECTS.map((name, i) => `<text x="${NAMES[i][0]}" y="${NAMES[i][1]}"${scores[i] ? '' : ' class="none"'}>${name}</text>`).join('')}</svg>`;
}

/**
 * Manganın puanı: genel puan ve beş ayrıntı. Genel puan ayrıntıların ortalamasıdır;
 * elle yazılırsa öyle kalır ve ortalamaya dönme düğmesi çıkar.
 */
export function mangaScore(item) {
  const scores = [...(item.scores ?? ASPECTS.map(() => 0))];
  let own = item.rating > 0 && averageOf(scores) > 0 && item.rating !== averageOf(scores);

  const chart = h('div', { class: 'rate-chart', 'aria-hidden': 'true' });
  const word = h('span', { class: 'rate-word' });
  const hint = h('p', { class: 'rate-hint' });
  const back = h('button', { type: 'button', class: 'quiet', onclick: () => { own = false; draw(); overall.focus(); } }, 'Ortalamayı kullan');
  const overall = scoreField({
    label: 'Genel puan', oninput: () => { own = overall.value > 0 && averageOf(scores) > 0; draw(); },
    arrange: ({ number, slide, name }) => h('div', { class: 'rate-all' },
      h('div', { class: 'rate-num' }, number, h('span', { 'aria-hidden': 'true' }, '/ 10')),
      h('div', {}, h('div', { class: 'rate-line' }, name, word), slide)),
  });
  const parts = ASPECTS.map((label, i) => {
    const field = scoreField({
      label, wrong: '0-10 arası yaz', oninput: () => { scores[i] = field.value; draw(); },
      arrange: ({ number, slide, name }) => h('div', { class: 'rate-part' }, name, slide, number),
    });
    field.value = scores[i];
    return field;
  });

  function draw() {
    const average = averageOf(scores);
    if (!own && average) overall.value = average;
    own &&= average > 0 && overall.value !== average;
    chart.innerHTML = drawChart(scores);
    word.textContent = wordFor(overall.value);
    hint.textContent = own ? `Kendin yazdın. Ayrıntıların ortalaması ${average}.` : average ? 'Ayrıntıların ortalaması.' : 'Ayrıntıları doldurursan kendiliğinden hesaplanır.';
    back.hidden = !own;
  }
  overall.value = item.rating;
  draw();

  return {
    el: h('div', { class: 'rate', role: 'group', 'aria-label': 'Puanım' }, overall.el, h('div', { class: 'rate-note' }, hint, back), chart,
      h('div', { class: 'rate-parts' }, parts.map((p) => p.el))),
    value: () => ({ rating: overall.value, scores: [...scores] }),
    check: () => [overall, ...parts].every((field) => field.check()),
  };
}
