import { h } from './dom.js';
import { standingCover } from './cover.js';
import { createCoverFill } from './cover-fill.js';
import { byRecent, MASTERY, masteryOf } from './manga-stats.js';
import { lastChapter, SLACK } from './latest.js';
import { brushTitle, clothCover, icon, lengthClass } from './manga-parts.js';
import { tagName } from './manga-tags.js';
import { ASPECTS, KINDS } from './model.js';
import { foldText } from './titles.js';
import { turkishFor, turkishHuman, turkishOf, turkishShort } from './turkish.js';

const fmt = new Intl.NumberFormat('tr-TR');

/** Raftaki kapak. +1 her basıldığında yeniden yüklenip göz kırpmasın diye aynı resim kullanılır. */
const covers = new Map();
function coverOnShelf(item, width) {
  const key = `${width}:${item.id}:${item.cover}:${item.cover ? '' : item.title}`;
  if (!covers.has(key)) covers.set(key, item.cover ? standingCover(item.cover, width) : clothCover(item.title));
  return covers.get(key);
}

/** Kırmızı mühürdeki puan. Liste bir ayrıntıya göre sıralıysa o ayrıntının puanı görünür. */
const scoreOf = (item, aspect) => (aspect === null ? item.rating : item.scores[aspect]);
const details = (item) => ASPECTS.map((name, i) => item.scores[i] && `${name} ${item.scores[i]}`).filter(Boolean).join(', ');
function seal(item, aspect) {
  const score = scoreOf(item, aspect);
  return score > 0 && h('span', { class: 'score-seal', title: details(item) || null }, h('span', { class: 'hidden-text' }, aspect === null ? 'Puanın ' : `${ASPECTS[aspect]} puanın `), String(score));
}

/** Ustalık: okudukça dolan beş altın basamak. */
function mastery(item) {
  const read = item.status === 'done' ? item.total ?? item.progress ?? 0 : item.progress ?? 0;
  const { level, name, next } = masteryOf(read);
  return h('p', { class: 'mastery', title: next ? `${fmt.format(next)}. bölümde ${MASTERY[level][1]}` : 'En yüksek ustalık' },
    h('span', { class: 'pips', 'aria-hidden': 'true' }, MASTERY.map((_, i) => h('i', { class: i < level ? 'on' : null }))),
    h('span', {}, h('span', { class: 'hidden-text' }, 'Ustalık: '), name));
}

/** Okunan serinin durumu: nereye kadar çıktı, sen neredesin. */
function reading(item) {
  const { progress, total } = item;
  const read = progress ?? 0;
  const last = lastChapter(item);
  const end = last ?? total;
  const wrong = last !== null && read > last + SLACK; // Böyle bir bölüm yok
  const finished = !wrong && total !== null && total > 0 && read >= Math.max(total, last ?? 0);
  const caughtUp = !wrong && !finished && last !== null && read >= last;
  return { read, last, end, wrong, finished, caughtUp, percent: end ? Math.min(100, Math.floor((read / end) * 100)) : null };
}

/** Bölüm satırı, altın çizgi, durum ve düğmeler. Rafta da büyük kapağın yanında da aynıdır. */
function progressOf(item, actions, key) {
  const { read, last, end, wrong, finished, caughtUp, percent } = reading(item);
  const turkish = !wrong && turkishOf(item);
  const plus = wrong
    ? h('button', { type: 'button', class: 'seal-btn wide-btn', 'data-key': key('plus'), onclick: () => actions.fix(item, last) }, `${fmt.format(last)}. bölüm yap`)
    : finished
    ? h('button', { type: 'button', class: 'seal-btn wide-btn', 'data-key': key('plus'), onclick: () => actions.finish(item) }, 'Bitirdim')
    : !caughtUp && h('button', { type: 'button', class: 'seal-btn plus', 'data-key': key('plus'), 'aria-label': `+1 bölüm, ${item.title}`, onclick: () => actions.step(item, 1) }, '+1');
  return [
    h('div', { class: 'reading' },
      h('p', { class: 'chapter-line' }, h('span', { class: 'word' }, 'Bölüm '), h('b', {}, fmt.format(read)), end ? ` / ${fmt.format(end)}` : ''),
      h('div', { class: 'gold-bar', 'aria-hidden': 'true' }, h('i', { style: `width:${percent ?? 0}%` }))),
    !wrong && !finished && plus,
    h('p', { class: `book-note${wrong ? ' alarm' : ' left-line'}` }, wrong ? `Bu serinin son bölümü ${fmt.format(last)}`
      : finished ? 'Son bölüme geldin' : caughtUp ? 'Son çıkan bölümdesin' : end ? [h('span', {}, `${fmt.format(Math.ceil(end - read))} bölüm kaldı`), h('span', {}, `%${percent}`)] : 'Seri devam ediyor'),
    turkish && h('p', { class: 'book-note tr' }, turkishFor(turkish, item.progress), turkish.human && `. ${turkishHuman(turkish)}`),
    (wrong || finished) && plus,
  ];
}

