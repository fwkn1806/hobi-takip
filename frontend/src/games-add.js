import { h, showDialog } from './dom.js';
import { gameTags, matchApps, searchGames } from './games-model.js';
import { loadCatalog, playList, rememberHeroes } from './games-data.js';
import { calm, hoursText, picture } from './games-card.js';

const PLACES = [['active', 'Masaya', 'Masada'], ['planned', 'Desteye', 'Destede'], ['done', 'Albüme', 'Albümde']];
const ago = new Intl.RelativeTimeFormat('tr', { numeric: 'auto' });
/** "3 gün önce", "2 ay önce". */
function when(time) {
  const days = Math.round((time - Date.now()) / 864e5);
  if (days > -14) return ago.format(Math.min(0, days), 'day');
  if (days > -60) return ago.format(Math.round(days / 7), 'week');
  return days > -730 ? ago.format(Math.round(days / 30), 'month') : ago.format(Math.round(days / 365), 'year');
}

/** Oyun ekleme penceresi: önce kendi kitaplığın, yazınca bütün oyunlar. Açık kaldığı için art arda eklenebilir. */
export function openGameAdd({ actions, items, library, links }) {
  let catalog = null;
  const results = h('div', { class: 'g-results', 'aria-live': 'polite' });
  const input = h('input', { type: 'search', name: 'q', placeholder: 'Oyun adı yaz', 'aria-label': 'Oyun ara', autocomplete: 'off', oninput: draw });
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
    const facts = [game.hours > 0 ? `${hoursText(game.hours)} saat` : game.hours === 0 ? 'Hiç oynamadın' : '', game.playedAt > 0 ? when(game.playedAt) : '', game.genre].filter(Boolean);
    return h('li', {},
      h('span', { class: 'g-thumb' }, picture(game)),
      h('span', { class: 'g-name' }, h('strong', {}, game.title), h('span', {}, facts.join(', '))),
      mine ? h('span', { class: 'g-has' }, PLACES.find(([s]) => s === mine.status)?.[2] ?? 'Ekli')
        : h('span', { class: 'g-acts' }, PLACES.map(([status, label]) => h('button', { type: 'button', class: 'g-btn small', 'aria-label': `${game.title}, ${label.toLocaleLowerCase('tr')} koy`, onclick: () => place(game, status) }, label))));
  }
  const group = (title, games, note) => games.length > 0 && h('section', {}, h('h3', {}, title), note && h('p', {}, note), h('ul', { class: 'g-rows' }, games.map(row)));

  function draw() {
    const q = input.value.trim();
    const top = results.scrollTop;
    const library = own();
    const have = new Set(library.map((g) => g.source));
    if (q) {
      const mine = searchGames(library, q, 12);
      const phones = playList().map((a) => ({ title: a.title, platform: 'telefon', endless: true }));
      const others = [...searchGames((catalog?.steam ?? []).filter((g) => !have.has(g.source)), q, 20), ...searchGames(catalog?.phone ?? [], q, 12)];
      const known = new Set(others.map((g) => g.title.toLocaleLowerCase('tr')));
      const apps = searchGames(phones, q, 6).filter((g) => !known.has(g.title.toLocaleLowerCase('tr')));
      results.replaceChildren(...[
        group('Steam kitaplığında', mine), group('Telefonunda', apps), group('Bütün oyunlar', others),
        h('div', { class: 'g-none' }, h('p', {}, mine.length + others.length + apps.length ? 'Aradığın bu değil mi?' : `“${q}” listelerimde yok, ama kartını kendin yapabilirsin.`),
          h('button', { type: 'button', class: 'g-btn', onclick: () => manual(q) }, `“${q.length > 28 ? `${q.slice(0, 27)}…` : q}” kartını elle yap`)),
      ].filter(Boolean));
      results.scrollTop = 0;
      return;
    }
    const { games, others } = matchApps(playList(), catalog?.phone ?? []);
    const apps = others.map((a) => ({ title: a.title, platform: 'telefon', endless: true, cover: '' }));
    results.replaceChildren(...[
      group('Steam’de son oynadıkların', library.filter((g) => g.playedAt).slice(0, 24)),
      group('Telefonundaki oyunlar', games),
      group(games.length ? 'Telefonundaki diğer uygulamalar' : 'Telefonundaki uygulamalar', apps.slice(0, 60), 'Google hangisinin oyun olduğunu yazmıyor, oyun olanları sen seç.'),
      !library.length && !games.length && !apps.length && h('div', { class: 'g-none' },
        h('p', {}, 'Steam kitaplığını ve telefonundaki oyunları bağlarsan burada sıralanır. Bağlamadan da oyunun adını yazıp ekleyebilirsin.'),
        h('button', { type: 'button', class: 'g-btn', onclick: () => { dialog.close(); links(); } }, 'Steam ve Play Store’u bağla')),
    ].filter(Boolean));
    results.scrollTop = top;
  }

  const dialog = h('dialog', { class: 'g-dialog g-add', 'aria-labelledby': 'add-title', onclose: () => dialog.remove(), onclick: (e) => { if (e.target === dialog) dialog.close(); } },
    h('div', { class: 'g-sheet' },
      h('div', { class: 'g-head' }, h('h2', { id: 'add-title' }, 'Oyun ekle'), h('button', { type: 'button', class: 'g-close', 'aria-label': 'Kapat', onclick: () => dialog.close() }, '×')),
      input, results));
  draw();
  document.body.append(dialog);
  showDialog(dialog);
  if (!calm.matches && matchMedia('(pointer: fine)').matches) input.focus();
  loadCatalog().then((c) => { catalog = c; if (dialog.open) draw(); });
}
