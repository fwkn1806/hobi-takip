import '@fontsource/protest-revolution/latin-400.css';
import '@fontsource/protest-revolution/latin-ext-400.css';
import './manga.css';
import { h } from './dom.js';
import { mangaStats, rankOf } from './manga-stats.js';
import { handscrollArt, hash, nightScene, scrollArt } from './ink.js';
import { LIN, WU } from './wulin.js';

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

function calligraphy() {
  const el = h('div', { class: 'wulin', 'aria-hidden': 'true' });
  el.innerHTML = `<svg viewBox="0 0 1000 2000"><path d="${WU}"/><path d="${LIN}" transform="translate(0 980)"/></svg>`;
  return el;
}

/** Okunan seri: ilki geniş el parşömeni, diğerleri asma parşömen. */
function scroll(item, wide, actions) {
  const { progress, total } = item;
  const finished = total !== null && total > 0 && (progress ?? 0) >= total;
  const key = (name) => `${name}-${item.id}`;
  const chapter = String(progress ?? 0);
  return h('article', { class: `hang silk-${hash(item.title) % 5}${wide ? ' wide' : ''}` },
    h('div', { class: 'sheet' },
      wide && drawing('wide', item.title, handscrollArt),
      wide ? drawing('hero', item.title, (name) => scrollArt(name, 3)) : drawing('tall', item.title, (name) => scrollArt(name)),
      h('div', { class: 'words' },
        h('h3', {}, item.title),
        item.creator && h('p', { class: 'by' }, item.creator),
        h('p', { class: `chapter${actions.bumped === item.id ? ' bump' : ''}` }, h('strong', { class: chapter.length > 3 ? 'tight' : null }, chapter), '. bölüm'),
        h('p', { class: 'left-info' }, finished ? 'Son bölüme geldin'
          : total ? `${fmt.format(Math.ceil(total - (progress ?? 0)))} bölüm kaldı` : 'Seri devam ediyor'),
        total ? h('div', { class: 'bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.min(100, ((progress ?? 0) / total) * 100)}%` })) : null,
        h('div', { class: 'controls' },
          finished
            ? h('button', { type: 'button', class: 'seal-btn', 'data-key': key('plus'), onclick: () => actions.finish(item) }, 'Bitirdim')
            : h('button', { type: 'button', class: 'seal-btn', 'data-key': key('plus'), 'aria-label': `${item.title}: bir bölüm okudum`, onclick: () => actions.step(item, 1) }, '+1 bölüm'),
          h('button', { type: 'button', class: 'quiet', 'data-key': key('minus'), disabled: !progress, 'aria-label': `${item.title}: bir bölüm geri al`, onclick: () => actions.step(item, -1) }, '−1'),
          h('button', { type: 'button', class: 'quiet', 'data-key': key('edit'), 'aria-label': `${item.title}: düzenle`, onclick: () => actions.edit(item) }, 'Düzenle')))));
}

/** Henüz açılmamış, dikişli bir dövüş kitabı. */
function manual(item, actions) {
  const info = [item.creator, item.total && `${fmt.format(item.total)} bölüm`].filter(Boolean).join(', ');
  return h('li', {},
    h('span', { class: `booklet cloth-${hash(item.title) % 6}`, 'aria-hidden': 'true' }, h('span', {}, item.title)),
    h('button', { type: 'button', class: 'next-name', 'data-key': `edit-${item.id}`, onclick: () => actions.edit(item) },
      h('strong', {}, item.title), info && h('span', {}, info)),
    h('button', { type: 'button', class: 'line-btn', 'data-key': `start-${item.id}`, 'aria-label': `${item.title}: okumaya başla`, onclick: () => actions.start(item) }, 'Başla'));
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

/** Manga sayfası. actions: add, edit, step, start, finish ve az önce değişen kaydın kimliği (bumped). */
export function mangaView(items, actions) {
  const list = items.filter((i) => i.type === 'kitap').sort((a, b) => b.createdAt - a.createdAt);
  const by = (status) => list.filter((i) => i.status === status);
  const active = by('active');
  const planned = by('planned');
  const done = by('done').sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''));
  const stats = mangaStats(list);
  const rank = rankOf(stats.chapters);

  return h('div', { class: 'manga' },
    h('header', { class: 'murim' },
      drawing('scene', 'night', nightScene),
      h('div', { class: 'petals', 'aria-hidden': 'true' }, Array.from({ length: 7 }, () => h('i', {}))),
      h('nav', { 'aria-label': 'Sayfalar' }, h('a', { href: '#' }, 'Giriş'), h('a', { href: '#raf' }, 'Tüm raf'), h('a', { href: '#istatistik' }, 'İstatistik')),
      h('div', { class: 'murim-title' },
        calligraphy(),
        h('div', {},
          h('h1', {}, 'Manga'),
          h('p', { class: 'rank' }, 'Murim rütben: ', h('strong', {}, rank.name)),
          h('div', { class: 'qi', 'aria-hidden': 'true' }, h('i', { style: `width:${rank.percent}%` })),
          h('p', { class: 'rank-next' }, `${fmt.format(stats.chapters)} bölüm okudun. `,
            rank.next ? `${rank.next} olmana ${fmt.format(rank.left)} bölüm kaldı.` : 'Murimin zirvesindesin.'),
          h('button', { type: 'button', class: 'seal-btn', 'data-key': 'add', onclick: actions.add }, 'Seri ekle')))),
    h('main', {},
      h('section', { 'aria-labelledby': 'm-active' },
        h('h2', { id: 'm-active' }, 'Okuyorum'),
        active.length
          ? h('div', { class: 'scrolls' }, active.map((i, n) => scroll(i, n === 0, actions)))
          : h('p', { class: 'blank' }, !list.length ? 'Yolculuk ilk bölümle başlar. Okuduğun bir seriyi ekle, kaldığın yeri burada tut.'
            : planned.length ? 'Şu an okuduğun bir seri yok. Sıradakilerden birine başlayabilirsin.' : 'Şu an okuduğun bir seri yok.')),
      planned.length > 0 && h('section', { 'aria-labelledby': 'm-next' },
        h('h2', { id: 'm-next' }, 'Sırada'),
        h('ul', { class: 'next' }, planned.map((i) => manual(i, actions)))),
      done.length > 0 && h('section', { 'aria-labelledby': 'm-done' },
        h('h2', { id: 'm-done' }, 'Kütüphane'),
        h('ul', { class: 'vols' }, done.map((i) => volume(i, actions))))));
}
