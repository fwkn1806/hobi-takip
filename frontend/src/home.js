import '@fontsource/protest-revolution/latin-400.css';
import '@fontsource/protest-revolution/latin-ext-400.css';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/shrikhand/400.css';
import './home.css';
import { h } from './dom.js';
import { TYPES } from './model.js';
import { doorScene, master } from './ink.js';
import { BACK, picture } from './games-card.js';

const fmt = new Intl.NumberFormat('tr-TR');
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
  const objects = { kitap: manga(), oyun: hand(), muzik: record() };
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
