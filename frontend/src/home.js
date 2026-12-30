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
import { framedCover } from './cover.js';
import { clothCover } from './manga-parts.js';

const mouse = matchMedia('(hover: hover) and (pointer: fine)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const TAGLINE = {
  kitap: 'Okuduklarım ve sıradakiler',
  oyun: 'Oynadıklarım ve bitirdiklerim',
  muzik: 'Dinlediklerim ve keşiflerim',
};
const HEADS = {
  kitap: { active: 'Okumaya devam et', planned: 'Sırada bekleyenler', done: 'Son okudukların' },
  oyun: { active: 'Oynuyorum', planned: 'Sırada', done: 'Son bitirdiğin' },
};
const ENTER = { kitap: 'Mangalarıma gir', oyun: 'Oyunlarıma gir', muzik: 'Galaksime gir' };

/** Hobinin öne çıkacak kayıtları: önce devam edenler, sonra en yeniler. Müzikte son eklenenler. */
function featured(items, type) {
  const list = items.filter((i) => i.type === type && i.status !== 'dropped');
  if (type === 'muzik') return list.sort((a, b) => b.createdAt - a.createdAt);
  return list.sort((a, b) =>
    (b.status === 'active') - (a.status === 'active') || b.updatedAt - a.updatedAt || b.createdAt - a.createdAt);
}

/** Öne çıkanlardan aynı durumda olan ilk dördü ve onlara yakışan başlık. */
function shortlist(items, type) {
  const list = featured(items, type);
  if (type === 'muzik') return { head: 'Son eklediklerin', list: list.slice(0, 4) };
  const status = list[0]?.status;
  return { head: HEADS[type][status], list: list.filter((i) => i.status === status).slice(0, 4) };
}

/* ---------- Karakterler ---------- */
const files = import.meta.glob('./art/kapi-*.webp', { eager: true, query: '?url', import: 'default' });
const art = (name) => files[`./art/kapi-${name}.webp`];
/** Aynı tuvalden kesilmiş katman. Büyük boyu keskin ekranlar içindir. */
const layer = (name, width = 2006) => h('img', { class: `layer layer-${name}`, srcset: `${art(`${name}-k`)} ${Math.round(width * .688)}w, ${art(name)} ${width}w`, sizes: '(max-aspect-ratio: 1/1) min(114vw, 60vh), min(62vw, 96vh)', src: art(name), alt: '', decoding: 'async', draggable: 'false' });

/** Kılıcını bileyen usta: atkı dalgalanır, el taşı kılıç boyunca iter ve kıvılcım çakar. */
function manga() {
  const scarf = flutter(art('atki'), { pin: 'right', reach: .075, hold: .2 });
  scarf.el.className = 'layer scarf-usta';
  return {
    el: h('span', { class: 'scene scene-usta', 'aria-hidden': 'true' }, scarf.el,
      h('span', { class: 'smith' }, layer('usta'), h('span', { class: 'glint' }, h('i', {})), layer('kivilcim', 128), layer('kol', 600))),
    scarf,
    update() {},
  };
}

