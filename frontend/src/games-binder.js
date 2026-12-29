// Albüm: ayraçlı, halkalı bir defter. Geniş ekranda iki yaprak yan yana durur, sayfa çevrilince yaprak döner.
import { h } from './dom.js';
import { hoursOf, levelOf, numbersOf, SORTS, TIERS } from './games-model.js';
import { calm, createCard, scoreText } from './games-card.js';

const DIVIDERS = [['all', 'Hepsi'], ['active', 'Oynuyorum'], ['planned', 'Sırada'], ['done', 'Bitirdiklerim']];
const EMPTY = {
  all: 'Albümün boş. İlk kartını ekle, oynadıkça gelişsin.',
  active: 'Şu an oynadığın bir oyun yok.',
  planned: 'Oynamak istediğin oyunları buraya koy.',
  done: 'Bitirdiğin oyunların kartları burada durur.',
};
const TURN = 'cubic-bezier(0.645, 0.045, 0.355, 1)';

/** Ekrana sığan düzen: yaprak sayısı ve yapraktaki göz sayısı. */
function layoutOf(width) {
  if (width >= 1100) return { leaves: 2, slots: 6 };
  return width >= 640 ? { leaves: 1, slots: 8 } : { leaves: 1, slots: 9 };
}

/** actions: { add, take(id, sıra, öğe), draw, unplayed }, info(item): kartın Steam bilgileri. */
export function createBinder({ actions, info }) {
  const cards = new Map(); // kayıt no → kart
  let list = [];
  let numbers = new Map();
  let waiting = 0; // Kitaplıkta hiç açılmamış, albüme de konmamış oyunlar
  let divider = 'all';
  let sort = 'no';
  let page = 0;
  let shape = layoutOf(innerWidth);

  const tabs = h('div', { class: 'b-tabs', role: 'group', 'aria-label': 'Ayraçlar' }, DIVIDERS.map(([id, label]) => h('button', {
    type: 'button', 'data-id': id, onclick: () => { divider = id; page = 0; draw(); },
  }, label, h('small', {}))));
  const order = h('select', { 'aria-label': 'Kartların sırası', onchange: () => { sort = order.value; page = 0; draw(); } }, Object.entries(SORTS).map(([id, [label]]) => h('option', { value: id }, label)));
  const lucky = h('button', { type: 'button', class: 'g-btn small', onclick: () => actions.draw() }, 'Kart çek');
  const unplayed = h('button', { type: 'button', class: 'g-btn small', onclick: () => actions.unplayed() }, 'Hiç oynamadıklarım ', h('small', {}));
  const spread = h('div', { class: 'b-spread' });
  const where = h('span', { 'aria-live': 'polite' });
  const back = h('button', { type: 'button', class: 'g-btn small', onclick: () => go(-1) }, 'Önceki sayfa');
  const forth = h('button', { type: 'button', class: 'g-btn small', onclick: () => go(1) }, 'Sonraki sayfa');
  const foot = h('div', { class: 'b-foot' }, back, where, forth);
  const el = h('section', { class: 'binder' },
    h('div', { class: 'b-head' }, tabs, h('div', { class: 'b-tools' }, unplayed, lucky, order)),
    h('div', { class: 'b-cover' }, spread), foot);

  const shown = () => list.filter((i) => divider === 'all' || i.status === divider).sort(SORTS[sort][1]);
  const perPage = () => shape.leaves * shape.slots;

  function pocket(item) {
    if (!cards.has(item.id)) {
      const card = createCard();
      card.el.style.setProperty('--mx', 15 + ((cards.size * 37) % 70));
      cards.set(item.id, { card, el: h('button', { type: 'button', class: 'pocket', onclick: (e) => actions.take(item.id, shown().map((i) => i.id), e.currentTarget.firstChild) }, card.el, h('span', { class: 'b-name' }), h('span', { class: 'b-about' })) });
    }
    const { card, el: button } = cards.get(item.id);
    card.paint(item, info(item));
    const [, name, about] = button.children;
    const hours = hoursOf(item);
    name.textContent = item.title;
    about.textContent = [hours ? TIERS[levelOf(hours)].name : 'Oynanmadı', item.rating && `${scoreText(item.rating)} puan`].filter(Boolean).join(', ');
    return h('li', {}, button);
  }
  /** Kart gözü boşsa numarası görünür; albümün ilk boş gözünden yeni kart eklenir. */
  function gap(n, first) {
    const no = `No. ${String(n).padStart(3, '0')}`;
    if (first) return h('li', {}, h('button', { type: 'button', class: 'pocket gap', onclick: () => actions.add() }, h('span', { class: 'b-hole' }, h('b', { 'aria-hidden': 'true' }, '+'), 'Kart ekle')));
    return h('li', { 'aria-hidden': 'true' }, h('span', { class: 'pocket gap' }, h('span', { class: 'b-hole' }, divider === 'all' && sort === 'no' ? no : '')));
  }
  function leaf(items, start) {
    return h('ul', { class: 'leaf' }, Array.from({ length: shape.slots }, (_, i) => {
      const at = start + i;
      return items[at] ? pocket(items[at]) : gap(at + 1, at === items.length);
    }));
  }

  /** by verilirse eski yaprak yeni yaprağın üstünden döner. */
  function draw(by = 0) {
    const items = shown();
    // Son sayfada en az bir boş göz kalır, yeni kart oradan eklenir.
    const pages = Math.max(1, Math.ceil((items.length + 1) / perPage()));
    page = Math.min(Math.max(0, page), pages - 1);
    const focused = document.activeElement?.closest?.('.pocket') && spread.contains(document.activeElement) ? document.activeElement : null;
    const old = by ? [...spread.querySelectorAll('.leaf')].map((l) => l.cloneNode(true)) : [];
    const start = page * perPage();
    const leaves = Array.from({ length: shape.leaves }, (_, i) => leaf(items, start + i * shape.slots));
    spread.replaceChildren(...leaves);
    spread.classList.toggle('single', shape.leaves === 1);
    if (focused?.isConnected) focused.focus({ preventScroll: true });

    const counts = { all: list.length };
    for (const i of list) counts[i.status] = (counts[i.status] ?? 0) + 1;
    for (const b of tabs.children) {
      b.setAttribute('aria-pressed', String(b.dataset.id === divider));
      b.lastChild.textContent = String(counts[b.dataset.id] ?? 0);
    }
    lucky.hidden = !counts.planned;
    unplayed.hidden = !waiting || divider === 'active' || divider === 'done';
    unplayed.lastChild.textContent = String(waiting);
    order.value = sort;
    back.disabled = page === 0;
    forth.disabled = page === pages - 1;
    back.hidden = forth.hidden = pages === 1;
    where.textContent = items.length ? (pages > 1 ? `${page + 1} / ${pages}` : '') : EMPTY[divider];
    if (by && old.length && !calm.matches) turn(old, leaves, by);
    shine();
  }

  /**
   * Dönen yaprak. İki yapraklı albümde ön yüzünde giden, arka yüzünde gelen sayfa durur; altta kalan eski sayfa dönüş bitene kadar görünür.
   * Tek yapraklıda ileri giderken eski sayfa kalkar, geri giderken yeni sayfa eskisinin üstüne iner.
   */
  function turn(old, leaves, by) {
    const ghost = (cls, ...faces) => h('div', { class: cls, inert: true, 'aria-hidden': 'true' }, faces.map((f) => h('div', {}, f)));
    spread.querySelectorAll('.b-turn, .b-under').forEach((t) => t.remove());
    const next = by > 0;
    let sheet;
    let under = '';
    let frames;
    if (shape.leaves === 2) {
      sheet = ghost(`b-turn ${next ? 'right' : 'left'}`, old[next ? 1 : 0], leaves[next ? 0 : 1].cloneNode(true));
      under = ghost(`b-under ${next ? 'left' : 'right'}`, old[next ? 0 : 1]);
      frames = ['rotateY(0deg)', `rotateY(${next ? -180 : 180}deg)`];
    } else {
      sheet = ghost('b-turn only', next ? old[0] : leaves[0].cloneNode(true));
      if (!next) under = ghost('b-under only', old[0]);
      frames = next ? ['rotateY(0deg)', 'rotateY(-105deg)'] : ['rotateY(-105deg)', 'rotateY(0deg)'];
    }
    spread.append(under, sheet);
    sheet.animate(frames.map((transform) => ({ transform })), { duration: shape.leaves === 2 ? 620 : 460, easing: TURN, fill: 'forwards' })
      .finished.then(() => { sheet.remove(); if (under) under.remove(); }, () => {});
  }

  function go(by) {
    page += by;
    draw(by);
  }

  /** Işık, sayfa kaydıkça kartların üstünde gezer. */
  function shine() {
    for (const { card } of cards.values()) {
      if (!card.el.isConnected || card.el.classList.contains('live')) continue;
      const r = card.el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > innerHeight) continue;
      card.el.style.setProperty('--my', Math.round(100 - ((r.top + r.height / 2) / innerHeight) * 100));
    }
  }

  // Parmakla sağa sola kaydırınca sayfa çevrilir.
  let touch = null;
  spread.addEventListener('touchstart', (e) => { touch = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, { passive: true });
  spread.addEventListener('touchend', (e) => {
    if (!touch) return;
    const [dx, dy] = [e.changedTouches[0].clientX - touch.x, e.changedTouches[0].clientY - touch.y];
    touch = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    if (e.cancelable) e.preventDefault(); // Kaydırma dokunuş sayılıp kartı açmasın.
    const by = dx < 0 ? 1 : -1;
    if (!(by > 0 ? forth : back).disabled) go(by);
  });

  return {
    el, shine,
    number: (item) => numbers.get(item.id),
    /** Kartın albümdeki kabı; o an açık sayfada değilse null. */
    find: (id) => { const c = cards.get(id)?.card.el; return c?.isConnected ? c : null; },
    /** Yeni eklenen kartın olduğu sayfayı açar. */
    show(id) {
      if (!shown().some((i) => i.id === id)) divider = 'all';
      page = Math.floor(shown().findIndex((i) => i.id === id) / perPage());
      draw();
    },
    fit() {
      const next = layoutOf(innerWidth);
      if (next.leaves === shape.leaves && next.slots === shape.slots) return;
      const first = page * perPage();
      shape = next;
      page = Math.floor(first / perPage());
      draw();
    },
    update(items, unopened = 0) {
      waiting = unopened;
      const open = () => shown().slice(page * perPage(), (page + 1) * perPage()).map((i) => i.id);
      const [old, before] = [new Map(list.map((i) => [i.id, i])), open()];
      list = items;
      numbers = numbersOf(items);
      for (const id of cards.keys()) if (!numbers.has(id)) cards.delete(id);
      // Açık sayfadaki tek bir kart değişip başka sayfaya geçtiyse albüm onu izler.
      const changed = list.filter((i) => old.has(i.id) && old.get(i.id) !== i);
      const at = changed.length === 1 && before.includes(changed[0].id) && !open().includes(changed[0].id) ? shown().findIndex((i) => i.id === changed[0].id) : -1;
      if (at >= 0) page = Math.floor(at / perPage());
      draw();
    },
  };
}
