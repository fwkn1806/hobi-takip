import { h } from './dom.js';
import './games-card.css';
import { hoursOf, levelOf, platformOf, TIERS } from './games-model.js';
import { heroOf } from './games-data.js';

export const calm = matchMedia('(prefers-reduced-motion: reduce)');
const oneDigit = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
const whole = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 });
/** 2,5 saat ama 134 saat: büyük sayıda küsurat gürültüdür. */
export const hoursText = (n) => (n >= 100 ? whole : oneDigit).format(n);
const day = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
export const dayText = (v) => day.format(new Date(typeof v === 'string' ? `${v}T12:00:00` : v));

/** Kart sırtı: tuş deseni ve yön tuşu. Sabit çizimdir. */
export const BACK = `<svg viewBox="0 0 174 264" preserveAspectRatio="xMidYMid slice"><defs><pattern id="gk" width="44" height="44" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M8 3h6v5h5v6h-5v5H8v-5H3V8h5z" fill="#f4652f"/><circle cx="33" cy="33" r="7" fill="none" stroke="#ff9d5c" stroke-width="3"/><circle cx="33" cy="11" r="2.4" fill="#ff9d5c"/><circle cx="11" cy="33" r="2.4" fill="#ff9d5c"/></pattern></defs><rect width="174" height="264" fill="#2b0f06"/><rect width="174" height="264" fill="url(#gk)"/><circle cx="87" cy="132" r="48" fill="#f4652f" stroke="#2b0f06" stroke-width="8"/><path d="M79 100h16a4 4 0 0 1 4 4v16h16a4 4 0 0 1 4 4v16a4 4 0 0 1-4 4H99v16a4 4 0 0 1-4 4H79a4 4 0 0 1-4-4v-16H59a4 4 0 0 1-4-4v-16a4 4 0 0 1 4-4h16v-16a4 4 0 0 1 4-4z" fill="#fff3dc"/><path d="M87 105l6 8H81zM87 159l6-8H81zM60 132l8-6v12zM114 132l-8-6v12z" fill="#f4652f"/><circle cx="87" cy="132" r="6" fill="#f4652f"/></svg>`;

// Kapağı olmayan oyun için: zemin, şekil rengi ve oyun kolundan dört şekil.
const INKS = [['#1f3fa6', '#4f77ea'], ['#0d5b52', '#23a08d'], ['#6d1f4f', '#c04b8c'], ['#7a2412', '#d9562f'], ['#3a2a7d', '#7b66d9'], ['#2c5a1f', '#67a63c']];
const SHAPES = [
  '<circle cx="100" cy="196" r="74" fill="none" stroke-width="26"/>',
  '<path d="M100 112l84 146H16z" fill="none" stroke-width="26" stroke-linejoin="round"/>',
  '<path d="M38 134l124 124M162 134L38 258" fill="none" stroke-width="30" stroke-linecap="round"/>',
  '<rect x="34" y="130" width="132" height="132" rx="8" fill="none" stroke-width="26"/>',
];
function hash(text) {
  let n = 7;
  for (const c of text) n = (n * 31 + c.codePointAt(0)) >>> 0;
  return n;
}
function drawn(title, cls) {
  const n = hash(title);
  const [ground, shape] = INKS[n % INKS.length];
  const longest = Math.max(...title.split(/\s+/).map((w) => w.length));
  const el = h('span', { class: `gc-art ${cls}`, style: `background-color:${ground};--fit:${Math.max(9.5, Math.min(30, 118 / Math.max(longest, title.length / 3.4, 4))).toFixed(1)}cqw` });
  el.innerHTML = `<svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMax slice" stroke="${shape}">${SHAPES[(n >>> 4) % SHAPES.length]}</svg>`;
  el.append(h('span', { class: 'gc-word' }, title));
  return el;
}

/** Oyunun ön yüzü: kapak, yoksa ya da yüklenemezse çizilmiş kart. */
export function picture(item, cls = '') {
  if (!item.cover) return drawn(item.title, cls);
  return h('img', { class: cls, alt: '', src: item.cover, draggable: 'false', decoding: 'async', onerror: (e) => e.target.replaceWith(drawn(item.title, cls)) });
}

const upper = (text) => text && text[0].toLocaleUpperCase('tr') + text.slice(1);
export const percentText = (n) => `%${oneDigit.format(n)}`;
export const scoreText = (n) => String(Math.round(n * 10) / 10); // Puan her sayfada yazıldığı gibi noktalıdır: 7.4

/**
 * Bir oyun kartı. paint(kayıt, { feats, number, playedAt }) kaydın yeni hâlini gösterir; oynama süresi arttıkça çerçevesi ve parıltısı gelişir.
 * rear: arka yüzü de olsun (çevrilebilen kart). follow: ışığı fareyle ya da parmakla izlenecek alan, verilmezse kartın kendisi.
 */
