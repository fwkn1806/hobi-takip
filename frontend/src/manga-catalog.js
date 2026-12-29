import { h } from './dom.js';
import { KINDS } from './model.js';
import { PUBLISHING, searchSeries, searchTags, SORTS } from './catalog.js';
import { GENRES, tagName, THEMES } from './manga-tags.js';
import { brushTitle, icon } from './manga-parts.js';
import { errorText, openSeries, seriesCard } from './manga-series.js';
import { TURKISH_SOURCES } from './turkish.js';

const fmt = new Intl.NumberFormat('tr-TR');
const QUICK = ['Murim', 'fantasy', 'Cultivation', 'Reincarnation', 'Revenge'];
const isGenre = (tag) => GENRES.some(([g]) => g === tag);

const KEY = 'hobi-takip:arsiv';
const OLD_KEY = 'hobi-takip:catalog'; // Eski sıralama (A-Z) taşınmaz, çeşit seçimi taşınır.
function remembered() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) ?? { kinds: JSON.parse(localStorage.getItem(OLD_KEY))?.kinds }; } catch { /* bozuksa baştan başlar */ }
  const kinds = Array.isArray(saved.kinds) ? saved.kinds.filter((k) => Object.hasOwn(KINDS, k)) : [];
  return { kinds: kinds.length ? kinds : ['manhwa', 'manhua'], sort: Object.hasOwn(SORTS, saved.sort ?? '') ? saved.sort : 'popularity_asc' };
}

/** Manhwa, Manhua, Manga düğmeleri; en az biri hep açık kalır. */
export function kindChips(selected, onchange) {
  return Object.entries(KINDS).map(([k, label]) => h('button', {
    type: 'button', 'data-key': `kind-${k}`, 'aria-pressed': String(selected.includes(k)), onclick: (e) => {
      const next = selected.includes(k) ? selected.filter((x) => x !== k) : [...selected, k];
      if (!next.length) return;
      selected.splice(0, selected.length, ...next);
      e.currentTarget.setAttribute('aria-pressed', String(selected.includes(k)));
      onchange();
    },
  }, label));
}

