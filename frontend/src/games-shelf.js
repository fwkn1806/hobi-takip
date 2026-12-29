// Vitrin: favori oyunların ışık altında durduğu sahne ve onu düzenleme penceresi.
import { h, showDialog } from './dom.js';
import { hoursOf, levelOf, LIGHTS, readShelf, SHELF_SIZE, SHELF_TITLE, shelfTitle, SORTS, TIERS } from './games-model.js';
import { heroOf } from './games-data.js';
import { createCard, hoursText, picture } from './games-card.js';

/** actions: { take(id, sıra, öğe), arrange(), add() }, info(item): kartın Steam bilgileri. */
export function createShelf({ actions, info }) {
  const cards = new Map();
  const title = h('h1', {});
  const line = h('p', {});
  const row = h('ol', { class: 'v-row' });
  const back = h('div', { class: 'v-back', 'aria-hidden': 'true' });
  const button = h('button', { type: 'button', class: 'g-btn', onclick: () => actions.arrange() }, 'Vitrini düzenle');
  const el = h('section', { class: 'shelf-room' }, back, h('div', { class: 'v-head' }, h('div', {}, title, line), button), row);
  let scene = null;
  let ids = [];

  function update(items) {
    const shelf = readShelf(items);
    el.dataset.light = shelf.light;
    title.textContent = shelf.title;
    const top = items.filter((i) => levelOf(hoursOf(i)) >= 4).length;
    const hours = items.reduce((sum, i) => sum + hoursOf(i), 0);
    line.textContent = items.length ? [`${items.length} kart`, `${hoursText(hours)} saat`, top && `${top} holografik ya da üstü`].filter(Boolean).join(', ')
      : 'Oynadığın oyunlar kart olur, oynadıkça parlar.';
    button.hidden = !items.length;

    const hero = shelf.scene && shelf.cards[0] ? heroOf(shelf.cards[0]) : '';
    if (hero !== scene) {
      scene = hero;
      back.replaceChildren(...(hero ? [h('img', { src: hero, alt: '', decoding: 'async', onerror: (e) => e.target.remove() })] : []));
    }
    ids = shelf.cards.map((i) => i.id);
    for (const id of cards.keys()) if (!ids.includes(id)) cards.delete(id);
    row.replaceChildren(...(ids.length ? shelf.cards.map((item, i) => {
      if (!cards.has(item.id)) {
        const card = createCard({ onpress: () => actions.take(item.id, ids, card.el) });
        cards.set(item.id, card);
      }
      const card = cards.get(item.id);
      card.paint(item, info(item));
      card.el.setAttribute('aria-label', `${item.title}, ${TIERS[levelOf(hoursOf(item))].name} kart, ${hoursText(hoursOf(item))} saat. Kartı aç`);
      if (!card.el.classList.contains('live')) card.el.style.setProperty('--mx', [50, 66, 34, 78, 22][i]);
      return h('li', { 'data-place': i + 1 }, h('span', { class: 'v-lamp', 'aria-hidden': 'true' }), card.el);
    }) : [1, 2, 3].map((n) => h('li', { 'data-place': n }, n === 1 ? h('button', { type: 'button', class: 'pocket gap', onclick: () => actions.add() }, h('span', { class: 'b-hole' }, h('b', { 'aria-hidden': 'true' }, '+'), 'İlk kartını ekle')) : h('span', { class: 'pocket gap' }, h('span', { class: 'b-hole' }))))));
  }
  return { el, update };
}

