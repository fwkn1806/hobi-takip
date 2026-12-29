import { h, showDialog } from './dom.js';
import { gameTags, libraryParts, searchGames } from './games-model.js';
import { loadCatalog, rememberHeroes } from './games-data.js';
import { calm, hoursText, picture } from './games-card.js';

const PLACES = [['active', 'Oynuyorum', 'Oynadıklarında'], ['planned', 'Sıraya', 'Sırada'], ['done', 'Bitirdim', 'Bitirdiklerinde']];
const PARTS = [['played', 'Oynadıklarım'], ['unplayed', 'Hiç oynamadıklarım'], ['all', 'Hepsi']];
const STEP = 40;
const ago = new Intl.RelativeTimeFormat('tr', { numeric: 'auto' });
/** "3 gün önce", "2 ay önce". */
function when(time) {
  const days = Math.round((time - Date.now()) / 864e5);
  if (days > -14) return ago.format(Math.min(0, days), 'day');
  if (days > -60) return ago.format(Math.round(days / 7), 'week');
  return days > -730 ? ago.format(Math.round(days / 30), 'month') : ago.format(Math.round(days / 365), 'year');
}

/** Oyun ekleme penceresi: önce kendi kitaplığın, yazınca bütün oyunlar. Açık kaldığı için art arda eklenebilir. part: açılışta görünen bölüm. */
export function openGameAdd({ actions, items, library, links, part = 'played' }) {
  let catalog = null;
  let shown = STEP;
  const parts = h('div', { class: 'g-choice', role: 'group', 'aria-label': 'Steam kitaplığın' }, PARTS.map(([id, label]) => h('button', {
    type: 'button', 'data-part': id, onclick: () => { part = id; shown = STEP; results.scrollTop = 0; draw(); },
  }, h('span', {}, label, ' ', h('small', {})))));
  const results = h('div', { class: 'g-results', 'aria-live': 'polite' });
  const input = h('input', { type: 'search', name: 'q', placeholder: 'Oyun adı yaz', 'aria-label': 'Oyun ara', autocomplete: 'off', oninput: () => draw() });
  const own = () => library()?.games ?? [];

  function place(game, status) {
    const hours = game.hours ?? 0;
    rememberHeroes([game]);
    actions.add({
      title: game.title, creator: game.creator ?? '', genre: game.genre ?? '', cover: game.cover ?? '', source: game.source ?? '', status,
      progress: hours || null, total: game.endless ? null : catalog?.lengthOf(game.source ?? '') ?? null,
      tags: gameTags({ platform: game.platform, endless: game.endless && status !== 'done' }),
    });
    draw();
  }
  const manual = (title, extra) => { dialog.close(); actions.create({ title, ...extra }); };

  function row(game) {
    const mine = items().find((i) => (game.source && i.source === game.source) || i.title.toLocaleLowerCase('tr') === game.title.toLocaleLowerCase('tr'));
    const facts = [game.hours > 0 ? `${hoursText(game.hours)} saat` : game.hours === 0 ? (game.playedAt ? 'Birkaç dakika' : 'Hiç oynamadın') : '', game.playedAt > 0 ? when(game.playedAt) : '', game.genre].filter(Boolean);
    return h('li', {},
      h('span', { class: 'g-thumb' }, picture(game)),
      h('span', { class: 'g-name' }, h('strong', {}, game.title), h('span', {}, facts.join(', '))),
      mine ? h('span', { class: 'g-has' }, PLACES.find(([s]) => s === mine.status)?.[2] ?? 'Ekli')
        : h('span', { class: 'g-acts' }, PLACES.map(([status, label]) => h('button', { type: 'button', class: 'g-btn small', 'aria-label': `${label}: ${game.title}`, onclick: () => place(game, status) }, label))));
  }
  const group = (title, games) => games.length > 0 && h('section', {}, title && h('h3', {}, title), h('ul', { class: 'g-rows' }, games.map(row)));

  function draw() {
    const q = input.value.trim();
    const top = results.scrollTop;
    const library = own();
    const have = new Set(library.map((g) => g.source));
    parts.hidden = !!q || !library.length;
    if (q) {
      const mine = searchGames(library, q, 12);
      const others = searchGames((catalog?.steam ?? []).filter((g) => !have.has(g.source)), q, 20);
      results.replaceChildren(...[
        group('Steam kitaplığında', mine), group('Bütün oyunlar', others),
        h('div', { class: 'g-none' }, h('p', {}, mine.length + others.length ? 'Aradığın bu değil mi?' : `“${q}” listelerimde yok, ama kartını kendin yapabilirsin.`),
          h('button', { type: 'button', class: 'g-btn', onclick: () => manual(q) }, `“${q.length > 28 ? `${q.slice(0, 27)}…` : q}” kartını elle yap`)),
      ].filter(Boolean));
      results.scrollTop = 0;
      return;
    }
    const lists = libraryParts(library);
    for (const b of parts.children) {
      b.setAttribute('aria-pressed', String(b.dataset.part === part));
      b.querySelector('small').textContent = String(lists[b.dataset.part].length);
    }
    const list = lists[part];
    results.replaceChildren(...[
      group('', list.slice(0, shown)),
      list.length > shown && h('button', { type: 'button', class: 'g-btn g-more', onclick: () => { const at = shown; shown += STEP; draw(); results.querySelectorAll('.g-rows > li')[at]?.querySelector('button')?.focus({ preventScroll: true }); } }, `${Math.min(STEP, list.length - shown)} oyun daha göster`),
      library.length > 0 && !list.length && h('p', { class: 'g-none' }, part === 'unplayed' ? 'Kitaplığında hiç oynamadığın oyun yok.' : 'Steam’de henüz oynadığın oyun yok.'),
      !library.length && h('div', { class: 'g-none' },
        h('p', {}, 'Steam’i bağlarsan kitaplığın burada sıralanır. Bağlamadan da oyunun adını yazıp ekleyebilirsin.'),
        h('button', { type: 'button', class: 'g-btn', onclick: () => { dialog.close(); links(); } }, 'Steam’i bağla')),
    ].filter(Boolean));
    results.scrollTop = top;
  }

  const dialog = h('dialog', { class: 'g-dialog g-add', 'aria-labelledby': 'add-title', onclose: () => dialog.remove(), onclick: (e) => { if (e.target === dialog) dialog.close(); } },
    h('div', { class: 'g-sheet' },
      h('div', { class: 'g-head' }, h('h2', { id: 'add-title' }, 'Oyun ekle'), h('button', { type: 'button', class: 'g-close', 'aria-label': 'Kapat', onclick: () => dialog.close() }, '×')),
      input, parts, results));
  draw();
  document.body.append(dialog);
  showDialog(dialog);
  if (!calm.matches && matchMedia('(pointer: fine)').matches) input.focus();
  loadCatalog().then((c) => { catalog = c; if (dialog.open) draw(); });
}
