import { h, showDialog } from './dom.js';
import { normalizeItem, today } from './model.js';
import { gameTags, isEndless, platformOf, PLATFORMS, steamLink } from './games-model.js';
import { loadCatalog, rememberHeroes, steamCover } from './games-data.js';
import { createCard } from './games-card.js';

const PLACES = { active: 'Masada', planned: 'Destede', done: 'Albümde' };
const WORDS = ['Puan vermedin', 'Vakit kaybı', 'İdare eder', 'Güzel', 'Çok iyi', 'Efsane'];

/**
 * Oyun kartı penceresi: solda kartın kendisi durur ve yazdıkça değişir.
 * actions: { save(item, isNew), remove(item) }. start yeni kartın bilinen bilgileridir (ad, yer, süre).
 */
export function openGameForm(item, actions, start = {}) {
  const from = item ?? normalizeItem({ type: 'oyun', status: 'active', ...start, title: start.title || 'Yeni kart' });
  const field = (label, input, hint) => h('label', { class: 'g-field' }, h('span', {}, label), input, hint && h('small', {}, hint));
  const choice = (name, options, checked) => h('div', { class: 'g-choice', role: 'radiogroup' }, Object.entries(options).map(([v, label]) => h('label', {},
    h('input', { type: 'radio', name, value: v, checked: v === checked }), h('span', {}, label))));
  const platforms = Object.fromEntries(Object.entries(PLATFORMS).filter(([p]) => p !== 'telefon' || platformOf(from) === p));
  const number = (name, value, max, attrs) => h('input', { name, type: 'number', min: 0, max, step: 'any', inputmode: 'decimal', value: value ?? '', ...attrs });

  const title = h('input', { name: 'title', required: true, maxlength: 200, autocomplete: 'off', value: item?.title ?? start.title ?? '' });
  const hours = number('progress', from.progress, 50000);
  const total = number('total', from.total, 2000, { placeholder: 'Bilmiyorsan boş bırak' });
  const finishedAt = h('input', { name: 'finishedAt', type: 'date', max: today(), value: from.finishedAt ?? '' });
  const store = h('input', { name: 'store', autocomplete: 'off', placeholder: 'store.steampowered.com/app/…' });
  const storeNote = h('small', {}, 'Yapıştırırsan kapağı Steam’den gelir.');
  const note = h('textarea', { name: 'note', rows: 2, maxlength: 2000, placeholder: 'Aklında ne kaldı?' });
  note.value = from.note;
  const word = h('small', {});
  const totalField = field('Kaç saatte biter?', total);
  const dateField = field('Bitirdiğim gün', finishedAt, 'Hatırlamıyorsan boş bırak.');

  const form = h('form', { method: 'dialog', class: 'g-form' },
    field('Oyunun adı', title),
    h('fieldset', {}, h('legend', {}, 'Kart nerede dursun?'), choice('status', PLACES, from.status)),
    h('fieldset', {}, h('legend', {}, 'Nerede oynuyorsun?'), choice('platform', platforms, platformOf(from) || (item ? '' : 'steam'))),
    h('fieldset', {}, h('legend', {}, 'Oyunun sonu var mı?'), choice('end', { var: 'Sonu var', yok: 'Sonu yok' }, isEndless(from) ? 'yok' : 'var')),
    h('div', { class: 'g-pair' }, field('Oynadığım saat', hours), totalField, dateField),
    h('fieldset', {}, h('legend', {}, 'Puanım'), h('div', { class: 'g-stars' }, choice('rating', Object.fromEntries([1, 2, 3, 4, 5].map((n) => [n, String(n)])), String(from.rating)), word)),
    field('Notum', note),
    h('details', {}, h('summary', {}, 'Kapak ve diğer bilgiler'),
      h('label', { class: 'g-field' }, h('span', {}, 'Steam mağaza adresi'), store, storeNote),
      h('div', { class: 'g-pair' }, field('Tür', h('input', { name: 'genre', maxlength: 60, autocomplete: 'off', value: from.genre })), field('Yapımcı', h('input', { name: 'creator', maxlength: 200, autocomplete: 'off', value: from.creator })))),
    h('div', { class: 'g-foot' },
      item && h('button', { type: 'button', class: 'g-link', onclick: () => { dialog.close(); actions.remove(item); } }, 'Kartı sil'),
      h('button', { type: 'button', class: 'g-btn', onclick: () => dialog.close() }, 'Vazgeç'),
      h('button', { type: 'submit', class: 'g-btn main' }, item ? 'Kaydet' : 'Kartı yap')));

  // Aynı puana yeniden basmak puanı siler.
  let rating = from.rating;
  for (const input of form.querySelectorAll('input[name=rating]')) {
    input.addEventListener('click', () => {
      if (rating === Number(input.value)) { input.checked = false; rating = 0; } else rating = Number(input.value);
      draw();
    });
  }

  let cover = { cover: from.cover, source: from.source };
  const card = createCard(() => card.flip());

  function read() {
    const data = Object.fromEntries(new FormData(form));
    const endless = data.end === 'yok';
    return normalizeItem({
      ...from, ...data, ...cover, title: title.value.trim() || 'Adsız kart', rating,
      total: endless ? null : data.total || null, tags: gameTags({ platform: data.platform, endless }),
    });
  }
  function draw() {
    const next = read();
    totalField.hidden = isEndless(next) || next.status === 'done';
    dateField.hidden = next.status !== 'done';
    word.textContent = WORDS[rating];
    card.paint(next);
  }
  form.addEventListener('input', (e) => {
    if (e.target === store) {
      const id = steamLink(store.value);
      cover = id ? { cover: steamCover(id), source: `steam:${id}` } : { cover: from.cover, source: from.source };
      storeNote.textContent = store.value && !id ? 'Bu bir Steam oyun adresine benzemiyor.' : id ? 'Kapak Steam’den alındı.' : 'Yapıştırırsan kapağı Steam’den gelir.';
      // Yeni oyunların kapağı kendine özel bir adreste durur; katalog biliyorsa oradan alınır.
      if (id) loadCatalog().then((c) => {
        const game = c.steam.find((g) => g.source === `steam:${id}`);
        if (!game || cover.source !== game.source) return;
        rememberHeroes([game]);
        cover = { cover: game.cover, source: game.source };
        for (const key of ['genre', 'creator']) if (!form.elements[key].value) form.elements[key].value = game[key];
        if (!title.value.trim()) title.value = game.title;
        draw();
      });
    }
    if (e.target.name === 'status' && e.target.value === 'done' && !finishedAt.value && !item) finishedAt.value = today();
    draw();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!title.value.trim()) { title.focus(); return; }
    dialog.close();
    actions.save({ ...read(), id: item?.id ?? crypto.randomUUID(), createdAt: item?.createdAt ?? Date.now(), updatedAt: Date.now() }, !item);
  });

  const dialog = h('dialog', { class: 'g-dialog g-edit', 'aria-labelledby': 'game-title', onclose: () => dialog.remove(), onclick: (e) => { if (e.target === dialog) dialog.close(); } },
    h('div', { class: 'g-sheet' },
      h('div', { class: 'g-stage' }, card.el),
      h('div', { class: 'g-side' },
        h('div', { class: 'g-head' }, h('h2', { id: 'game-title' }, item ? 'Kartı düzenle' : 'Yeni kart'), h('button', { type: 'button', class: 'g-close', 'aria-label': 'Kapat', onclick: () => dialog.close() }, '×')),
        form)));
  draw();
  document.body.append(dialog);
  showDialog(dialog);
  if (!item && !title.value) title.focus();
}