/** Rafta duran seri. Kapağa basınca kaydı açılır. */
function book(item, actions, aspect) {
  const key = (name) => `${name}-${item.id}`;
  const turkish = item.status === 'planned' && turkishOf(item);
  const minus = h('button', { type: 'button', class: 'minus', 'data-key': key('minus'), disabled: !item.progress, 'aria-label': `−1 bölüm, ${item.title}`, onclick: () => actions.step(item, -1) }, '−1');
  const start = (label, long) => h('button', { type: 'button', class: 'line-btn wide-btn', 'data-key': key('start'), 'aria-label': `${item.title}: ${long}`, onclick: () => actions.start(item) }, label);
  const chapters = item.total ?? item.progress;
  return h('li', { class: `book is-${item.status}` },
    h('button', { type: 'button', class: 'book-cover', 'data-key': key('edit'), 'aria-label': `${item.title}: düzenle`, onclick: () => actions.edit(item) },
      h('span', { class: 'book-body' }, coverOnShelf(item, 240), seal(item, aspect), actions.bumped === item.id && h('i', { class: 'slash', 'aria-hidden': 'true' }))),
    h('i', { class: 'board', 'aria-hidden': 'true' }),
    h('div', { class: 'book-text' },
      h('h3', {}, item.title),
      ...(item.status === 'active' ? [...progressOf(item, actions, key), h('div', { class: 'book-foot' }, mastery(item), minus)]
        : item.status === 'planned' ? [
          h('p', { class: 'book-note' }, [KINDS[item.kind] ?? item.creator, item.total && `${fmt.format(item.total)} bölüm`].filter(Boolean).join(', ')),
          turkish && h('p', { class: 'book-note tr' }, turkishShort(turkish), turkish.ai && ', yapay zekâ çevirisi'),
          start('Başla', 'okumaya başla')]
        : item.status === 'dropped' ? [
          h('p', { class: 'book-note' }, item.progress ? `${fmt.format(item.progress)}. bölümde bıraktın` : 'Başlamadan bıraktın'),
          start('Devam et', 'okumaya devam et')]
        : [h('p', { class: 'book-note' }, [chapters && `${fmt.format(chapters)} bölüm`, item.finishedAt && new Date(`${item.finishedAt}T00:00`).toLocaleDateString('tr-TR', { month: 'short', year: 'numeric' })].filter(Boolean).join(', ')),
          h('div', { class: 'book-foot' }, mastery(item))])));
}

/** Masaüstünde fenerin altında duran seri: en son okuduğun, büyük kapağıyla. */
function lantern(item, actions, aspect) {
  const key = (name) => `${name}-${item.id}`;
  return h('article', { class: 'lead-book' },
    h('button', { type: 'button', class: 'book-cover', 'data-key': key('edit'), 'aria-label': `${item.title}: düzenle`, onclick: () => actions.edit(item) },
      h('span', { class: 'book-body' }, coverOnShelf(item, 300), seal(item, aspect), actions.bumped === item.id && h('i', { class: 'slash', 'aria-hidden': 'true' }))),
    h('div', { class: 'lead-text' },
      h('p', { class: 'lead-label' }, 'Kaldığın yer'),
      h('h2', { class: `lead-title${lengthClass(item.title)}` }, item.title),
      h('p', { class: 'book-note' }, [KINDS[item.kind], item.creator].filter(Boolean).join(', ')),
      h('div', { class: 'lead-reading' }, progressOf(item, actions, key)),
      h('div', { class: 'book-foot' }, mastery(item),
        h('button', { type: 'button', class: 'minus', 'data-key': key('minus'), disabled: !item.progress, 'aria-label': `−1 bölüm, ${item.title}`, onclick: () => actions.step(item, -1) }, '−1'))));
}

// Durum, sekmedeki kısa adı ve başlıktaki adı
const PARTS = [['active', 'Okuyorum', 'Okuyorum'], ['planned', 'Sırada', 'Sırada'], ['done', 'Bitirdim', 'Bitirdiklerim'], ['dropped', 'Bıraktım', 'Yarım bıraktıklarım']];
const WIDE = matchMedia('(min-width: 1000px)');

const SORTS = { recent: 'Son okuduğum', title: 'Ada göre (A-Z)' };
const SCORE_SORTS = { rating: 'Genel puan', ...Object.fromEntries(ASPECTS.map((name, i) => [`score${i}`, name])) };
const SORT_KEY = 'hobi-takip:mine';
const byTitle = (a, b) => a.title.localeCompare(b.title, 'tr');

