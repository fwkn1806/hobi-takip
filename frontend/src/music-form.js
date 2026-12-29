import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import './music.css';
import { h, showDialog } from './dom.js';
import { normalizeItem, today } from './model.js';
import { coverUrl, dayOf, playlistIdOf, songId, videoIdOf, videoOf } from './music-model.js';
import { askSong } from './music-data.js';

const LINK_HINT = 'YouTube Music’te şarkıyı aç, Paylaş’a bas, bağlantıyı kopyala.';

/** Yandan açılan koyu pencere. Müzik sayfasının bütün pencereleri bunu kullanır. */
export function sideDialog(title, body, { onclose } = {}) {
  const id = `m-${Math.random().toString(36).slice(2)}`;
  const dialog = h('dialog', { class: 'm-dialog', 'aria-labelledby': id, onclose: () => { dialog.remove(); onclose?.(); }, onclick: (e) => { if (e.target === dialog) dialog.close(); } },
    h('div', { class: 'm-sheet' },
      h('div', { class: 'm-head' }, h('h2', { id }, title), h('button', { type: 'button', class: 'm-btn', onclick: () => dialog.close() }, 'Kapat')),
      body));
  document.body.append(dialog);
  showDialog(dialog);
  return dialog;
}

/**
 * Şarkı penceresi: yeni şarkı ya da düzenleme.
 * actions: { save(item, isNew), remove(item), has(id), listed(id), connect() }. listed, şarkının çalma listesinden geldiğini söyler.
 */
export function openSongForm(item, actions, { title: startTitle = '' } = {}) {
  let video = item ? videoOf(item) : null;
  let looking = 0;
  const field = (label, input, hint) => h('label', { class: 'm-field' }, h('span', {}, label), input, hint);
  const link = h('input', { name: 'link', autocomplete: 'off', inputmode: 'url', enterkeyhint: 'next', placeholder: 'music.youtube.com/watch?v=…' });
  const linkNote = h('small', { role: 'status' }, LINK_HINT);
  const title = h('input', { name: 'title', required: true, maxlength: 200, autocomplete: 'off', value: item?.title ?? startTitle });
  const artist = h('input', { name: 'creator', maxlength: 200, autocomplete: 'off', value: item?.creator ?? '' });
  const day = h('input', { name: 'day', type: 'date', max: today(), value: item ? dayOf(item.createdAt) : today() });
  const note = h('textarea', { name: 'note', rows: 3, maxlength: 2000, placeholder: 'Bu şarkı sana neyi hatırlatıyor?' });
  note.value = item?.note ?? '';
  const face = h('span', { class: 'm-planet', 'aria-hidden': 'true' });
  const listed = item && actions.listed(item.id);

  function drawFace() {
    // YouTube, kapağı olmayan şarkıda hata yerine 120 piksellik gri bir resim verir.
    face.replaceChildren(video ? h('img', { src: coverUrl(video), alt: '', width: 150, height: 150, onload: (e) => { if (e.target.naturalWidth <= 120) e.target.remove(); }, onerror: (e) => e.target.remove() }) : '');
  }
  async function look() {
    const text = link.value.trim();
    const id = videoIdOf(text);
    const turn = ++looking;
    if (!id) {
      video = item ? videoOf(item) : null;
      drawFace();
      linkNote.textContent = !text ? LINK_HINT
        : /[?&]list=/.test(text) && playlistIdOf(text) ? 'Bu bir çalma listesi. Listenin tamamını aşağıdaki “Çalma listemi bağla” ile getirebilirsin.'
        : 'Bu bir YouTube şarkı bağlantısına benzemiyor.';
      return;
    }
    if (id === video) return;
    video = id;
    drawFace();
    linkNote.textContent = 'Şarkının adına bakılıyor…';
    const found = await askSong(id);
    if (turn !== looking) return;
    linkNote.textContent = found ? 'Bulundu. Ad yanlışsa düzeltebilirsin.' : 'Adı alınamadı, aşağıya kendin yaz.';
    if (found) { title.value = found.title; artist.value = found.artist; }
  }
  link.addEventListener('input', look);

  const stars = h('fieldset', { class: 'm-field' }, h('legend', {}, 'Puanım'), h('div', { class: 'm-stars' }, [1, 2, 3, 4, 5].map((n) => h('label', {},
    h('input', { type: 'radio', name: 'rating', value: n, checked: item?.rating === n }), h('span', {}, String(n))))));
  // Aynı puana yeniden basmak puanı siler.
  let rating = item?.rating ?? 0;
  stars.addEventListener('click', (e) => {
    if (e.target.name !== 'rating') return;
    if (rating === Number(e.target.value)) { e.target.checked = false; rating = 0; } else rating = Number(e.target.value);
  });
  const more = [field('Eklediğim gün', day), stars, field('Notum', note)];
  const linkField = field(item ? 'YouTube bağlantısı' : 'Şarkının bağlantısı', link, linkNote);

  const form = h('form', { method: 'dialog', class: 'm-form' },
    face,
    !item && linkField, field('Şarkı', title), field('Sanatçı', artist),
    item ? more : h('details', {}, h('summary', {}, 'Tarih, puan ve not'), more),
    item && h('details', {}, h('summary', {}, video ? 'Kapağı değiştir' : 'Kapak ekle'), linkField),
    h('div', { class: 'm-acts' },
      h('button', { type: 'submit', class: 'm-btn main' }, item ? 'Kaydet' : 'Galaksiye ekle'),
      item && !listed && h('button', { type: 'button', class: 'm-btn', onclick: () => { dialog.close(); actions.remove(item); } }, 'Sil')),
    listed && h('p', { class: 'm-soft' }, 'Bu şarkı çalma listenden geliyor. Listeden çıkarırsan buradan da kaybolur.'),
    !item && actions.connect && h('div', { class: 'm-hint' }, h('p', {}, 'Tek tek uğraşmak istemezsen bir çalma listeni bağla, eklediğin her şarkı kendiliğinden gelsin.'),
      h('button', { type: 'button', class: 'm-btn', onclick: () => { dialog.close(); actions.connect(); } }, 'Çalma listemi bağla')));

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!title.value.trim()) { title.focus(); return; }
    const id = item?.id ?? (video ? songId(video) : crypto.randomUUID());
    dialog.close();
    if (!item && actions.has(id)) return;
    const date = day.value && day.value <= today() ? day.value : today();
    const createdAt = item && dayOf(item.createdAt) === date ? item.createdAt : date === today() ? Date.now() : new Date(`${date}T12:00:00`).getTime();
    const status = item?.status ?? 'done';
    actions.save(normalizeItem({
      ...item, id, type: 'muzik', status, title: title.value, creator: artist.value, note: note.value, rating,
      cover: video ? coverUrl(video) : item?.cover ?? '', createdAt, updatedAt: Date.now(), finishedAt: status === 'done' ? date : null,
    }), !item);
  });

  drawFace();
  const dialog = sideDialog(item ? 'Şarkıyı düzenle' : 'Şarkı ekle', form);
  if (!item) (startTitle ? artist : link).focus();
}
