import '@fontsource/protest-revolution/latin-400.css';
import '@fontsource/protest-revolution/latin-ext-400.css';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/sofia-sans-extra-condensed';
import './home.css';
import { h } from './dom.js';
import { TYPES } from './model.js';
import { doorScene, master } from './ink.js';
import { BACK, picture } from './games-card.js';
import { coverUrl, videoOf } from './music-model.js';

const fmt = new Intl.NumberFormat('tr-TR');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const TAGLINE = {
  kitap: 'Okuduklarım ve sıradakiler',
  oyun: 'Oynadıklarım ve bitirdiklerim',
  muzik: 'Dinlediklerim ve keşiflerim',
};

/** Hobinin öne çıkacak kayıtları: önce devam edenler, sonra en yeniler. Müzikte son eklenenler. */
function featured(items, type) {
  const list = items.filter((i) => i.type === type && i.status !== 'dropped');
  if (type === 'muzik') return list.sort((a, b) => b.createdAt - a.createdAt);
  return list.sort((a, b) =>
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

/* ---------- Oyun kartları ---------- */
/** Rafa dayalı üç koleksiyon kartı: ortada oynadığın oyun, yanlarda sonrakiler. Kartı olmayanın sırtı görünür. */
function hand() {
  const slots = ['hand-left', 'hand-right', 'hand-front'].map((cls) => h('span', { class: `hand-card ${cls}` }));
  const shown = [];
  return {
    el: h('span', { class: 'obj hand', 'aria-hidden': 'true' }, slots),
    update(list) {
      slots.forEach((slot, n) => {
        const item = list[[1, 2, 0][n]];
        const face = item ? `${item.cover}|${item.title}` : 'sirt';
        if (shown[n] === face) return;
        shown[n] = face;
        if (item) slot.replaceChildren(picture(item));
        else slot.innerHTML = BACK;
      });
    },
  };
}

/* ---------- Galaksi ---------- */
// Yıldızın çevresinde dönen altı gezegen: yörünge yarıçapı ve boy (nesne genişliğinin yüzdesi), başlangıç açısı, tur süresi (saniye).
const PLANETS = [[31, 14, 200, 52], [42, 20, 62, 84], [42, 16, 262, 84], [54, 26, 128, 130], [54, 18, 226, 130], [54, 21, 338, 130]];
const RAYS = Array.from({ length: 84 }, (_, i) => {
  const a = (i / 84) * Math.PI * 2;
  const wave = Math.abs(Math.sin(a * 3 + 0.6)) * 0.55 + Math.abs(Math.sin(i * 1.93)) * 0.45;
  const at = (r) => `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`;
  return `M${at(23)}L${at(25.5 + 14 * wave ** 1.6)}`;
}).join('');

/** Müzik sayfasının küçüğü: gezegenlerin yüzü son eklenen şarkıların kapaklarıdır. */
function cosmos() {
  const planets = PLANETS.map(([radius, size, angle, turn], n) => {
    const face = h('span', { class: `world world-${n}` });
    return { face, el: h('span', { class: 'orbit', style: `--r:${radius}cqw;--s:${size}cqw;--at:${angle}deg;--turn:${turn}s` }, h('span', { class: 'upright' }, face)) };
  });
  const sun = h('span', { class: 'sun' });
  sun.innerHTML = `<svg viewBox="-45 -45 90 90"><defs><radialGradient id="sun-core" cx=".42" cy=".4" r=".62"><stop offset="0" stop-color="#fffaf0"/><stop offset=".5" stop-color="#ffdca6"/><stop offset="1" stop-color="#ff9150"/></radialGradient></defs><path d="${RAYS}"/><circle r="20"/></svg>`;
  return {
    el: h('span', { class: 'obj cosmos', 'aria-hidden': 'true' }, h('span', { class: 'plane' },
      [31, 42, 54].map((r) => h('span', { class: 'lane', style: `--r:${r}cqw` })), sun, planets.map((p) => p.el))),
    update(list) {
      planets.forEach(({ face }, n) => {
        const video = list[n] && videoOf(list[n]);
        face.style.backgroundImage = video ? `url("${coverUrl(video)}")` : '';
      });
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
  const objects = { kitap: manga(), oyun: hand(), muzik: cosmos() };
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
          : type === 'muzik' && list.length ? `Son eklediğin: ${list[0].title}`
          : list[0]?.status === 'active' ? `${TYPES[type].status.active}: ${list[0].title}`
          : list.length ? `Rafta ${fmt.format(list.length)} kayıt`
          : 'Henüz kayıt yok, ilkini ekle';
      }
    },
  };
}