export function createCard({ onpress, rear: hasRear = false, follow } = {}) {
  const pic = h('span', { class: 'gc-pic' });
  const pips = h('span', { class: 'gc-pips' });
  const time = h('span', { class: 'gc-time' });
  const rear = hasRear && h('span', { class: 'gc-face gc-rear' });
  const body = h('span', { class: 'gc-body' },
    h('span', { class: 'gc-face gc-front' }, pic, h('i', { class: 'gc-foil' }), h('i', { class: 'gc-foil fine' }), h('span', { class: 'gc-plate' }, pips, time), h('i', { class: 'gc-crown' }), h('i', { class: 'gc-glare' })), rear);
  const el = h(onpress ? 'button' : 'span', { type: onpress && 'button', class: 'gc', onclick: () => onpress?.() }, body);
  let drawnFor = null;
  let last = null;

  const area = follow ?? el;
  area.addEventListener('pointermove', (e) => {
    // Parmakla ışık yalnızca elde tutulan kartta izlenir; listede kaydırmaya karışmaz.
    if (e.pointerType === 'touch' && !follow) return;
    const r = el.getBoundingClientRect();
    const at = (v, from, size) => Math.min(1, Math.max(0, (v - from) / size));
    const [u, v] = [at(e.clientX, r.left, r.width), at(e.clientY, r.top, r.height)];
    el.classList.add('live');
    el.style.setProperty('--mx', (u * 100).toFixed(1));
    el.style.setProperty('--my', (v * 100).toFixed(1));
    if (calm.matches) return;
    el.style.setProperty('--ry', `${((u - 0.5) * 26).toFixed(1)}deg`);
    el.style.setProperty('--rx', `${((0.5 - v) * 20).toFixed(1)}deg`);
  });
  const rest = () => {
    el.classList.remove('live');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  };
  area.addEventListener('pointerleave', rest);
  area.addEventListener('pointercancel', rest);

  /** Işık karttan bir kez geçer: seviye atlayınca ve oyun bitince. */
  function shine() {
    el.classList.remove('up');
    void el.offsetWidth;
    el.classList.add('up');
    setTimeout(() => el.classList.remove('up'), 1100);
  }

  /** Ekran okuyucuda ön yüzün adını kart söyler, arka yüz kendi yazılarıyla okunur. */
  let front = '';
  function say() {
    if (!onpress || !rear) return;
    if (el.classList.contains('back')) el.removeAttribute('aria-label'); else el.setAttribute('aria-label', `${front}, arkasını çevir`);
  }

  return {
    el, body, rear, shine,
    get flipped() { return el.classList.contains('back'); },
    flip(on) { el.classList.toggle('back', on); say(); },
    paint(item, { feats, number, playedAt } = {}) {
      const hours = hoursOf(item);
      const level = levelOf(hours);
      const face = `${item.cover}|${item.title}`;
      if (face !== drawnFor) { drawnFor = face; pic.replaceChildren(picture(item)); }
      const perfect = feats?.total > 0 && feats.done === feats.total;
      for (const [cls, on] of [['done', item.status === 'done'], ['sealed', !hours], ['perfect', perfect]]) el.classList.toggle(cls, on);
      if (el.dataset.tier !== TIERS[level].id) {
        el.dataset.tier = TIERS[level].id;
        pips.replaceChildren(...Array.from({ length: level }, () => h('i')));
      }
      time.textContent = hours ? `${hoursText(hours)} saat` : 'Yeni';
      front = `${item.title}, ${time.textContent}`;
      say();
      if (rear) paintRear(rear, item, { feats, number, playedAt, level });
      if (last?.id === item.id && (last.level < level || (last.status !== 'done' && item.status === 'done'))) shine();
      last = { id: item.id, level, status: item.status };
    },
  };
}

/** Kartın arkası: geniş görsel, saat, başarımlar, puan, bitirme tarihi ve not. */
function paintRear(rear, item, { feats, number, playedAt, level }) {
  const hero = heroOf(item) || item.cover;
  const place = { steam: 'Steam', telefon: 'telefon' }[platformOf(item)];
  const fact = (label, value) => h('span', { class: 'gc-fact' }, h('i', {}, label), h('strong', {}, value));
  const rarest = [...(feats?.best ?? [])].sort((a, b) => a.percent - b.percent).slice(0, 3);
  rear.classList.toggle('roomy', !feats?.total);
  rear.replaceChildren(...[
    h('span', { class: 'gc-wide' }, hero ? h('img', { alt: '', src: hero, draggable: 'false', onerror: (e) => e.target.replaceWith(drawn(item.title, '')) }) : drawn(item.title, '')),
    h('span', { class: 'gc-name' }, h('b', {}, item.title), h('em', {}, upper([item.genre, place].filter(Boolean).join(', ')) || `${TIERS[level].name} kart`)),
    h('span', { class: 'gc-sum' }, h('span', { class: 'gc-big' }, hoursText(hoursOf(item)), h('small', {}, 'saat')),
      item.rating > 0 && h('span', { class: 'gc-big gc-score' }, scoreText(item.rating), h('small', {}, 'puanım'))),
    feats?.total > 0 && h('span', { class: 'gc-feats' },
      h('span', { class: 'gc-fact' }, h('i', {}, 'Başarımlar'), h('strong', {}, feats.done === feats.total ? `${feats.total} başarımın hepsi` : `${feats.done} / ${feats.total}`)),
      h('span', { class: 'gc-bar' }, h('i', { style: `width:${(feats.done / feats.total) * 100}%` })),
      rarest.map((f) => h('span', { class: 'gc-feat' }, f.icon ? h('img', { alt: '', src: f.icon, draggable: 'false', onerror: (e) => e.target.replaceWith(h('i')) }) : h('i'), h('span', {}, f.name), h('strong', { 'aria-label': `Oyuncuların ${percentText(f.percent)} kadarında var` }, percentText(f.percent))))),
    item.status === 'done' ? fact('Bitirdim', item.finishedAt ? dayText(item.finishedAt) : 'Tarihini yazmadın') : fact('Eklediğim gün', dayText(item.createdAt)),
    playedAt > 0 && item.status !== 'done' && fact('Son oynadığım gün', dayText(playedAt)),
    item.note && h('q', {}, item.note),
    number && h('span', { class: 'gc-no' }, `${TIERS[level].name} kart`, h('i', {}, `No. ${String(number).padStart(3, '0')}`)),
  ].filter(Boolean));
}
