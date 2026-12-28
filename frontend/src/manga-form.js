import { h, showDialog } from './dom.js';
import { KINDS, normalizeItem, today, TYPES } from './model.js';
import { catalogFields, chaptersOf } from './catalog.js';
import { chapterField } from './chapter-field.js';
import { coverImg } from './cover.js';
import { findSeries, isFree, lastChapter, rejectMatch, setFree } from './latest.js';
import { GENRES } from './manga-tags.js';
import { hash, scrollArt } from './ink.js';
import { turkishOf, turkishSource } from './turkish.js';

const wait = (ms) => new Promise((done) => setTimeout(done, ms));

const PETALS = Array.from({ length: 5 }, (_, i) => {
  const a = (i * 72 - 90) * (Math.PI / 180);
  return `<circle cx="${(20 + Math.cos(a) * 9.4).toFixed(1)}" cy="${(20 + Math.sin(a) * 9.4).toFixed(1)}" r="7.6"/>`;
}).join('');

/** Puan: beş erik çiçeği. Seçili çiçeğe yeniden basmak puanı siler. */
function blossoms(rating) {
  const el = h('div', { class: 'blossoms', role: 'radiogroup', 'aria-label': 'Puan' });
  const word = h('span', { class: 'blossom-word' });
  const inputs = [1, 2, 3, 4, 5].map((n) => h('input', {
    type: 'radio', name: 'rating', value: n, checked: n === rating, 'aria-label': `5 üzerinden ${n}`,
    onchange: () => set(n), onclick: () => { if (rating === n) set(0); },
  }));
  function set(n) {
    rating = n;
    inputs.forEach((input, i) => {
      input.checked = i + 1 === n;
      input.parentElement.classList.toggle('on', i < n);
    });
    word.textContent = ['Puan vermedin', 'Vakit kaybı', 'İdare eder', 'Güzel', 'Çok iyi', 'Efsane'][n];
  }
  el.append(...inputs.map((input) => {
    const flower = h('span', { 'aria-hidden': 'true' });
    flower.innerHTML = `<svg viewBox="0 0 40 40"><g>${PETALS}</g><circle class="heart" cx="20" cy="20" r="4.2"/></svg>`;
    return h('label', {}, input, flower);
  }), word);
  set(rating);
  return { el, value: () => rating };
}

/**
 * Manga kaydı penceresi: açılmış bir parşömen.
 * actions: { save(item, isNew), remove(item), swap(type, title) }. swap yalnızca rafta, yeni kayıtta başka hobiye geçmek içindir.
 */
