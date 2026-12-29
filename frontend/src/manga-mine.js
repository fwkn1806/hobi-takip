import { h } from './dom.js';
import { coverImg } from './cover.js';
import { createCoverFill } from './cover-fill.js';
import { byRecent } from './manga-stats.js';
import { lastChapter, SLACK } from './latest.js';
import { tagName } from './manga-tags.js';
import { ASPECTS, KINDS } from './model.js';
import { foldText } from './titles.js';
import { turkishFor, turkishHuman, turkishOf, turkishShort } from './turkish.js';
import { handscrollArt, hash, scrollArt } from './ink.js';

const fmt = new Intl.NumberFormat('tr-TR');

// Resimler her çizimde yeniden üretilmesin diye saklanır.
const drawn = new Map();
function drawing(kind, name, make) {
  const key = `${kind}:${name}`;
  if (!drawn.has(key)) {
    const el = h('div', { class: `art art-${kind}`, 'aria-hidden': 'true' });
    el.innerHTML = make(name);
    drawn.set(key, el);
  }
  return drawn.get(key);
}

/** Kartın kapağı. +1 her basıldığında yeniden yüklenip göz kırpmasın diye aynı resim kullanılır. */
const covers = new Map();
function coverImage({ id, cover }, wide) {
  const size = !wide ? 'card' : matchMedia('(max-width: 760px)').matches ? 'phone' : 'wide';
  const key = `${size}:${id}:${cover}`;
  if (!covers.has(key)) {
    const el = h('div', { class: 'art art-cover' }, coverImg(cover, size === 'wide' ? 560 : 370, {
      // Özgünü küçük olan kapak geniş karta gerilmez, dar durur.
      onload: (e) => { if (size === 'wide') el.classList.toggle('narrow', e.target.naturalWidth < 560); },
    }));
    covers.set(key, el);
  }
  return covers.get(key);
}

/** "Manhwa, Yazar Adı" */
const about = (item) => [KINDS[item.kind], item.creator].filter(Boolean).join(', ');

/** Kırmızı mühürdeki puan. Liste bir ayrıntıya göre sıralıysa o ayrıntının puanı görünür. */
const scoreOf = (item, aspect) => (aspect === null ? item.rating : item.scores[aspect]);
const details = (item) => ASPECTS.map((name, i) => item.scores[i] && `${name} ${item.scores[i]}`).filter(Boolean).join(', ');
function seal(item, aspect) {
  const score = scoreOf(item, aspect);
  return score > 0 && h('span', { class: 'score-seal', title: details(item) || null }, h('b', {}, String(score)), h('small', {}, aspect === null ? 'Puanım' : ASPECTS[aspect]));
}

/** Okunan seri: ilki geniş el parşömeni, diğerleri asma parşömen. Kapağı varsa resmin yerini alır. */
function scroll(item, wide, actions, aspect) {
  const { progress, total } = item;
  const read = progress ?? 0;
  const last = lastChapter(item);
  const end = last ?? total;
  const wrong = last !== null && read > last + SLACK; // Böyle bir bölüm yok
  const finished = !wrong && total !== null && total > 0 && read >= Math.max(total, last ?? 0);
  const caughtUp = !wrong && !finished && last !== null && read >= last;
  const key = (name) => `${name}-${item.id}`;
  const chapter = String(progress ?? 0);
  const turkish = turkishOf(item);
  return h('article', { class: `hang silk-${hash(item.title) % 5}${wide ? ' wide' : ''}${item.cover ? ' has-cover' : ''}` },
    h('div', { class: 'sheet' },
      wide && drawing(item.cover ? 'wide-plain' : 'wide', item.title, (name) => handscrollArt(name, !item.cover)),
      item.cover ? coverImage(item, wide)
        : wide ? drawing('hero', item.title, (name) => scrollArt(name, 3)) : drawing('tall', item.title, (name) => scrollArt(name)),
      h('div', { class: 'words' },
        h('h3', {}, item.title),
        about(item) && h('p', { class: 'by' }, about(item)),
        h('p', { class: `chapter${actions.bumped === item.id ? ' bump' : ''}` }, 'Bölüm ', h('strong', { class: chapter.length > 3 ? 'tight' : null }, chapter), seal(item, aspect)),
        end ? h('div', { class: 'path', role: 'img', 'aria-label': `Son bölüm ${fmt.format(end)}` }, h('div', {}, h('i', { style: `width:${Math.min(100, (read / end) * 100)}%` })), read < end && fmt.format(end)) : null,
        h('p', { class: `left-info state${wrong ? ' alarm' : ''}` }, wrong ? `Bu serinin son bölümü ${fmt.format(last)}`
          : finished ? 'Son bölüme geldin' : caughtUp ? 'Son çıkan bölümdesin, yenisi bekleniyor'
          : end ? `${fmt.format(Math.ceil(end - read))} bölüm kaldı` : 'Seri devam ediyor'),
        !wrong && turkish && h('p', { class: 'left-info' }, turkishFor(turkish, progress)),
        !wrong && turkish?.human && h('p', { class: 'left-info' }, turkishHuman(turkish)),
        h('div', { class: 'controls' },
          wrong
            ? h('button', { type: 'button', class: 'seal-btn', 'data-key': key('plus'), onclick: () => actions.fix(item, last) }, `${fmt.format(last)}. bölüm yap`)
            : finished
            ? h('button', { type: 'button', class: 'seal-btn', 'data-key': key('plus'), onclick: () => actions.finish(item) }, 'Bitirdim')
            : !caughtUp && h('button', { type: 'button', class: 'seal-btn', 'data-key': key('plus'), 'aria-label': `+1 bölüm, ${item.title}`, onclick: () => actions.step(item, 1) }, '+1 bölüm'),
          h('button', { type: 'button', class: 'quiet', 'data-key': key('minus'), disabled: !progress, 'aria-label': `−1 bölüm, ${item.title}`, onclick: () => actions.step(item, -1) }, '−1'),
          h('button', { type: 'button', class: 'quiet', 'data-key': key('edit'), 'aria-label': `${item.title}: düzenle`, onclick: () => actions.edit(item) }, 'Düzenle')))));
}