const SPOTS = ['Ortada', 'Solda', 'Sağda', 'En solda', 'En sağda'];
const MARK = (path) => { const s = h('span', { 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24" width="22" height="22"><path d="${path}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`; return s; };

/** Vitrini düzenleme penceresi. onsave({ cards, light, scene, title }) */
export function openShelfEditor({ items, onsave }) {
  const shelf = readShelf(items);
  let cards = [...shelf.cards];
  const { light } = shelf;
  const name = h('input', { name: 'title', maxlength: 22, autocomplete: 'off', placeholder: SHELF_TITLE, value: shelf.title === SHELF_TITLE ? '' : shelf.title });
  const picked = h('ol', { class: 'v-picked' });
  const rest = h('ul', { class: 'v-grid' });
  const hint = h('p', { class: 'v-hint', role: 'status' });

  function move(from, to) {
    const [one] = cards.splice(from, 1);
    cards.splice(to, 0, one);
    draw(`v-${one.id}-${to > from ? 'sonra' : 'once'}`);
  }
  function draw(focus) {
    picked.replaceChildren(...cards.map((item, i) => h('li', {},
      h('span', { class: 'v-thumb' }, picture(item)),
      h('span', { class: 'g-name' }, h('strong', {}, item.title), h('span', {}, SPOTS[i])),
      h('span', { class: 'g-acts' },
        h('button', { type: 'button', id: `v-${item.id}-once`, class: 'v-key', disabled: i === 0, 'aria-label': `${item.title}, öne al`, onclick: () => move(i, i - 1) }, MARK('M6 14l6-6 6 6')),
        h('button', { type: 'button', id: `v-${item.id}-sonra`, class: 'v-key', disabled: i === cards.length - 1, 'aria-label': `${item.title}, arkaya al`, onclick: () => move(i, i + 1) }, MARK('M6 10l6 6 6-6')),
        h('button', { type: 'button', class: 'v-key', 'aria-label': `${item.title}, vitrinden al`, onclick: () => { cards = cards.filter((c) => c !== item); draw(); } }, MARK('M7 7l10 10M17 7L7 17'))))));
    const full = cards.length === SHELF_SIZE;
    hint.textContent = full ? 'Vitrin dolu. Yenisini koymak için birini çıkar.' : cards.length ? `${SHELF_SIZE - cards.length} yer daha var.` : 'Hiç kart seçmezsen en çok oynadıkların durur.';
    rest.replaceChildren(...items.filter((i) => !cards.includes(i)).sort(SORTS.saat[1]).map((item) => h('li', {}, h('button', {
      type: 'button', disabled: full, 'aria-label': `${item.title}, vitrine koy`, title: item.title, onclick: () => { cards.push(item); draw(); },
    }, picture(item)))));
    if (focus) {
      const b = document.getElementById(focus);
      (b?.disabled ? b.parentElement.querySelector('button:not(:disabled)') : b)?.focus();
    }
  }

  const form = h('form', { method: 'dialog', class: 'g-form', onsubmit: (e) => {
    e.preventDefault();
    const data = new FormData(form);
    dialog.close();
    onsave({ cards, light: data.get('light'), scene: data.get('scene') === 'on', title: shelfTitle(name.value) });
  } },
  h('div', { class: 'g-pair v-name' },
    h('label', { class: 'g-field' }, h('span', {}, 'Vitrinin adı'), name),
    h('fieldset', {}, h('legend', {}, 'Işık'), h('div', { class: 'v-lights' }, Object.entries(LIGHTS).map(([id, label]) => h('label', { 'data-light': id }, h('input', { type: 'radio', name: 'light', value: id, checked: id === light }), h('span', {}, label)))))),
  h('label', { class: 'g-check' }, h('input', { type: 'checkbox', name: 'scene', checked: shelf.scene }), h('span', {}, 'Arkada ortadaki oyunun sahnesi görünsün')),
  h('fieldset', {}, h('legend', {}, 'Vitrindekiler'), picked, hint),
  h('fieldset', {}, h('legend', {}, 'Diğer kartların'), rest),
  h('div', { class: 'g-foot' }, h('button', { type: 'button', class: 'g-btn', onclick: () => dialog.close() }, 'Vazgeç'), h('button', { type: 'submit', class: 'g-btn main' }, 'Vitrini kaydet')));
  const dialog = h('dialog', { class: 'g-dialog g-shelf', 'aria-labelledby': 'shelf-title', onclose: () => dialog.remove(), onclick: (e) => { if (e.target === dialog) dialog.close(); } },
    h('div', { class: 'g-sheet' },
      h('div', { class: 'g-head' }, h('h2', { id: 'shelf-title' }, 'Vitrini düzenle'), h('button', { type: 'button', class: 'g-close', 'aria-label': 'Kapat', onclick: () => dialog.close() }, '×')), form));
  draw();
  document.body.append(dialog);
  showDialog(dialog);
}