/** Kart masasındaki oyuncu: önündeki üç kartta seçtiğin oyunlar durur, seçmediysen ortaya oynadığın, yanlara sonrakiler gelir. Oyunu olmayan kart kapalıdır. */
function gamer() {
  const scarf = flutter(art('atki-3'), { pin: 'right', reach: .075, hold: .2, beat: 2.9 });
  scarf.el.className = 'layer scarf-oyuncu';
  const cards = [0, 1, 2].map((n) => h('span', { class: `table-card table-card-${n}`, style: `background-image:url("${art('kart')}")` }, h('span', {})));
  const shown = [];
  return {
    el: h('span', { class: 'scene scene-oyuncu', 'aria-hidden': 'true' },
      h('span', { class: 'gamer' }, scarf.el, layer('masa'), cards)),
    scarf,
    update(list, games) {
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
  const scarf = flutter(art('atki-2'), { pin: 'left', reach: .07, hold: .2, beat: 3.1 });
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
    scarf,
    update(list) {
      planets.forEach((el, n) => {
        const video = list[n] && videoOf(list[n]);
        el.firstChild.style.backgroundImage = video ? `url("${coverUrl(video)}")` : '';
      });
    },
  };
}

/* ---------- Geçiş ---------- */
/** Seçilen hobinin rengi ekranı kaplar, sayfa altında değişir, renk çekilir. */
async function wipe(color, go) {
  if (calm.matches) { go(); return; }
  const sheet = h('div', { class: 'wipe', style: `background:${color}` });
  document.body.append(sheet);
  try {
    await sheet.animate({ opacity: [0, 1] }, { duration: 200, easing: 'ease', fill: 'forwards' }).finished;
    go();
    await sheet.animate({ opacity: [1, 0] }, { duration: 220, easing: 'ease', fill: 'forwards' }).finished;
  } finally {
    sheet.remove();
  }
}

/* ---------- Sayfa ---------- */
const TYPE_LIST = Object.keys(TYPES);
export const DOOR_COLOR = { kitap: '#17263d', oyun: '#c5481c', muzik: '#2a1c3d' };

/**
 * Giriş sayfası karakter seçme ekranı gibidir: seçili hobi ekranı kaplar, ötekiler altta bekler.
 * Bir kez kurulur; veri geldikçe update() yalnızca yazıları ve kapakları değiştirir.
 * onpick(hobi): seçim değişti. open(kayıt): kapağına basılan kaydı açar.
 */
export function createHome({ signIn, go, arrange, account, onpick, open }) {
  const make = { kitap: manga, oyun: gamer, muzik: listener };
  let current = { user: undefined, items: null };
  let on = null;
  const doors = {};

  async function enter(type, then) {
    if (current.user === null && !(await signIn())) return;
    wipe(DOOR_COLOR[type], () => { go(`#${TYPES[type].slug}`); then?.(); });
  }

  const plate = h('button', { type: 'button', class: 'door-plate', hidden: true, onclick: () => { const games = current.items.filter((i) => i.type === 'oyun'); arrange(games, featured(games, 'oyun')); } }, 'Kartları seç');
  for (const type of TYPE_LIST) {
    const name = TYPES[type].label.split(' ').map((w) => w[0].toLocaleUpperCase('tr') + w.slice(1));
    const head = h('p', { class: 'door-line' });
    const covers = h('div', { class: 'door-covers', hidden: true });
    const el = h('section', {
      class: `door door-${type} bare`, 'aria-label': name.join(' '),
      // Fare gezindikçe yakın ve uzak katmanlar farklı kayar.
      onpointermove(e) {
        if (!mouse.matches || calm.matches) return;
        el.style.setProperty('--px', (e.clientX / innerWidth * 2 - 1).toFixed(3));
        el.style.setProperty('--py', (e.clientY / innerHeight * 2 - 1).toFixed(3));
      },
    },
    h('h2', { class: 'door-name' }, name.map((w) => h('span', {}, w, ' '))),
    type === 'oyun' && plate,
    h('div', { class: 'door-foot' },
      h('div', { class: 'door-head' }, head,
        // Bağlantının görünmez uzantısı bütün sahneyi kaplar; karaktere basınca da girilir.
        h('a', {
          class: 'door-go', href: `#${TYPES[type].slug}`,
          onclick(e) {
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
            e.preventDefault();
            enter(type);
          },
        }, h('span', {}, ENTER[type]))),
      covers));
    doors[type] = { el, head, covers, scene: null, shown: '' };
  }

  /** Karakteri ilk gerektiğinde çizer; seçili olmayanların resimleri sayfanın açılışını bekletmez. */
  function build(type) {
    const door = doors[type];
    if (door.scene) return;
    door.scene = make[type]();
    door.el.querySelector('.door-name').after(door.scene.el);
    dress(type);
  }
  function dress(type) {
    const items = current.items ?? [];
    doors[type].scene?.update(featured(items, type), items.filter((i) => i.type === 'oyun'));
  }

  const picks = Object.fromEntries(TYPE_LIST.map((type) => [type, h('button', { type: 'button', class: `pick pick-${type}`, onclick: () => pick(type) },
    h('img', { src: art(`yuz-${type}`), alt: '', width: 58, height: 58, draggable: 'false' }), h('span', {}, doors[type].el.getAttribute('aria-label')))]));

  function pick(type) {
    if (type === on) return;
    if (on) el.classList.remove('intro');
    on = type;
    build(type);
    const at = TYPE_LIST.indexOf(type);
    TYPE_LIST.forEach((t, n) => {
      const { el, scene } = doors[t];
      el.classList.toggle('on', t === type);
      el.classList.toggle('gone', n < at);
      el.inert = t !== type;
      el.style.setProperty('--side', Math.sign(n - at));
      picks[t].setAttribute('aria-pressed', String(t === type));
      if (t === type) scene.scarf.start(); else scene?.scarf.stop();
    });
    onpick(type);
  }
  const turn = (by) => { const next = TYPE_LIST[TYPE_LIST.indexOf(on) + by]; if (next) pick(next); };

  /* Parmakla kaydırma: karakter parmağı biraz izler, yeterince çekilince hobi değişir. */
  let drag = null;
  const stage = h('main', {
    class: 'doors',
    onpointerdown(e) { drag = e.pointerType === 'mouse' || !e.isPrimary ? null : { x: e.clientX, y: e.clientY, at: e.timeStamp }; },
    onpointermove(e) {
      if (!drag || !e.isPrimary) return;
      const far = e.clientX - drag.x;
      if (Math.abs(far) > 6) { doors[on].el.classList.add('held'); doors[on].el.style.setProperty('--drag', `${far.toFixed()}px`); }
    },
    onpointerup(e) { if (e.isPrimary) drop(e); },
    onpointercancel() { drop(); },
  }, TYPE_LIST.map((t) => doors[t].el));
  function drop(e) {
    if (!drag) return;
    const { x, y, at } = drag;
    drag = null;
    const { el } = doors[on];
    el.classList.remove('held');
    el.style.setProperty('--drag', '0px');
    if (!e) return;
    const far = e.clientX - x;
    if (Math.abs(far) < Math.abs(e.clientY - y) * 1.2) return;
    if (Math.abs(far) > 70 || (Math.abs(far) > 24 && Math.abs(far) / (e.timeStamp - at) > .35)) turn(far < 0 ? 1 : -1);
  }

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
    stage,
    h('nav', { class: 'picks', 'aria-label': 'Hobi seç' }, TYPE_LIST.map((t) => picks[t])));

  addEventListener('keydown', (e) => {
    if (!el.isConnected || e.metaKey || e.ctrlKey || e.altKey || document.querySelector('dialog[open], .me-menu:popover-open')) return;
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const held = el.querySelector('.picks').contains(document.activeElement);
    turn(by);
    if (held) picks[on].focus();
  });

  /** Kaydın kapağı: serilerde kitap, şarkılarda gezegen. Basınca kaydı açar. */
  function cover(item) {
    const video = item.type === 'muzik' && videoOf(item);
    const name = [item.title, item.type === 'muzik' ? item.creator : item.progress > 0 && `${item.progress}. bölüm`].filter(Boolean).join(', ');
    return h('button', {
      type: 'button', class: 'door-cover', title: name, 'aria-label': name,
      onclick: () => (item.type === 'muzik' ? enter('muzik', () => open(item)) : open(item)),
    }, item.type === 'muzik' ? h('span', { class: 'disc', style: video ? `background-image:url("${coverUrl(video)}")` : null })
      : item.cover ? framedCover(item.cover, 110, { loading: 'eager' }) : clothCover(item.title));
  }

  return {
    el,
    pick,
    update({ user, items }) {
      if (user !== current.user || !side.childElementCount) {
        side.replaceChildren(...(user === undefined ? [] : user === null
          ? [h('button', { type: 'button', class: 'home-signin', onclick: signIn }, 'Google ile giriş yap')]
          : me(user)));
      }
      current = { user, items };
      backup.hidden = !items?.length;
      plate.hidden = (items ?? []).filter((i) => i.type === 'oyun').length < 2;
      for (const type of TYPE_LIST) {
        dress(type);
        const { head, list } = shortlist(items ?? [], type);
        const door = doors[type];
        door.head.textContent = user !== null && !items ? '\u00a0'
          : !items ? TAGLINE[type]
          : !list.length ? 'Henüz kayıt yok, ilkini ekle'
          : type === 'oyun' ? `${head}: ${list[0].title}` : head;
        // Oyunların kapakları zaten masada durur.
        const shown = type === 'oyun' ? '' : list.map((i) => `${i.id}|${i.cover}|${i.title}|${i.progress}`).join('\n');
        if (shown === door.shown) continue;
        door.shown = shown;
        door.covers.hidden = !shown;
        door.el.classList.toggle('bare', !shown);
        door.covers.replaceChildren(...(shown ? list.map(cover) : []));
      }
      if (on) doors[on].scene.scarf.start();
      // Ötekiler, ilk karakter ekrana geldikten sonra arkada hazırlanır.
      if (user !== undefined) setTimeout(() => TYPE_LIST.forEach(build), 1200);
    },
  };
}