/** Liste satırı: sıradaki seri dikişli kitap, yarım bırakılan seri sarılı parşömen olarak durur. */
function row(item, actions, aspect) {
  const dropped = item.status === 'dropped';
  const turkish = turkishOf(item);
  const info = (dropped
    ? [item.progress ? `${fmt.format(item.progress)}. bölümde bıraktın` : 'Başlamadan bıraktın']
    : [KINDS[item.kind] ?? item.creator, item.total && `${fmt.format(item.total)} bölüm`]).filter(Boolean).join(', ');
  return h('li', {},
    item.cover ? coverImg(item.cover, 58, { class: 'thumb' })
      : h('span', { class: `${dropped ? 'rolled' : 'booklet'} cloth-${hash(item.title) % 6}`, 'aria-hidden': 'true' }, !dropped && h('span', {}, item.title)),
    h('button', { type: 'button', class: 'next-name', 'data-key': `edit-${item.id}`, onclick: () => actions.edit(item) },
      h('strong', {}, item.title), info && h('span', {}, info), turkish && h('span', { class: 'tr' }, turkishShort(turkish), turkish.ai && ', yapay zekâ çevirisi')),
    dropped && scoreOf(item, aspect) > 0 && h('span', { class: 'stamp', title: 'Puanın' }, String(scoreOf(item, aspect))),
    h('button', { type: 'button', class: 'line-btn', 'data-key': `start-${item.id}`, 'aria-label': `${item.title}: ${dropped ? 'okumaya devam et' : 'okumaya başla'}`, onclick: () => actions.start(item) }, dropped ? 'Devam et' : 'Başla'));
}

/** Kütüphanedeki kutulu cilt; kalınlığı serinin uzunluğunu gösterir. */
function volume(item, actions, aspect) {
  const seed = hash(item.title);
  const chapters = item.total ?? item.progress ?? 0;
  // Uzun adlar sırttaki etikete iki ya da üç satırda sığar.
  const lines = Math.min(3, Math.ceil(item.title.length / 15));
  const width = Math.round([46, 62, 82][lines - 1] + Math.min(34, chapters / 11));
  const label = [item.title, about(item), chapters && `${fmt.format(chapters)} bölüm`, item.rating && `puan ${item.rating}`, details(item)].filter(Boolean).join(', ');
  return h('li', {}, h('button', {
    type: 'button', class: `vol cloth-${seed % 6}${['', ' long', ' xlong'][lines - 1]}`, style: `width:${width}px;height:${(lines > 1 ? 224 : 206) + (seed >> 4) % 3 * 9}px`,
    title: label, 'aria-label': label, 'data-key': `edit-${item.id}`, onclick: () => actions.edit(item),
  }, h('span', { class: 'vol-title' }, item.title), scoreOf(item, aspect) > 0 && h('span', { class: 'stamp' }, String(scoreOf(item, aspect)))));
}

const PARTS = [['active', 'Devam ettiklerim'], ['planned', 'Sırada'], ['dropped', 'Yarım bıraktıklarım'], ['done', 'Bitirdiklerim']];

const SORTS = { recent: 'Son okuduğum', title: 'Ada göre (A-Z)' };
const SCORE_SORTS = { rating: 'Genel puan', ...Object.fromEntries(ASPECTS.map((name, i) => [`score${i}`, name])) };
const SORT_KEY = 'hobi-takip:mine';
const byTitle = (a, b) => a.title.localeCompare(b.title, 'tr');