/** Arşiv: bütün katalog, varsayılan olarak en popülerden başlar. */
export function createCatalog(nav) {
  const state = { ...remembered(), query: '', status: '', tags: [], page: 1, match: 'relevance_desc' };
  let items = [];
  let result = null;
  let running = null;
  let timer;
  let el;

  const results = h('div', { class: 'results', 'aria-live': 'polite' });
  const sort = h('select', { 'aria-label': 'Sıralama', onchange: () => {
    if (state.query) state.match = sort.value; else state.sort = sort.value;
    remember();
    reload();
  } });
  const quick = h('div', { class: 'chips', role: 'group', 'aria-label': 'Etiketler' });
  const panel = h('div', { class: 'tag-panel', id: 'm-filters', hidden: true });
  const more = h('button', { type: 'button', class: 'quiet with-glyph', 'aria-expanded': 'false', 'aria-controls': 'm-filters', onclick: () => { panel.hidden = !panel.hidden; drawTags(); } });
  const search = h('input', { type: 'search', placeholder: 'Seri ara', 'aria-label': 'Seri adı ara', oninput: () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const next = search.value.trim();
      if (next === state.query) return;
      if (!state.query) state.match = 'relevance_desc';
      state.query = next;
      drawSort();
      reload();
    }, 350);
  } });

  function remember() {
    try { localStorage.setItem(KEY, JSON.stringify({ kinds: state.kinds, sort: state.sort })); } catch { /* saklanamazsa önemli değil */ }
  }
  function drawSort() {
    const options = state.query ? { relevance_desc: 'En yakın eşleşme', ...SORTS } : SORTS;
    sort.replaceChildren(...Object.entries(options).map(([v, l]) => h('option', { value: v }, l)));
    sort.value = state.query ? state.match : state.sort;
  }

  function toggle(tag) {
    state.tags = state.tags.includes(tag) ? state.tags.filter((t) => t !== tag) : [...state.tags, tag];
    drawTags();
    reload();
  }
  const chip = (tag) => h('button', { type: 'button', 'data-key': `tag-${tag}`, 'aria-pressed': String(state.tags.includes(tag)), onclick: () => toggle(tag) }, tagName(tag));

  const found = h('div', { class: 'chips wrap' });
  let tagSearch;
  let tagTimer;
  const other = h('input', { type: 'search', placeholder: 'Başka etiket ara (İngilizce)', 'aria-label': 'Başka etiket ara', oninput: () => {
    clearTimeout(tagTimer);
    tagSearch?.abort();
    const text = other.value.trim();
    if (text.length < 2) { found.replaceChildren(); return; }
    tagTimer = setTimeout(async () => {
      tagSearch = new AbortController();
      try {
        const names = await searchTags(text, tagSearch.signal);
        found.replaceChildren(...(names.length ? names.map(chip) : [h('p', { class: 'blank' }, 'Böyle bir etiket yok.')]));
      } catch (e) {
        if (e.name !== 'AbortError') found.replaceChildren(h('p', { class: 'blank' }, errorText(e)));
      }
    }, 350);
  } });

  function drawTags() {
    const key = document.activeElement?.dataset?.key;
    const extra = state.tags.filter((t) => !QUICK.includes(t));
    quick.replaceChildren(
      h('button', { type: 'button', 'data-key': 'tag-all', 'aria-pressed': String(!state.tags.length), onclick: () => { if (!state.tags.length) return; state.tags = []; drawTags(); reload(); } }, 'Tümü'),
      ...[...QUICK, ...extra].map(chip));
    const active = extra.length + (state.status ? 1 : 0) + (state.kinds.length === 2 && !state.kinds.includes('manga') ? 0 : 1);
    more.setAttribute('aria-expanded', String(!panel.hidden));
    more.replaceChildren(icon('suz'), panel.hidden ? 'Süz' : 'Kapat', active ? h('small', {}, ` ${active}`) : '');
    if (!panel.hidden) {
      panel.replaceChildren(
        h('div', {}, h('h3', {}, 'Çeşit'), h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Çeşit' }, kinds)),
        h('div', {}, h('h3', {}, 'Yayın durumu'), status),
        h('div', {}, h('h3', {}, 'Türler'), h('div', { class: 'chips wrap' }, GENRES.map(([t]) => chip(t)))),
        h('div', {}, h('h3', {}, 'Temalar'), h('div', { class: 'chips wrap' }, THEMES.map(([t]) => chip(t)))),
        h('div', {}, h('h3', {}, 'Başka etiket'), other, found));
      for (const b of found.querySelectorAll('button')) b.setAttribute('aria-pressed', String(state.tags.includes(b.dataset.key.slice(4))));
    }
    if (key) el?.querySelector(`[data-key="${CSS.escape(key)}"]`)?.focus({ preventScroll: true });
  }

  // Baştan sona gezerken boş ya da yarım kayıtlar elenir; ada göre arama ve etiketler hepsini gösterir.
  const ratedOnly = () => !state.query && !state.tags.length && state.sort.startsWith('name_');

  function reload(page = 1) {
    state.page = page;
    load();
  }
  async function load() {
    running?.abort();
    const mine = running = new AbortController();
    results.classList.add('busy');
    if (!result) results.replaceChildren(h('p', { class: 'blank' }, 'Seriler geliyor…'));
    try {
      const next = await searchSeries({
        query: state.query, kinds: state.kinds, status: state.status, page: state.page,
        genres: state.tags.filter(isGenre), tags: state.tags.filter((t) => !isGenre(t)), sort: state.query ? state.match : state.sort, rated: ratedOnly(),
      }, mine.signal, result?.count);
      result = next;
      draw();
    } catch (e) {
      if (e.name === 'AbortError') return;
      console.error(e);
      result = null;
      results.replaceChildren(h('p', { class: 'blank' }, errorText(e)), h('button', { type: 'button', class: 'line-btn', onclick: load }, 'Tekrar dene'));
    }
    if (running === mine) results.classList.remove('busy');
  }

  function pager() {
    const go = (page) => {
      const n = Math.min(result.pages, Math.max(1, Math.round(page) || 1));
      if (n === state.page) return;
      reload(n);
      results.scrollIntoView({ block: 'start' });
    };
    const box = h('input', { type: 'number', min: 1, max: result.pages, value: state.page, inputmode: 'numeric', 'aria-label': 'Sayfa numarası', onchange: () => go(Number(box.value)) });
    return h('nav', { class: 'pager', 'aria-label': 'Sonuç sayfaları' },
      h('button', { type: 'button', class: 'line-btn', disabled: state.page <= 1, onclick: () => go(state.page - 1) }, 'Önceki'),
      h('label', {}, 'Sayfa ', box, ` / ${fmt.format(result.pages)}`),
      h('button', { type: 'button', class: 'line-btn', disabled: state.page >= result.pages, onclick: () => go(state.page + 1) }, 'Sonraki'));
  }

  function draw() {
    if (!result) return;
    if (!result.list) {
      const [from, to] = result.gap;
      results.replaceChildren(h('p', { class: 'blank' }, `Bu kadar uzun listede ${fmt.format(from)} ile ${fmt.format(to)} arasındaki sayfalar açılamıyor. Çeşidi ya da etiketi daraltınca hepsi gezilir.`), pager());
      return;
    }
    if (!result.list.length) {
      results.replaceChildren(h('p', { class: 'blank' }, 'Bu aramaya uyan seri yok. Etiketleri azaltabilir ya da ', h('button', { type: 'button', class: 'as-link', onclick: () => nav.actions.add() }, 'kendin ekleyebilirsin'), '.'));
      return;
    }
    results.replaceChildren(
      h('p', { class: 'count' }, `${fmt.format(result.count)} seri.`, ratedOnly() && ' Henüz puan almamış seriler yalnızca arama ve etiketlerde çıkar.'),
      h('ul', { class: `covers archive${state.page === 1 && !state.query ? ' with-first' : ''}` }, result.list.map((s) => seriesCard(s, items, (x) => openSeries(x, nav)))),
      result.pages > 1 ? pager() : '');
  }

  const status = h('select', { 'aria-label': 'Yayın durumu', 'data-key': 'status', onchange: () => { state.status = status.value; drawTags(); reload(); } },
    [['', 'Hepsi'], ...['releasing', 'completed', 'hiatus'].map((s) => [s, PUBLISHING[s]])].map(([v, l]) => h('option', { value: v }, l)));
  const kinds = kindChips(state.kinds, () => { remember(); drawTags(); reload(); });
  el = h('div', { class: 'catalog' },
    h('section', { class: 'archive-head' }, brushTitle('Arşiv'), h('label', { class: 'ornate' }, icon('ara'), search)),
    h('section', { class: 'page', 'aria-label': 'Seriler' },
      h('div', { class: 'archive-bar' }, quick, h('div', { class: 'archive-tools' }, more, sort)), panel,
      results,
      h('p', { class: 'credit' }, 'Seri bilgileri ve kapaklar: ', h('a', { href: 'https://mangabaka.org', target: '_blank', rel: 'noopener' }, 'MangaBaka'), ' ve kaynakları (AniList, MyAnimeList, MangaUpdates). Türkçe bölüm sayıları: ', TURKISH_SOURCES, '.')));
  drawSort();
  drawTags();

  return {
    el,
    update(list) { items = list; draw(); },
    open() { if (!result) load(); },
    /** Üstteki büyüteç: arama kutusuna gider. */
    search() { search.focus(); search.select(); },
    /** Başka bir yerden etikete basılınca yalnızca o etiketi seçer. */
    pick(tag) {
      state.tags = [tag];
      state.query = search.value = '';
      drawSort();
      drawTags();
      reload();
    },
  };
}
