import { h, showDialog } from './dom.js';
import { chapterField } from './chapter-field.js';
import { coverImg } from './cover.js';
import { isFree, setFree } from './latest.js';
import { KINDS, TYPES } from './model.js';
import { loadSummaries, translateLink } from './summaries.js';
import { turkishOf, turkishReady, turkishShort, turkishSource } from './turkish.js';
import { catalogFields, chaptersOf, findMine, getSeries, plainText, PUBLISHING, tagLabels } from './catalog.js';

const fmt = new Intl.NumberFormat('tr-TR');
const STATUS = TYPES.kitap.status;

export const errorText = (e) => (e.busy ? 'Katalog şu an yoğun. On saniye kadar bekleyip tekrar dene.' : 'Katalog açılamadı. Bağlantını kontrol edip tekrar dene.');

export function coverOf(series, width) {
  const url = series.cover?.x250?.x2 ?? series.cover?.x250?.x1;
  return url ? coverImg(url, width) : h('span', { class: 'no-cover' }, series.title);
}

/** Kapaklı seri kartı: iki çubuk arasında asılı küçük bir parşömen. */
export function seriesCard(series, items, open) {
  const mine = findMine(items, series);
  const chapters = chaptersOf(series);
  const turkish = turkishOf(series);
  return h('li', {}, h('button', { type: 'button', class: 'cover-card', 'data-key': `series-${series.id}`, onclick: () => open(series) },
    h('span', { class: 'cover-art' }, coverOf(series, 190), mine && h('span', { class: 'mine-seal' }, STATUS[mine.status])),
    h('strong', {}, series.title),
    h('span', { class: 'cover-meta' }, [KINDS[series.type], chapters && `${fmt.format(chapters)}\u00a0bölüm`].filter(Boolean).join(', ')),
    turkish && h('span', { class: 'cover-meta tr' }, turkishShort(turkish))));
}

/** Konusu: varsa kısa Türkçe özet, altında İngilizce tanıtım. Özeti olmayan seride tanıtım Google Çeviri'de açılabilir. */
function synopsis(s) {
  const el = h('div', { class: 'synopsis' });
  const text = plainText(s.description);
  loadSummaries().then((all) => {
    const summary = Object.hasOwn(all, s.id) ? all[s.id] : null;
    const link = text && h('a', { class: 'translate', href: translateLink(text), target: '_blank', rel: 'noopener' }, "Türkçesini Google Çeviri'de oku");
    const english = text && h('details', {}, h('summary', {}, summary ? 'Uzun tanıtımı (İngilizce)' : 'Konusu (İngilizce)'), h('p', { lang: 'en' }, text), summary && link);
    el.replaceChildren(...[summary && h('p', { class: 'summary' }, summary), english, !summary && link].filter(Boolean));
  });
  return el;
}

/** Seri penceresi. nav: { items(), actions, browse(tag) } */
export function openSeries(series, nav) {
  const body = h('div', { class: 'series-body' });
  const dialog = h('dialog', { class: 'manga series', tabindex: -1, 'aria-labelledby': 'series-title', onclose: () => dialog.remove(), onclick: (e) => { if (e.target === dialog) dialog.close(); } }, body);
  const close = h('button', { type: 'button', class: 'line-btn', onclick: () => dialog.close() }, 'Kapat');

  function choices(s) {
    const mine = findMine(nav.items(), s);
    if (mine) {
      return h('div', { class: 'series-actions' },
        h('p', {}, 'Listende: ', h('strong', {}, STATUS[mine.status]), mine.progress ? `, ${fmt.format(mine.progress)}. bölüm` : ''),
        h('button', { type: 'button', class: 'seal-btn', onclick: () => { dialog.close(); nav.actions.edit(mine); } }, 'Düzenle'),
        !mine.source && h('button', { type: 'button', class: 'line-btn', onclick: () => {
          // Senin yazdığın ad, tür ve bölümler kalır; yalnızca eksikler dolar.
          const found = catalogFields(s);
          nav.actions.enrich(mine, { source: found.source, kind: found.kind, cover: found.cover, tags: found.tags, creator: mine.creator || found.creator, genre: mine.genre || found.genre, total: mine.total ?? found.total });
          dialog.close();
        } }, 'Kapağını ve bilgilerini al'), close);
    }
    const known = chaptersOf(s);
    const ref = { source: `mangabaka:${s.id}`, title: s.title };
    const limit = () => (isFree(ref) || !known ? null : Math.max(known, ...(turkishOf(s)?.found ?? []).map((f) => f.chapter)));
    const chapter = chapterField({ last: limit(), free: isFree(ref), onFree: (free) => { setFree(ref, free); chapter.limit(limit(), free); } });
    const add = (status) => () => {
      if (status === 'active' && !chapter.check()) return;
      const fields = catalogFields(s);
      nav.actions.addSeries({ ...fields, status, progress: status === 'done' ? fields.total ?? chaptersOf(s) : status === 'planned' ? null : chapter.value() });
      dialog.close();
    };
    return h('div', { class: 'series-actions' },
      chapter.el,
      h('button', { type: 'button', class: 'seal-btn', onclick: add('active') }, 'Okuyorum'),
      h('button', { type: 'button', class: 'line-btn', onclick: add('planned') }, 'Sıraya ekle'),
      h('button', { type: 'button', class: 'line-btn', onclick: add('done') }, 'Okudum'), close);
  }

  function draw(s) {
    const chapters = chaptersOf(s);
    const turkish = turkishOf(s);
    body.replaceChildren(
      h('div', { class: 'series-cover' }, coverOf(s, 260)),
      h('div', { class: 'series-head' },
        h('h2', { id: 'series-title' }, s.title),
        h('p', { class: 'series-facts' }, [KINDS[s.type], PUBLISHING[s.status], chapters && `${fmt.format(chapters)} bölüm`, s.year].filter(Boolean).join(', ')),
        turkishReady() && h('p', { class: 'series-tr' }, turkish ? turkishShort(turkish) : 'Türkçesi bulunamadı'),
        turkish?.found.map((f) => h('p', { class: 'series-tr-source' }, turkishSource(f))),
        s.authors?.length ? h('p', { class: 'series-by' }, catalogFields(s).creator) : null),
      h('div', { class: 'series-text' },
        synopsis(s),
        choices(s),
        h('div', { class: 'series-tags' }, tagLabels(s).map(([tag, label]) => h('button', { type: 'button', onclick: () => { dialog.close(); nav.browse(tag); } }, label))),
        h('p', { class: 'credit' }, h('a', { href: `https://mangabaka.org/${Number(s.id)}`, target: '_blank', rel: 'noopener' }, 'MangaBaka sayfasını aç'))));
  }

  document.body.append(dialog);
  if (series.secondary_titles) draw(series);
  else {
    body.append(h('p', { id: 'series-title' }, 'Yükleniyor…'), close);
    getSeries(series.id).then((s) => { if (dialog.open) draw(s); }).catch((e) => {
      console.error(e);
      body.replaceChildren(h('p', { id: 'series-title' }, errorText(e)), close);
    });
  }
  showDialog(dialog);
  dialog.focus(); // Telefonda klavye kendiliğinden açılmasın diye odak kutuda değil pencerede başlar.
}
