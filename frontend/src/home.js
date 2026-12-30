import '@fontsource/protest-revolution/latin-400.css';
import '@fontsource/protest-revolution/latin-ext-400.css';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/sofia-sans-extra-condensed';
import './home.css';
import { h } from './dom.js';
import { TYPES } from './model.js';
import { flutter } from './flutter.js';
import { BACK, picture } from './games-card.js';
import { fillTable, readTable } from './games-model.js';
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

/* ---------- Resimli kapılar ---------- */
const files = import.meta.glob('./art/kapi-*.webp', { eager: true, query: '?url', import: 'default' });
const art = (name) => files[`./art/kapi-${name}.webp`];
/** Aynı tuvalden kesilmiş katman; küçük boyu telefonlar içindir. */
const layer = (name, width = 1254) => h('img', { class: `layer layer-${name}`, src: art(name), srcset: `${art(`${name}-k`)} ${Math.round(width * .56)}w, ${art(name)} ${width}w`, sizes: '(max-aspect-ratio: 1/1) 75vw, 42vw', alt: '', decoding: 'async', draggable: 'false' });
const small = matchMedia('(max-width: 700px)');

/** Kılıcını bileyen usta: ay arkasından doğar, atkı dalgalanır, el taşı kılıç boyunca iter ve kıvılcım çakar. */
function manga() {
  const scarf = flutter(art(small.matches ? 'atki-k' : 'atki'), { pin: 'right', reach: .075, hold: .2 });
  scarf.el.className = 'layer scarf-usta';
  return {
    el: h('span', { class: 'scene scene-usta', 'aria-hidden': 'true' }, layer('ay', 626), layer('dag', 1072), scarf.el,
      h('span', { class: 'smith' }, layer('usta'), h('span', { class: 'glint' }, h('i', {})), layer('kivilcim', 80), layer('kol', 375))),
    update: () => scarf.start(),
  };
}

/** Kart masasındaki oyuncu: önündeki üç kartta seçtiğin oyunlar durur, seçmediysen ortaya oynadığın, yanlara sonrakiler gelir. Oyunu olmayan kart kapalıdır. */
function gamer() {
  const scarf = flutter(art(small.matches ? 'atki-3-k' : 'atki-3'), { pin: 'right', reach: .075, hold: .2, beat: 2.9 });
  scarf.el.className = 'layer scarf-oyuncu';
  const cards = [0, 1, 2].map((n) => h('span', { class: `table-card table-card-${n}`, style: `background-image:url("${art('kart')}")` }, h('span', {})));
  const shown = [];
  return {
    el: h('span', { class: 'scene scene-oyuncu', 'aria-hidden': 'true' }, layer('gunes', 686),
      h('span', { class: 'gamer' }, scarf.el, layer('masa'), cards)),
    update(list, games) {
      scarf.start();
      const table = fillTable(readTable(games), list);
      cards.forEach((card, n) => {
        const item = table[n];
        const face = item ? `${item.cover}|${item.title}` : 'sirt';
        if (shown[n] === face) return;
        shown[n] = face;
        if (item) card.firstChild.replaceChildren(picture(item));
        else card.firstChild.innerHTML = BACK;
      });
    },
  };
}