export function openMangaForm(item, actions, title = '') {
  const start = item ?? { title, creator: '', genre: '', status: 'active', rating: 0, note: '', source: '', kind: '', cover: '', tags: [] };
  let found = null; // Katalogda bulunan seri; kaydederken kapağı ve bilgileri de eklenir.
  let looked = item?.title ?? title; // En son aranan ad
  let search = Promise.resolve();
  let status = start.status;
  let finishedAt = start.finishedAt ?? '';

  const name = h('input', { name: 'title', required: true, maxlength: 200, autocomplete: 'off', value: start.title, oninput: () => { clearTimeout(typing); typing = setTimeout(look, 600); } });
  const creator = h('input', { name: 'creator', maxlength: 200, autocomplete: 'off', value: start.creator });
  const genre = h('input', { name: 'genre', maxlength: 60, list: 'manga-genres', autocomplete: 'off', value: start.genre });
  const total = h('input', { name: 'total', type: 'number', min: 0, max: 100000, step: 1, inputmode: 'numeric', value: start.total ?? '' });
  const note = h('textarea', { name: 'note', rows: 3, maxlength: 2000, placeholder: 'Nerede kaldın, neyi sevdin?' });
  note.value = start.note;
  const chapter = chapterField({ value: start.progress ?? '', onFree: (free) => { setFree(current(), free); draw(); } });
  const rating = blossoms(start.rating);
  let typing;

  const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
  const totalField = field('Toplam bölüm (biliyorsan)', total);
  const date = h('input', { name: 'finishedAt', type: 'date', value: finishedAt, oninput: (e) => { finishedAt = e.target.value; } });
  const dateField = field('Bitirdiğim gün (bilmiyorsan boş bırak)', date);
  const turkish = h('div', { class: 'entry-tr' });
  const cover = h('div', { class: 'entry-cover' });
  const match = h('div', { class: 'entry-match', 'aria-live': 'polite' });
  const tokens = h('div', { class: 'tokens', role: 'radiogroup', 'aria-label': 'Durum' }, Object.entries(TYPES.kitap.status).map(([v, label]) => h('label', {},
    h('input', { type: 'radio', name: 'status', value: v, checked: v === status, onchange: () => pick(v) }), h('span', {}, label))));

  function pick(next) {
    status = next;
    if (next === 'done') {
      const end = limitNow() ?? (Number(total.value) || null);
      if (end && !(Number(chapter.value()) >= end)) chapter.set(end);
      if (!finishedAt) finishedAt = date.value = today();
    }
    draw();
  }

  const current = () => ({ source: found ? `mangabaka:${found.id}` : start.source, title: name.value.trim() || start.title });
  const limitNow = () => (current().title ? lastChapter(current()) : null);

  function draw() {
    const { source, title: heading } = current();
    const src = found ? catalogFields(found).cover : start.cover;
    if (src) cover.replaceChildren(coverImg(src, 230));
    else { cover.innerHTML = scrollArt(heading || 'Yeni seri'); }
    const limit = limitNow();
    chapter.limit(limit, isFree(current()));
    chapter.el.hidden = status === 'planned';
    totalField.hidden = limit !== null;
    dateField.hidden = status !== 'done';
    const sources = turkishOf({ source, title: heading })?.found ?? [];
    turkish.replaceChildren(...(sources.length ? [h('strong', {}, 'Türkçesi'), ...sources.map((f) => h('p', {}, turkishSource(f)))] : []));
    match.replaceChildren(...(found ? [
      h('p', {}, 'Katalogda bulundu: ', h('strong', {}, [found.title, KINDS[found.type], chaptersOf(found) && `${chaptersOf(found)} bölüm`].filter(Boolean).join(', ')), '. Kapağı ve bilgileri de eklenecek.'),
      h('button', { type: 'button', class: 'quiet', onclick: () => { found = null; rejectMatch(current()); draw(); } }, 'Bu seri değil'),
    ] : []));
  }

  /** Seriyi katalogda arar: bağlıysa son bölümünü tazeler, değilse adından bulmayı dener. */
  function look() {
    const { source, title: heading } = { source: start.source, title: name.value.trim() };
    if (!source && heading.length < 2) { found = null; draw(); return; }
    looked = heading;
    const mine = search = (async () => {
      const series = await findSeries({ source, title: heading }).catch((e) => { console.warn(e); return null; });
      if (search !== mine || !dialog.open) return;
      found = source ? null : series;
      draw();
    })();
  }

  const about = h('div', { class: 'entry-about' }, field('Adı', name),
    h('div', { class: 'pair' }, field('Yazar veya çizer', creator), field('Tür', genre)),
    h('datalist', { id: 'manga-genres' }, GENRES.map(([, label]) => h('option', { value: label }))));

  const saveBtn = h('button', { type: 'submit', class: 'seal-btn' }, item ? 'Kaydet' : 'Listeme ekle');
  const form = h('form', { method: 'dialog', class: 'entry', novalidate: true },
    h('div', { class: 'entry-side' }, cover, turkish),
    h('div', { class: 'entry-main' },
      !item && actions.swap && h('div', { class: 'swap' }, h('span', {}, 'Manga'), Object.entries(TYPES).filter(([k]) => k !== 'kitap').map(([k, t]) => h('button', { type: 'button', class: 'quiet', onclick: () => { dialog.close(); actions.swap(k, name.value); } }, t.label))),
      item ? h('div', { class: 'entry-head' }, h('h2', { id: 'entry-title' }, start.title), start.creator && h('p', {}, start.creator)) : h('h2', { id: 'entry-title' }, 'Yeni seri'),
      !item && about, match, tokens, chapter.el, totalField, dateField,
      h('div', { class: 'entry-rating' }, h('span', { class: 'field-name', 'aria-hidden': 'true' }, 'Puanım'), rating.el),
      h('label', { class: 'field' }, h('span', {}, 'Notum'), note),
      item && h('details', {}, h('summary', {}, 'Adını, yazarını ve türünü düzenle'), about),
      h('div', { class: 'entry-actions' },
        item && h('button', { type: 'button', class: 'quiet remove', onclick: () => { dialog.close(); actions.remove(item); } }, 'Sil'),
        h('button', { type: 'button', class: 'quiet', onclick: () => dialog.close() }, 'Vazgeç'), saveBtn)));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!name.reportValidity()) return;
    // Son bölüm hâlâ aranıyorsa kısa bir süre beklenir; bağlantı yoksa kayıt engellenmez.
    clearTimeout(typing);
    if (name.value.trim() !== looked) look();
    saveBtn.disabled = true;
    await Promise.race([search, wait(4000)]);
    saveBtn.disabled = false;
    if (!dialog.open) return;
    if (status !== 'planned' && !chapter.check()) return;
    const fields = found ? catalogFields(found) : {};
    const next = normalizeItem({
      ...start, ...(found && { source: fields.source, kind: fields.kind, cover: fields.cover, tags: fields.tags }),
      type: 'kitap', title: name.value, creator: creator.value.trim() || fields.creator, genre: genre.value.trim() || fields.genre,
      status, rating: rating.value(), note: note.value, finishedAt, progress: chapter.value(), total: total.value || fields.total, updatedAt: Date.now(),
    });
    if (!next) { name.focus(); return; }
    dialog.close();
    actions.save(next, !item);
  });

  const dialog = h('dialog', { class: 'manga unrolled', tabindex: -1, 'aria-labelledby': 'entry-title', onclose: () => { clearTimeout(typing); dialog.remove(); } },
    h('div', { class: `parchment silk-${hash(start.title || 'Yeni seri') % 5}` }, form));
  draw();
  document.body.append(dialog);
  showDialog(dialog);
  if (item || title) look();
  if (!item && matchMedia('(pointer: fine)').matches) name.focus();
  else dialog.focus(); // Telefonda klavye kendiliğinden açılmasın.
}
