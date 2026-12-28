import { h } from './dom.js';
import { coverImg } from './cover.js';
import { byRecent } from './manga-stats.js';
import { lastChapter, SLACK } from './latest.js';
import { tagName } from './manga-tags.js';
import { turkishFor, turkishOf, turkishShort } from './turkish.js';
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

/** Okunan seri: ilki geniş el parşömeni, diğerleri asma parşömen. Kapağı varsa resmin yerini alır. */
function scroll(item, wide, actions) {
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
        item.creator && h('p', { class: 'by' }, item.creator),
        h('p', { class: `chapter${actions.bumped === item.id ? ' bump' : ''}` }, 'Bölüm ', h('strong', { class: chapter.length > 3 ? 'tight' : null }, chapter)),
        end ? h('div', { class: 'path', role: 'img', 'aria-label': `Son bölüm ${fmt.format(end)}` }, h('div', {}, h('i', { style: `width:${Math.min(100, (read / end) * 100)}%` })), read < end && fmt.format(end)) : null,
        h('p', { class: `left-info state${wrong ? ' alarm' : ''}` }, wrong ? `Bu serinin son bölümü ${fmt.format(last)}`
          : finished ? 'Son bölüme geldin' : caughtUp ? 'Son çıkan bölümdesin, yenisi bekleniyor'
          : end ? `${fmt.format(Math.ceil(end - read))} bölüm kaldı` : 'Seri devam ediyor'),
        !wrong && turkish && h('p', { class: 'left-info' }, turkishFor(turkish, progress)),
        h('div', { class: 'controls' },
          wrong
            ? h('button', { type: 'button', class: 'seal-btn', 'data-key': key('plus'), onclick: () => actions.fix(item, last) }, `${fmt.format(last)}. bölüm yap`)
            : finished
            ? h('button', { type: 'button', class: 'seal-btn', 'data-key': key('plus'), onclick: () => actions.finish(item) }, 'Bitirdim')
            : !caughtUp && h('button', { type: 'button', class: 'seal-btn', 'data-key': key('plus'), 'aria-label': `${item.title}: bir bölüm okudum`, onclick: () => actions.step(item, 1) }, '+1 bölüm'),
          h('button', { type: 'button', class: 'quiet', 'data-key': key('minus'), disabled: !progress, 'aria-label': `${item.title}: bir bölüm geri al`, onclick: () => actions.step(item, -1) }, '−1'),
          h('button', { type: 'button', class: 'quiet', 'data-key': key('edit'), 'aria-label': `${item.title}: düzenle`, onclick: () => actions.edit(item) }, 'Düzenle')))));
}

/** Liste satırı: sıradaki seri dikişli kitap, yarım bırakılan seri sarılı parşömen olarak durur. */
function row(item, actions) {
  const dropped = item.status === 'dropped';
  const turkish = turkishOf(item);
  const info = (dropped
    ? [item.progress ? `${fmt.format(item.progress)}. bölümde bıraktın` : 'Başlamadan bıraktın']
    : [item.creator, item.total && `${fmt.format(item.total)} bölüm`]).filter(Boolean).join(', ');
  return h('li', {},
    item.cover ? coverImg(item.cover, 58, { class: 'thumb' })
      : h('span', { class: `${dropped ? 'rolled' : 'booklet'} cloth-${hash(item.title) % 6}`, 'aria-hidden': 'true' }, !dropped && h('span', {}, item.title)),
    h('button', { type: 'button', class: 'next-name', 'data-key': `edit-${item.id}`, onclick: () => actions.edit(item) },
      h('strong', {}, item.title), info && h('span', {}, info), turkish && h('span', { class: 'tr' }, turkishShort(turkish))),
    h('button', { type: 'button', class: 'line-btn', 'data-key': `start-${item.id}`, 'aria-label': `${item.title}: ${dropped ? 'okumaya devam et' : 'okumaya başla'}`, onclick: () => actions.start(item) }, dropped ? 'Devam et' : 'Başla'));
}

