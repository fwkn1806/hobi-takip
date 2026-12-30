// Giriş sayfasındaki oyun masası: üç kartta hangi oyunların duracağını seçme penceresi.
import { h, showDialog } from './dom.js';
import { fillTable, readTable, SORTS } from './games-model.js';
import { picture } from './games-card.js';
import { foldText } from './titles.js';

const SEATS = ['Solda', 'Ortada', 'Sağda'];
const FEW = 12; // Bundan az oyunda arama kutusuna gerek yok.

/** ranked: kart seçilmeyen yere sırayla gelecek oyunlar. onsave(cards): soldan sağa üç oyun, boş yer null. */
export function openTablePicker({ items, ranked, onsave }) {
  const cards = readTable(items);
  let seat = [1, 0, 2].find((n) => !cards[n]) ?? 1; // İlk boş yer, ortadan başlayarak.
  const seats = h('ol', { class: 't-seats' });
  const hint = h('p', { class: 'v-hint', role: 'status' });
  const rest = h('ul', { class: 'v-grid' });
  const none = h('p', { class: 'v-hint', hidden: true }, 'Bu adla bir kartın yok.');
  const find = items.length > FEW && h('input', { type: 'search', placeholder: 'Kartlarında ara', 'aria-label': 'Kartlarında ara', autocomplete: 'off', oninput: () => drawGrid() });
  const clear = h('button', { type: 'button', class: 'g-btn t-clear', onclick: () => { cards.fill(null); seat = 1; draw(); } }, 'Seçimi sil');

  function drawSeats() {
    const shown = fillTable(cards, ranked);
    seats.replaceChildren(...SEATS.map((name, n) => {
      const item = shown[n];
      const own = !!cards[n];
      return h('li', { class: own ? 'is-own' : null },
        h('button', { type: 'button', class: 't-seat', 'aria-pressed': String(seat === n), 'aria-label': `${name}: ${item ? item.title : 'boş'}${own ? '' : ', kendiliğinden'}`, onclick: () => { seat = n; draw(); seats.children[n].firstChild.focus(); } },
          h('span', { class: 't-card' }, item ? picture(item) : null), h('b', {}, name), h('span', { class: 't-how' }, own ? item.title : 'Kendiliğinden')),
        own && h('button', { type: 'button', class: 't-off', 'aria-label': `${item.title}, masadan al`, onclick: () => { cards[n] = null; seat = n; draw(); seats.children[n].firstChild.focus(); } }, '×'));
    }));
    clear.hidden = !cards.some(Boolean);
    hint.textContent = cards.some((c) => !c) ? `${SEATS[seat]} duracak oyunu seç. Boş bıraktığın yere son oynadıkların gelir.` : `Değiştirmek için karta bas, sonra oyunu seç. Şimdi: ${SEATS[seat].toLocaleLowerCase('tr')}.`;
  }
  function drawGrid() {
    const q = foldText(find ? find.value : '');
    const list = items.filter((i) => !q || foldText(i.title).includes(q)).sort(SORTS.saat[1]);
    none.hidden = list.length > 0;
    rest.replaceChildren(...list.map((item) => h('li', {}, h('button', {
      type: 'button', 'data-id': item.id, 'aria-label': `${item.title}, masaya koy`, 'aria-pressed': String(cards.includes(item)), title: item.title, onclick: () => pick(item),
    }, picture(item)))));
  }
  function pick(item) {
    // Başka yerde duran kart seçilirse iki kart yer değiştirir.
    const from = cards.indexOf(item);
    if (from >= 0) cards[from] = cards[seat];
    cards[seat] = item;
    const empty = [1, 0, 2].find((n) => !cards[n]);
    if (empty !== undefined) seat = empty;
    drawSeats();
    for (const li of rest.children) li.firstChild.setAttribute('aria-pressed', String(cards.some((c) => c?.id === li.firstChild.dataset.id)));
  }
  function draw() { drawSeats(); drawGrid(); }

  const dialog = h('dialog', { class: 'g-dialog g-table', 'aria-labelledby': 'table-title', onclose: () => dialog.remove(), onclick: (e) => { if (e.target === dialog) dialog.close(); } },
    h('form', { method: 'dialog', class: 'g-sheet', onsubmit: (e) => { e.preventDefault(); dialog.close(); onsave(cards); } },
      h('div', { class: 'g-head' }, h('h2', { id: 'table-title' }, 'Masandaki kartlar'), h('button', { type: 'button', class: 'g-close', 'aria-label': 'Kapat', onclick: () => dialog.close() }, '×')),
      seats, hint, find,
      h('div', { class: 't-pick' }, rest, none),
      h('div', { class: 'g-foot' }, clear, h('button', { type: 'button', class: 'g-btn t-cancel', onclick: () => dialog.close() }, 'Vazgeç'), h('button', { type: 'submit', class: 'g-btn main' }, 'Masaya koy'))));
  draw();
  document.body.append(dialog);
  showDialog(dialog);
  seats.children[seat].firstChild.focus();
}
