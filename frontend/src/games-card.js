import { h } from './dom.js';
import { fillOf, hoursOf, isEndless, LEVEL, levelOf, metalOf, platformOf } from './games-model.js';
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
  const el = h('span', { class: `gc-art ${cls}`, style: `background-color:${ground};--fit:${Math.min(30, 118 / Math.max(longest, title.length / 3.4, 4)).toFixed(1)}cqw` });
  el.innerHTML = `<svg viewBox="0 0 200 300" preserveAspectRatio="xMidYMax slice" stroke="${shape}">${SHAPES[(n >>> 4) % SHAPES.length]}</svg>`;
  el.append(h('span', { class: 'gc-word' }, title));
  return el;
}

/** Oyunun ön yüzü: kapak, yoksa ya da yüklenemezse çizilmiş kart. */
export function picture(item, cls = '') {
  if (!item.cover) return drawn(item.title, cls);
  return h('img', { class: cls, alt: '', src: item.cover, draggable: 'false', decoding: 'async', onerror: (e) => e.target.replaceWith(drawn(item.title, cls)) });
}

/** Bir oyun kartı. paint() kaydın yeni hâlini gösterir; kart yeniden kurulmadığı için renk yumuşakça ilerler. */
export function createCard(onpress) {
  const pic = h('span', { class: 'gc-pic' });
  const label = h('i', { class: 'gc-label' });
  const rear = h('span', { class: 'gc-face gc-rear' });
  const body = h('span', { class: 'gc-body' }, h('span', { class: 'gc-face gc-front' }, pic, h('i', { class: 'gc-glare' })), rear);
  const el = h('button', { type: 'button', class: 'gc', onclick: () => onpress?.() }, body);
  let drawnFor = null;
  let last = null;

  el.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect();
    const [u, v] = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    el.classList.add('live');
    el.style.setProperty('--mx', u * 100);
    el.style.setProperty('--my', v * 100);
    if (calm.matches) return;
    el.style.setProperty('--ry', `${(u - 0.5) * 24}deg`);
    el.style.setProperty('--rx', `${(0.5 - v) * 20 * (el.classList.contains('back') ? -1 : 1)}deg`);
  });
  el.addEventListener('pointerleave', () => {
    el.classList.remove('live');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
  });

  return {
    el, body, rear,
    flip(on) { el.classList.toggle('back', on); el.setAttribute('aria-pressed', String(el.classList.contains('back'))); },
    paint(item) {
      const face = `${item.cover}|${item.title}`;
      if (face !== drawnFor) {
        drawnFor = face;
        pic.replaceChildren(picture(item, 'gc-pale'), picture(item, 'gc-full'), h('i', { class: 'gc-level' }, label), h('i', { class: 'gc-foil' }));
      }
      const { percent, label: text } = fillOf(item);
      const done = item.status === 'done';
      const endless = !done && isEndless(item);
      const level = levelOf(item);
      const metal = endless ? metalOf(level) : '';
      el.className = ['gc', done && 'done', endless && 'endless', metal, el.classList.contains('back') && 'back', el.classList.contains('live') && 'live'].filter(Boolean).join(' ');
      el.style.setProperty('--p', percent);
      el.style.setProperty('--next', Math.round(((hoursOf(item) % LEVEL) / LEVEL) * 100));
      label.textContent = text ?? `${hoursText(hoursOf(item))} saat`;
      label.hidden = done;
      el.setAttribute('aria-label', `${item.title}, kartı çevir`);
      el.setAttribute('aria-pressed', String(el.classList.contains('back')));
      paintRear(item);
      // Yeni seviyede ışık karttan bir kez geçer.
      if (endless && last?.id === item.id && last.level < level) {
        el.classList.add('up');
        setTimeout(() => el.classList.remove('up'), 950);
      }
      last = { id: item.id, level };
    },
  };

  /** Arka yüz: geniş görsel, saat, tarih, puan ve not. */
  function paintRear(item) {
    const hero = heroOf(item) || item.cover;
    const place = { steam: 'Steam', telefon: 'telefon' }[platformOf(item)];
    const kind = [item.genre, place].filter(Boolean).join(', ');
    rear.replaceChildren(
      hero ? h('img', { class: 'gc-wide', alt: '', src: hero, draggable: 'false', onerror: (e) => e.target.replaceWith(h('span', { class: 'gc-wide' }, drawn(item.title, ''))) })
        : h('span', { class: 'gc-wide' }, drawn(item.title, '')),
      h('b', {}, item.title),
      kind && h('em', {}, kind[0].toLocaleUpperCase('tr') + kind.slice(1)),
      h('span', { class: 'gc-big' }, hoursText(hoursOf(item)), h('small', {}, 'saat')),
      h('span', { class: 'gc-facts' },
        h('span', {}, h('i', {}, item.status === 'done' ? 'Bitirdim' : 'Eklediğim gün'), h('strong', {}, item.status === 'done' ? (item.finishedAt ? dayText(item.finishedAt) : 'Tarih yok') : dayText(item.createdAt))),
        item.rating > 0 && h('span', {}, h('i', {}, 'Puanım'), h('strong', {}, `${item.rating} / 5`))),
      item.note ? h('q', {}, item.note) : '');
  }
}