/** Kütüphanedeki kutulu cilt; kalınlığı serinin uzunluğunu gösterir. */
function volume(item, actions) {
  const seed = hash(item.title);
  const chapters = item.total ?? item.progress ?? 0;
  // Uzun adlar sırttaki etikete iki ya da üç satırda sığar.
  const lines = Math.min(3, Math.ceil(item.title.length / 15));
  const width = Math.round([46, 62, 82][lines - 1] + Math.min(34, chapters / 11));
  const label = [item.title, item.creator, chapters && `${fmt.format(chapters)} bölüm`, item.rating && `puan ${item.rating}`].filter(Boolean).join(', ');
  return h('li', {}, h('button', {
    type: 'button', class: `vol cloth-${seed % 6}${['', ' long', ' xlong'][lines - 1]}`, style: `width:${width}px;height:${(lines > 1 ? 224 : 206) + (seed >> 4) % 3 * 9}px`,
    title: label, 'aria-label': label, 'data-key': `edit-${item.id}`, onclick: () => actions.edit(item),
  }, h('span', { class: 'vol-title' }, item.title), item.rating > 0 && h('span', { class: 'stamp' }, String(item.rating))));
}

const PARTS = [['active', 'Devam ettiklerim'], ['planned', 'Sırada'], ['dropped', 'Yarım bıraktıklarım'], ['done', 'Bitirdiklerim']];

/** Serilerim sekmesi. actions: add, edit, step, start, finish ve az önce değişen kaydın kimliği (bumped). */
export function createMine(actions) {
  const el = h('div', { class: 'parts' });
  let list = [];
  let part = 'all';
  let tag = '';
  // Sekme açıkken sıra değişmez; +1 bölüm dediğin seri elinin altından kaçmasın.
  let order = new Map();

  function sorted(status) {
    const items = list.filter((i) => i.status === status && (!tag || i.tags.includes(tag)));
    if (status === 'done') return items.sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? '') || byRecent(a, b));
    return items.sort((a, b) => (order.get(a.id) ?? -1) - (order.get(b.id) ?? -1) || byRecent(a, b));
  }

  function section(status, title) {
    const items = sorted(status);
    if (part !== 'all' && part !== status) return null;
    const body = {
      active: () => h('div', { class: 'scrolls' }, items.map((i, n) => scroll(i, n === 0, actions))),
      planned: () => h('ul', { class: 'next' }, items.map((i) => row(i, actions))),
      dropped: () => h('ul', { class: 'next' }, items.map((i) => row(i, actions))),
      done: () => h('ul', { class: 'vols' }, items.map((i) => volume(i, actions))),
    }[status];
    if (!items.length && status !== 'active' && part === 'all') return null;
    return h('section', { 'aria-labelledby': `m-${status}` },
      h('h2', { id: `m-${status}` }, title),
      items.length ? body() : h('p', { class: 'blank' }, {
        active: tag ? 'Bu etikette okuduğun bir seri yok.' : list.some((i) => i.status === 'planned') ? 'Şu an okuduğun bir seri yok. Sıradakilerden birine başlayabilirsin.' : 'Şu an okuduğun bir seri yok.',
        planned: 'Sırada bekleyen bir seri yok.',
        dropped: 'Yarım bıraktığın bir seri yok. Bir seriyi bırakmak için Düzenle’ye basıp durumunu değiştir.',
        done: 'Henüz bitirdiğin bir seri yok.',
      }[status]));
  }

  function draw() {
    const key = document.activeElement?.dataset?.key;
    if (!list.length) {
      el.replaceChildren(h('section', {}, h('p', { class: 'blank' }, 'Yolculuk ilk bölümle başlar. ', h('a', { href: '#manga/seriler' }, 'Seriler'), ' sekmesinden okuduğun bir seriyi seç ya da kendin ekle.')));
      return;
    }
    const count = (s) => list.filter((i) => i.status === s).length;
    const tags = new Map();
    for (const i of list) for (const t of i.tags) tags.set(t, (tags.get(t) ?? 0) + 1);
    if (!tags.has(tag)) tag = '';
    const picker = tags.size > 0 && h('select', { 'aria-label': 'Etiket', 'data-key': 'mine-tag', onchange: (e) => { tag = e.target.value; draw(); } },
      h('option', { value: '' }, 'Bütün etiketler'),
      [...tags].sort((a, b) => b[1] - a[1]).map(([t, n]) => h('option', { value: t, selected: t === tag }, `${tagName(t)} (${n})`)));
    el.replaceChildren(
      h('div', { class: 'chips', role: 'group', 'aria-label': 'Durum' },
        [['all', 'Hepsi', list.length], ...PARTS.map(([s, t]) => [s, t, count(s)])].map(([v, label, n]) => h('button', {
          type: 'button', 'data-key': `part-${v}`, 'aria-pressed': String(part === v), onclick: () => { part = v; draw(); },
        }, label, h('small', {}, fmt.format(n)))), picker),
      ...PARTS.map(([s, t]) => section(s, t)).filter(Boolean));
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