/** Serilerim sekmesi. actions: add, edit, step, start, finish, fill, filled ve az önce değişen kaydın kimliği (bumped). */
export function createMine(actions) {
  let list = [];
  let part = 'active';
  let only = ''; // Seçili etiket ya da "kind:manhwa" gibi bir çeşit
  let query = '';
  let sort = 'recent';
  try { sort = Object.hasOwn({ ...SORTS, ...SCORE_SORTS }, localStorage.getItem(SORT_KEY) ?? '') ? localStorage.getItem(SORT_KEY) : 'recent'; } catch { /* saklanamıyorsa hep aynı sırayla açılır */ }

  const parts = h('div', { class: 'shelf-tabs', role: 'group', 'aria-label': 'Durum' });
  const search = h('input', { type: 'search', placeholder: 'Listende ara', 'aria-label': 'Listende ara', oninput: () => { query = foldText(search.value.trim()); draw(); } });
  const picker = h('select', { 'aria-label': 'Çeşit ya da etiket', 'data-key': 'mine-tag', onchange: () => { only = picker.value; draw(); } });
  const sorter = h('select', { 'aria-label': 'Sıralama', onchange: () => {
    sort = sorter.value;
    try { localStorage.setItem(SORT_KEY, sort); } catch { /* saklanamazsa önemli değil */ }
    draw();
  } }, ...[SORTS, SCORE_SORTS].map((all) => Object.entries(all).map(([v, l]) => h('option', { value: v, selected: v === sort }, l)))
    .map((options, i) => (i ? h('optgroup', { label: 'Puanıma göre' }, options) : options)));
  const aspect = () => (sort.startsWith('score') ? Number(sort.slice(5)) : null);
  const bar = h('div', { class: 'shelf-find', hidden: !WIDE.matches }, search, picker, sorter);
  const count = h('p', { class: 'shelf-count', role: 'status' });
  const toggle = h('button', { type: 'button', class: 'quiet with-glyph', 'aria-expanded': 'false', 'data-key': 'find', onclick: () => showBar(bar.hidden) }, icon('suz'), 'Ara ve sırala');
  const add = h('button', { type: 'button', class: 'seal-btn', 'data-key': 'add', onclick: () => actions.add() }, 'Seri ekle');
  const notice = h('div', { class: 'shelf-notice' });
  const tools = h('div', { class: 'shelf-tools' }, count, toggle, add, bar);
  const front = h('div', { class: 'library-lead' });
  const body = h('div', { class: 'shelves' });
  const el = h('div', { class: 'mine' },
    h('section', { class: 'library' }, h('div', { class: 'library-art', 'aria-hidden': 'true' }, h('i', { class: 'lantern-glow' })),
      h('div', { class: 'library-in' }, brushTitle('Serilerim'), front)),
    parts, tools, notice, body);
  const fill = createCoverFill(actions, () => draw());
  function showBar(open) {
    bar.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) search.focus({ preventScroll: true });
    else if (query || only) { search.value = query = only = ''; draw(); }
  }
  WIDE.addEventListener('change', () => { bar.hidden = !WIDE.matches && !query && !only; draw(); });
  // Sekme açıkken sıra değişmez; +1 bölüm dediğin seri elinin altından kaçmasın.
  let order = new Map();

  const matches = (i) => (!only || (only.startsWith('kind:') ? i.kind === only.slice(5) : i.tags.includes(only))) && (!query || foldText(`${i.title} ${i.creator}`).includes(query));
  function sorted(status) {
    const items = list.filter((i) => i.status === status && matches(i));
    if (sort === 'title') return items.sort(byTitle);
    if (Object.hasOwn(SCORE_SORTS, sort)) return items.sort((a, b) => scoreOf(b, aspect()) - scoreOf(a, aspect()) || b.rating - a.rating || byRecent(a, b));
    if (status === 'done') return items.sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '') || byRecent(a, b));
    return items.sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1) || byRecent(a, b));
  }

  const filtering = () => !!only || !!query;
  /** Fenerin altındaki seri: yalnızca geniş ekranda, son okunana göre sıralıyken. */
  const leading = () => (WIDE.matches && !filtering() && sort === 'recent' && ['active', 'all'].includes(part) ? sorted('active')[0] ?? null : null);

  function section(status, title, lead) {
    const items = sorted(status);
    // Ararken başka durumdaki seriler de bulunsun diye bütün raflara bakılır.
    if (part !== 'all' && part !== status && !filtering()) return null;
    if (!items.length && (part === 'all' || filtering()) && (status !== 'active' || filtering())) return null;
    const rest = items.filter((i) => i !== lead);
    const alone = part === status && !filtering();
    return h('section', { 'aria-labelledby': `m-${status}` },
      h('h2', { id: `m-${status}`, class: alone ? 'hidden-text' : 'ruled' }, title),
      rest.length ? h('ul', { class: `books${status === 'done' || status === 'dropped' ? ' small-books' : ''}` }, rest.map((i) => book(i, actions, aspect())))
        : !lead && h('p', { class: 'blank' }, {
          active: list.some((i) => i.status === 'planned') ? 'Şu an okuduğun bir seri yok. Sıradakilerden birine başlayabilirsin.' : 'Şu an okuduğun bir seri yok.',
          planned: 'Sırada bekleyen bir seri yok.',
          dropped: 'Yarım bıraktığın bir seri yok. Bir seriyi bırakmak için kapağına basıp durumunu değiştir.',
          done: 'Henüz bitirdiğin bir seri yok.',
        }[status]));
  }

  /** Listendeki çeşitler ve etiketler, kaç seride geçtikleriyle. */
  function drawPicker() {
    const tally = (values) => [...values.reduce((m, v) => m.set(v, (m.get(v) ?? 0) + 1), new Map())].sort((a, b) => b[1] - a[1]);
    const kinds = tally(list.map((i) => i.kind).filter(Boolean)).map(([k, n]) => [`kind:${k}`, `${KINDS[k]} (${n})`]);
    const tags = tally(list.flatMap((i) => i.tags)).map(([t, n]) => [t, `${tagName(t)} (${n})`]);
    if (![...kinds, ...tags].some(([v]) => v === only)) only = '';
    const group = (label, options) => options.length > 0 && h('optgroup', { label }, options.map(([v, l]) => h('option', { value: v }, l)));
    picker.replaceChildren(...[h('option', { value: '' }, 'Bütün seriler'), group('Çeşit', kinds), group('Etiket', tags)].filter(Boolean));
    picker.value = only;
    picker.hidden = !kinds.length && !tags.length;
  }

  function draw() {
    const key = document.activeElement?.dataset?.key;
    parts.hidden = !list.length;
    toggle.hidden = !list.length;
    if (!list.length) {
      bar.hidden = true;
      count.textContent = '';
      front.replaceChildren();
      notice.replaceChildren();
      body.replaceChildren(h('p', { class: 'blank' }, 'Rafların boş. Yolculuk ilk bölümle başlar: ', h('a', { href: '#manga/arsiv' }, 'Arşiv'), '’den okuduğun bir seriyi seç ya da kendin ekle.'), h('div', { class: 'bare-shelves', 'aria-hidden': 'true' }, h('i', { class: 'board' }), h('i', { class: 'board' })));
      return;
    }
    const size = (s) => list.filter((i) => i.status === s).length;
    parts.replaceChildren(...[...PARTS.map(([s, t]) => [s, t, size(s)]), ['all', 'Hepsi', list.length]].map(([v, label, n]) => h('button', {
      type: 'button', 'data-key': `part-${v}`, 'aria-pressed': String(part === v), onclick: () => { part = v; draw(); },
    }, h('span', {}, label), h('small', {}, fmt.format(n)))));
    if (WIDE.matches) bar.hidden = false;
    drawPicker();
    const strip = fill.view(list);
    notice.replaceChildren(strip ?? '');
    notice.hidden = !strip;
    const lead = leading();
    front.replaceChildren(lead ? lantern(lead, actions, aspect()) : '');
    el.classList.toggle('has-lead', !!lead);
    const seen = filtering() ? list.filter(matches).length : part === 'all' ? list.length : size(part);
    count.textContent = filtering() ? `${fmt.format(seen)} seri bulundu` : `${fmt.format(seen)} seri`;
    const sections = PARTS.map(([s, , t]) => section(s, t, lead)).filter(Boolean);
    body.replaceChildren(...(sections.length ? sections : [h('p', { class: 'blank' }, 'Listende buna uyan bir seri yok. Bütün katalogda aramak için ', h('a', { href: '#manga/arsiv' }, 'Arşiv'), '’e geç.')]));
    // Son bölüme gelince +1 düğmesi kalkar; odak yanındaki düğmede kalsın.
    if (key) [key, key.replace('plus-', 'minus-')].map((k) => el.querySelector(`[data-key="${CSS.escape(k)}"]`)).find(Boolean)?.focus({ preventScroll: true });
  }

  return {
    el,
    update(items) { list = items; draw(); },
    /** Sekme her açıldığında son okunanı başa alır. */
    open() { order = new Map([...list].sort(byRecent).map((i, n) => [i.id, n])); },
    /** Üstteki büyüteç: listende arama kutusunu açar. Liste boşsa false döner, arşive gidilir. */
    search() {
      if (!list.length) return false;
      showBar(true);
      search.scrollIntoView({ block: 'center' });
      return true;
    },
  };
}