/** Serilerim sekmesi. actions: add, edit, step, start, finish, fill, filled ve az önce değişen kaydın kimliği (bumped). */
export function createMine(actions) {
  let list = [];
  let part = 'all';
  let only = ''; // Seçili etiket ya da "kind:manhwa" gibi bir çeşit
  let query = '';
  let sort = 'recent';
  try { sort = Object.hasOwn({ ...SORTS, ...SCORE_SORTS }, localStorage.getItem(SORT_KEY) ?? '') ? localStorage.getItem(SORT_KEY) : 'recent'; } catch { /* saklanamıyorsa hep aynı sırayla açılır */ }

  const parts = h('div', { class: 'chips', role: 'group', 'aria-label': 'Durum' });
  const search = h('input', { type: 'search', placeholder: 'Listende ara', 'aria-label': 'Listende ara', oninput: () => { query = foldText(search.value.trim()); draw(); } });
  const picker = h('select', { 'aria-label': 'Çeşit ya da etiket', 'data-key': 'mine-tag', onchange: () => { only = picker.value; draw(); } });
  const sorter = h('select', { 'aria-label': 'Sıralama', onchange: () => {
    sort = sorter.value;
    try { localStorage.setItem(SORT_KEY, sort); } catch { /* saklanamazsa önemli değil */ }
    draw();
  } }, ...[SORTS, SCORE_SORTS].map((all) => Object.entries(all).map(([v, l]) => h('option', { value: v, selected: v === sort }, l)))
    .map((options, i) => (i ? h('optgroup', { label: 'Puanıma göre' }, options) : options)));
  const aspect = () => (sort.startsWith('score') ? Number(sort.slice(5)) : null);
  const bar = h('div', { class: 'catalog-top' }, search, picker, sorter);
  const notice = h('div', {});
  const tools = h('div', { class: 'tools' }, parts, bar, notice);
  const body = h('div', { class: 'parts' });
  const el = h('div', { class: 'parts' }, tools, body);
  const fill = createCoverFill(actions, () => draw());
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

  function section(status, title) {
    const items = sorted(status);
    if (part !== 'all' && part !== status) return null;
    const content = {
      active: () => h('div', { class: 'scrolls' }, items.map((i, n) => scroll(i, n === 0, actions, aspect()))),
      planned: () => h('ul', { class: 'next' }, items.map((i) => row(i, actions, aspect()))),
      dropped: () => h('ul', { class: 'next' }, items.map((i) => row(i, actions, aspect()))),
      done: () => h('ul', { class: 'vols' }, items.map((i) => volume(i, actions, aspect()))),
    }[status];
    if (!items.length && part === 'all' && (status !== 'active' || only || query)) return null;
    return h('section', { 'aria-labelledby': `m-${status}` },
      h('h2', { id: `m-${status}` }, title),
      items.length ? content() : h('p', { class: 'blank' }, only || query ? 'Bu bölümde aradığına uyan bir seri yok.' : {
        active: list.some((i) => i.status === 'planned') ? 'Şu an okuduğun bir seri yok. Sıradakilerden birine başlayabilirsin.' : 'Şu an okuduğun bir seri yok.',
        planned: 'Sırada bekleyen bir seri yok.',
        dropped: 'Yarım bıraktığın bir seri yok. Bir seriyi bırakmak için Düzenle’ye basıp durumunu değiştir.',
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
    tools.hidden = !list.length;
    if (!list.length) {
      body.replaceChildren(h('section', {}, h('p', { class: 'blank' }, 'Yolculuk ilk bölümle başlar. ', h('a', { href: '#manga/seriler' }, 'Seriler'), ' sekmesinden okuduğun bir seriyi seç ya da kendin ekle.')));
      return;
    }
    const count = (s) => list.filter((i) => i.status === s).length;
    parts.replaceChildren(...[['all', 'Hepsi', list.length], ...PARTS.map(([s, t]) => [s, t, count(s)])].map(([v, label, n]) => h('button', {
      type: 'button', 'data-key': `part-${v}`, 'aria-pressed': String(part === v), onclick: () => { part = v; draw(); },
    }, label, h('small', {}, fmt.format(n)))));
    bar.hidden = list.length < 4 && !only && !query;
    drawPicker();
    const strip = fill.view(list);
    notice.replaceChildren(strip ?? '');
    notice.hidden = !strip;
    const sections = PARTS.map(([s, t]) => section(s, t)).filter(Boolean);
    body.replaceChildren(...(sections.length ? sections : [h('p', { class: 'blank' }, 'Listende buna uyan bir seri yok. Bütün katalogda aramak için ', h('a', { href: '#manga/seriler' }, 'Seriler'), ' sekmesine geç.')]));
    // Son bölüme gelince +1 düğmesi kalkar; odak yanındaki düğmede kalsın.
    if (key) [key, key.replace('plus-', 'minus-')].map((k) => el.querySelector(`[data-key="${CSS.escape(k)}"]`)).find(Boolean)?.focus({ preventScroll: true });
  }

  return {
    el,
    update(items) { list = items; draw(); },
    /** Sekme her açıldığında son okunanı başa alır. */
    open() { order = new Map([...list].sort(byRecent).map((i, n) => [i.id, n])); },
  };
}
