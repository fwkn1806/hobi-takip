import '@fontsource/protest-revolution/latin-400.css';
import '@fontsource/protest-revolution/latin-ext-400.css';
import '@fontsource/pixelify-sans/600.css';
import '@fontsource/shrikhand/400.css';
import './home.css';
import { h } from './dom.js';
import { TYPES } from './model.js';
import { doorScene, master } from './ink.js';

const fmt = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 });
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const TAGLINE = {
  kitap: 'Okuduklarım ve sıradakiler',
  oyun: 'Oynadıklarım ve bitirdiklerim',
  muzik: 'Dinlediklerim ve keşiflerim',
};

/** Hobinin öne çıkacak kayıtları: önce devam edenler, sonra en yeniler. */
function featured(items, type) {
  return items.filter((i) => i.type === type && i.status !== 'dropped').sort((a, b) =>
    (b.status === 'active') - (a.status === 'active') || b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
}

/* ---------- Dövüş kitapları ---------- */
// Üst üste yatan dikişli ciltler: genişlik ve soldan boşluk (yığın genişliğinin yüzdesi).
const MANUALS = [[66, 16], [78, 13], [72, 9], [88, 7], [94, 2]];

function manga() {
  const figure = h('span', { class: 'figure' });
  figure.innerHTML = `<svg viewBox="-64 -132 146 138">${master('#0a1020', '#c93a44')}</svg>`;
  const books = MANUALS.map(([w, x], n) => {
    const title = h('span', { class: 'manual-title' });
    const chapter = h('span', { class: 'manual-no' });
    return { title, chapter, el: h('span', { class: `manual manual-${n}`, style: `width:${w}cqw;margin-left:${x}cqw` }, title, chapter) };
  });
  return {
    el: h('span', { class: 'obj manuals', 'aria-hidden': 'true' }, figure, books.map((b) => b.el)),
    update(list) {
      books.forEach((b, n) => {
        const item = list[n];
        b.title.textContent = item?.title ?? '';
        b.chapter.textContent = item?.status === 'active' && item.progress ? String(item.progress) : '';
      });
    },
  };
}

/* ---------- Atari makinesi ---------- */
/** Harflerle çizilmiş piksel resmi SVG karelerine çevirir. */
function sprite(rows, colors) {
  return rows.flatMap((row, y) => [...row].map((c, x) =>
    (colors[c] ? `<rect x="${x}" y="${y}" width="1.05" height="1.05" fill="${colors[c]}"/>` : ''))).join('');
}
const HERO = sprite([
  '.y....y.',
  '..y..y..',
  '.yyyyyy.',
  'yywkywky',
  'yywkywky',
  'yyyyyyyy',
  '.yyrryy.',
  '..o..o..',
], { y: '#ffd23f', w: '#ffffff', k: '#1a0714', r: '#e2452f', o: '#f08a24' });
const CRYSTAL = sprite([
  '...p...',
  '..plp..',
  '..plp..',
  '.pplpp.',
  '.pplpp.',
  'ppplppp',
], { p: '#e14b8f', l: '#ffc2dc' });
const COIN = sprite(['.cc.', 'cwcc', 'cccc', '.cc.'], { c: '#ffd23f', w: '#fff6d1' });
const HILLS = [[0, 27, 9], [6, 24, 10], [14, 28, 8], [26, 25, 7], [31, 21, 10], [39, 26, 9], [50, 28, 12]]
  .map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${36 - y}" fill="#27408f"/>`).join('');
const STARS = [[5, 14], [13, 9], [24, 15], [36, 10], [45, 16], [55, 11], [58, 19]]
  .map(([x, y]) => `<rect x="${x}" y="${y}" width="1" height="1" fill="#9db7ff"/>`).join('');

// Sabit çizim; kullanıcı verisi buraya değil, aşağıda textContent ile eklenir.
const CABINET = `
<svg viewBox="0 0 100 128" aria-hidden="true">
  <rect x="8" y="3" width="84" height="125" rx="3" fill="#33091f"/>
  <rect x="13" y="3" width="74" height="125" fill="#5a1637"/>
  <rect x="11" y="6" width="78" height="19" rx="1.5" fill="#1a0714"/>
  <rect x="13" y="8" width="74" height="15" fill="#ffd23f"/>
  <rect x="13" y="8" width="74" height="4" fill="#ffe58a"/>
  <rect x="13" y="28" width="74" height="54" fill="#1a0714"/>
  <svg x="19" y="33" width="62" height="42" viewBox="0 0 62 42" shape-rendering="crispEdges">
    <rect width="62" height="42" fill="#141c4e"/>
    ${STARS}${HILLS}
    <rect y="35" width="62" height="7" fill="#1c7a4a"/><rect y="35" width="62" height="2" fill="#3fce7d"/>
    <g class="px-coin"><g transform="translate(62 17)">${COIN}</g></g>
    <g class="px-crystal"><g transform="translate(62 29)">${CRYSTAL}</g></g>
    <g class="px-hero"><g transform="translate(13 27)">${HERO}</g></g>
    <text class="px-hud" x="2.5" y="6.5"></text>
  </svg>
  <path d="M19 33h62l-20 0l-28 42h-14z" fill="#fff" opacity=".06"/>
  <path d="M8 84h84l5 13h-94z" fill="#f3e3c3"/><rect x="3" y="97" width="94" height="5" fill="#c9ae83"/>
  <ellipse cx="27" cy="91.5" rx="6.5" ry="2.6" fill="#33091f"/>
  <g class="stick"><rect x="25.8" y="80" width="2.4" height="11" fill="#33091f"/><circle cx="27" cy="79" r="4.4" fill="#e2452f"/><circle cx="25.6" cy="77.6" r="1.2" fill="#ff9d86"/></g>
  <ellipse cx="54" cy="92" rx="5" ry="2.8" fill="#17348a"/><ellipse class="btn" cx="54" cy="90.8" rx="5" ry="2.8" fill="#2f63e0"/>
  <ellipse cx="67" cy="90" rx="5" ry="2.8" fill="#a06f00"/><ellipse class="btn" cx="67" cy="88.8" rx="5" ry="2.8" fill="#ffd23f"/>
  <ellipse cx="80" cy="92" rx="5" ry="2.8" fill="#8d2415"/><ellipse class="btn" cx="80" cy="90.8" rx="5" ry="2.8" fill="#e2452f"/>
  <rect x="36" y="106" width="28" height="15" rx="1" fill="#33091f"/>
  <rect x="42" y="109" width="3" height="7" fill="#ffd23f"/><rect x="55" y="109" width="3" height="7" fill="#ffd23f"/>
</svg>`;

function arcade() {
  const marquee = h('span', { class: 'marquee' });
  const el = h('span', { class: 'obj arcade', 'aria-hidden': 'true' });
  el.innerHTML = CABINET;
  el.append(marquee);
  const hud = el.querySelector('.px-hud');
  return {
    el,
    update([game]) {
      marquee.textContent = game?.title ?? 'Oyna!';
      marquee.classList.toggle('long', marquee.textContent.length > 12);
      hud.textContent = game?.progress ? `${fmt.format(game.progress)} saat` : 'Başla';
    },
  };
}

/* ---------- Plak ---------- */
function record() {
  const title = h('span', { class: 'sleeve-title' });
  const by = h('span', { class: 'sleeve-by' });
  return {
    el: h('span', { class: 'obj record', 'aria-hidden': 'true' },
      h('span', { class: 'vinyl' }, h('span', { class: 'vinyl-label' })),
      h('span', { class: 'sleeve' }, title, by)),
    update([album]) {
      title.textContent = album?.title ?? '';
      by.textContent = album?.creator ?? '';
    },
  };
}

/* ---------- Kapı geçişi ---------- */
/** Seçilen kapının rengi ekranı kaplar, sayfa altında değişir, renk çekilir. */
async function wipeTo(door, go) {
  if (calm.matches) { go(); return; }
  const r = door.getBoundingClientRect();
  const sheet = h('div', { class: 'wipe', style: `background:${getComputedStyle(door).backgroundColor}` });
  document.body.append(sheet);
  const from = `inset(${r.top}px ${innerWidth - r.right}px ${innerHeight - r.bottom}px ${r.left}px)`;
  const ease = 'cubic-bezier(0.77, 0, 0.175, 1)';
  try {
    await sheet.animate({ clipPath: [from, 'inset(0px)'], opacity: [0, 1, 1] }, { duration: 380, easing: ease, fill: 'forwards' }).finished;
    go();
    await sheet.animate({ opacity: [1, 0] }, { duration: 200, easing: 'ease', fill: 'forwards' }).finished;
  } finally {
    sheet.remove();
  }
}

/* ---------- Sayfa ---------- */
/**
 * Giriş sayfası bir kez kurulur; veri geldikçe update() yalnızca yazıları değiştirir,
 * böylece sahne yarıda kesilip baştan oynamaz.
 */
export function createHome({ signIn, go }) {
  // İki kelimelik ad iki satıra bölünür.
  const nameOf = (type) => TYPES[type].label.split(' ').map((w) => h('span', {}, w[0].toLocaleUpperCase('tr') + w.slice(1), ' '));
  const backdrop = (type) => {
    const el = h('span', { class: 'backdrop', 'aria-hidden': 'true' });
    if (type === 'kitap') el.innerHTML = doorScene();
    return el;
  };
  let current = { user: undefined, items: null };
  const objects = { kitap: manga(), oyun: arcade(), muzik: record() };
  const lines = {};

  const doors = Object.keys(TYPES).map((type) => {
    lines[type] = h('span', { class: 'door-line' });
    return h('a', {
      class: `door door-${type}`, href: `#${TYPES[type].slug}`,
      async onclick(e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault();
        const door = e.currentTarget;
        if (current.user === null && !(await signIn())) return;
        wipeTo(door, () => go(`#${TYPES[type].slug}`));
      },
    },
    backdrop(type),
    h('span', { class: 'stand', 'aria-hidden': 'true' }, objects[type].el),
    h('span', { class: 'door-text' }, h('span', { class: 'door-name' }, nameOf(type)), lines[type]));
  });

  const side = h('div', { class: 'home-side' });
  const el = h('div', { class: 'home' },
    h('header', { class: 'home-bar' }, h('h1', {}, 'Hobi Takip'), side),
    h('main', { class: 'doors' }, doors));

  return {
    el,
    update({ user, items }) {
      const known = user === null || items;
      if (user !== current.user || !side.childElementCount) {
        side.replaceChildren(...(user === undefined ? [] : user === null
          ? [h('button', { type: 'button', class: 'home-signin', onclick: signIn }, 'Google ile giriş yap')]
          : [h('nav', { 'aria-label': 'Sayfalar' }, h('a', { href: '#raf' }, 'Tüm raf'), h('a', { href: '#istatistik' }, 'İstatistik'))]));
      }
      current = { user, items };
      for (const type of Object.keys(TYPES)) {
        const list = featured(items ?? [], type);
        objects[type].update(list);
        lines[type].textContent = !known ? '\u00a0'
          : !items ? TAGLINE[type]
          : list[0]?.status === 'active' ? `${TYPES[type].status.active}: ${list[0].title}`
          : list.length ? `Rafta ${fmt.format(list.length)} kayıt`
          : 'Henüz kayıt yok, ilkini ekle';
      }
    },
  };
}