const NOTES = ['M9 17.5a3.4 2.7 -18 1 1-1.6-2.3V3.4l11-2.2v13.6a3.4 2.7 -18 1 1-1.6-2.3V5.8L9 7.4z', 'M11 18a4 3.1 -20 1 1-1.8-2.7V1.2h1.8c.3 3.2 4.9 4.300 4.900 8.300 0 1.500-.600 2.700-1.300 3.700.300-3.300-1.400-4.500-3.600-5.200z'];
/** Avucunda küçük bir galaksi süzülen dinleyici: ortada son eklenen şarkı, çevresinde ondan öncekiler döner. */
function listener() {
  const scarf = flutter(art(small.matches ? 'atki-2-k' : 'atki-2'), { pin: 'left', reach: .07, hold: .2, beat: 3.1 });
  scarf.el.className = 'layer scarf-dinleyen';
  const planets = ['sun', 'moon moon-1', 'moon moon-2', 'moon moon-3', 'moon moon-4'].map((name) => h('span', { class: `planet ${name}` }, h('span', {}, h('i', {}))));
  const ring = (side) => {
    const el = h('span', { class: `ring ring-${side}` });
    const arc = (x, rx, ry) => `<path d="M${x} 28A${rx} ${ry} 0 0 ${side === 'back' ? 1 : 0} ${100 - x} 28"/>`;
    el.innerHTML = `<svg viewBox="0 0 100 56">${arc(1.5, 48.5, 24)}${arc(16, 34, 13)}</svg>`;
    return el;
  };
  const notes = [0, 1, 0].map((shape, n) => {
    const el = h('span', { class: `note note-${n}` });
    el.innerHTML = `<svg viewBox="0 0 20 21"><path d="${NOTES[shape]}"/></svg>`;
    return el;
  });
  return {
    el: h('span', { class: 'scene scene-dinleyen', 'aria-hidden': 'true' },
      ['a', 'b', 'c', 'd'].map((n) => h('i', { class: `star star-${n}` })),
      h('span', { class: 'palm' }, h('span', { class: 'palm-sky' }, ring('back'), planets, ring('front')), notes),
      h('span', { class: 'singer' }, scarf.el, layer('dinleyen'))),
    update(list) {
      scarf.start();
      planets.forEach((el, n) => {
        const video = list[n] && videoOf(list[n]);
        el.firstChild.style.backgroundImage = video ? `url("${coverUrl(video)}")` : '';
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
export function createHome({ signIn, go, arrange, account }) {
  // İki kelimelik ad iki satıra bölünür.
  const nameOf = (type) => TYPES[type].label.split(' ').map((w) => h('span', {}, w[0].toLocaleUpperCase('tr') + w.slice(1), ' '));
  let current = { user: undefined, items: null };
  const objects = { kitap: manga(), oyun: gamer(), muzik: listener() };
  const lines = {};

  // Kapı bir bağlantı olduğu için düğme içinde değil, üstünde durur.
  const plate = h('span', { class: 'door-plate', hidden: true }, h('button', { type: 'button', onclick: () => { const games = current.items.filter((i) => i.type === 'oyun'); arrange(games, featured(games, 'oyun')); } }, 'Kartları seç'));
  const doors = Object.keys(TYPES).flatMap((type) => {
    lines[type] = h('span', { class: 'door-line' });
    const door = h('a', {
      class: `door door-${type}`, href: `#${TYPES[type].slug}`,
      async onclick(e) {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault();
        const door = e.currentTarget;
        if (current.user === null && !(await signIn())) return;
        wipeTo(door, () => go(`#${TYPES[type].slug}`));
      },
      // Fare gezindikçe yakın ve uzak katmanlar farklı kayar.
      onpointermove(e) {
        if (e.pointerType !== 'mouse' || calm.matches) return;
        const r = e.currentTarget.getBoundingClientRect();
        e.currentTarget.style.setProperty('--px', ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3));
        e.currentTarget.style.setProperty('--py', ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3));
      },
      onpointerleave(e) { e.currentTarget.style.setProperty('--px', 0); e.currentTarget.style.setProperty('--py', 0); },
    },
    objects[type].el,
    h('span', { class: 'door-text' }, h('span', { class: 'door-name' }, nameOf(type)), lines[type]));
    return type === 'oyun' ? [door, plate] : [door];
  });

  const close = (run) => () => { document.getElementById('me-menu').hidePopover(); run(); };
  const backup = h('button', { type: 'button', onclick: close(account.save) }, 'Yedek indir');
  /** Hesap düğmesi: yedek ve çıkış onun menüsündedir. */
  function me(user) {
    const menu = h('div', { class: 'me-menu', id: 'me-menu', popover: 'auto' }, user.name && h('strong', {}, user.name),
      backup,
      h('button', { type: 'button', onclick: close(account.load) }, 'Yedek yükle'),
      user.name && h('button', { type: 'button', onclick: close(account.leave) }, 'Çıkış yap'));
    const face = h('button', { type: 'button', class: 'me', popovertarget: 'me-menu', 'aria-label': 'Hesabım' }, (user.name?.trim()[0] ?? 'H').toLocaleUpperCase('tr'));
    return [face, menu];
  }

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
          : me(user)));
      }
      current = { user, items };
      backup.hidden = !items?.length;
      const games = (items ?? []).filter((i) => i.type === 'oyun');
      plate.hidden = games.length < 2;
      for (const type of Object.keys(TYPES)) {
        const list = featured(items ?? [], type);
        objects[type].update(list, games);
        lines[type].textContent = !known ? '\u00a0'
          : !items ? TAGLINE[type]
          : type === 'muzik' && list.length ? `Son eklediğin: ${list[0].title}`
          : list[0]?.status === 'active' ? `${TYPES[type].status.active}: ${list[0].title}`
          : list.length ? `${fmt.format(list.length)} kayıt`
          : 'Henüz kayıt yok, ilkini ekle';
      }
    },
  };
}
