import '@fontsource-variable/sofia-sans';
import '@fontsource-variable/sofia-sans-extra-condensed';
import './music.css';
import { h, showDialog } from './dom.js';
import { artistKey, bestSongs, buildGalaxy, LOVED, MAX_PLANETS, monthName, monthOf, topArtists, videoOf, yearsOf } from './music-model.js';
import { scoreField } from './score-field.js';
import { foldText } from './titles.js';

const BASE = ['#ff8a5c', '#3fbf9f'];
// Küçük ekranda gezegen azalır: telefonun ekran kartı rahatlar, gezegenler de seçilebilir kalır.
const planets = Math.min(innerWidth, innerHeight) < 600 ? 160 : MAX_PLANETS;
const PAGE = 120; // Ara listesinde bir seferde gösterilen şarkı
const fmt = new Intl.NumberFormat('tr-TR');
const date = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' });
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const oldFirst = (a, b) => a.createdAt - b.createdAt;

const openLink = (song) => { const video = videoOf(song); return video ? `https://music.youtube.com/watch?v=${video}` : `https://music.youtube.com/search?q=${encodeURIComponent(`${song.creator} ${song.title}`.trim())}`; };

/**
 * Müzik sayfası: aylar yörünge, şarkılar gezegen. Bir kez kurulur, veri geldikçe update() çağrılır.
 * actions: { say, add(), edit(song), rate(song), connect() }
 */
export function createMusic(actions) {
  let songs = [];
  let known = null; // Son gösterilen şarkı dizisi; aynıysa sahneye dokunulmaz.
  let music = null; // Çalma listesinin durumu
  let period = 'son';
  let galaxy = buildGalaxy([]);
  let view = { kind: 'all' };
  let open = null;
  let from = null;
  let world = null;
  let flat = false; // Üç boyutlu sahne açılamadıysa düz liste
  let building = false;
  let arriving = null;
  let rated = null; // Kaydedilmeyi bekleyen puan

  /* ---------- Sayfanın parçaları ---------- */
  const place = h('div', { class: 'm-sky' });
  const list = h('div', { class: 'm-flat', hidden: true });
  const head = h('h1', {});
  const about = h('p', { role: 'status' });
  const more = h('div', { class: 'm-acts' });
  const say = h('div', { class: 'm-say' }, head, about, more);
  const names = h('ul', {});
  const namesTitle = h('h2', {});
  const best = h('div', { class: 'm-names' }, namesTitle, names);
  const scores = h('div', { class: 'm-scores', 'aria-hidden': 'true' });
  const months = h('div', { role: 'group', 'aria-label': 'Aylar' });
  const years = h('select', { 'aria-label': 'Dönem', onchange: () => { period = years.value; refresh({ kind: 'all' }); } });
  const pause = h('button', { type: 'button', onclick: () => { world?.pause(!world.paused); drawPause(); } });
  const rail = h('div', { class: 'm-rail' }, years, months, pause);
  const find = h('button', { type: 'button', class: 'm-btn', onclick: search }, 'Ara');
  const add = h('button', { type: 'button', class: 'm-btn main', onclick: actions.add }, 'Şarkı ekle');
  const tip = h('div', { class: 'm-tip', 'aria-hidden': 'true' }, h('b', {}), h('span', {}));

  const face = h('span', { class: 'm-face', hidden: true }, h('img', { alt: '', width: 320, height: 320 }));
  const songTitle = h('h2', {});
  const who = h('button', { type: 'button', class: 'm-who', onclick: () => { const artist = artistKey(open); shut(); go({ kind: 'web', artist }); } }, h('b', {}), h('span', {}));
  const when = h('span', {});
  const score = scoreField({ onchange: rate });
  const note = h('p', { class: 'm-note' });
  const listen = h('a', { class: 'm-btn main', target: '_blank', rel: 'noopener' }, 'YouTube Music’te aç');
  const step = (by) => { const l = line(); pick(l[(l.findIndex((s) => s.id === open.id) + by + l.length) % l.length]); };
  const prev = h('button', { type: 'button', class: 'm-btn', onclick: () => step(-1) }, 'Önceki');
  const next = h('button', { type: 'button', class: 'm-btn', onclick: () => step(1) }, 'Sonraki');
  const close = h('button', { type: 'button', class: 'm-btn', onclick: shut }, 'Kapat');
  const panel = h('section', { class: 'm-song', 'aria-live': 'polite' }, h('div', {}, face, songTitle, who,
    h('p', { class: 'm-when' }, when, h('button', { type: 'button', class: 'm-link', onclick: () => { keep(); actions.edit(open); } }, 'Düzenle')), score.el, note,
    h('div', { class: 'm-row' }, listen, prev, next, close)));

  const el = h('div', { class: 'galaxy' }, place, list,
    h('div', { class: 'm-hud' }, h('nav', { class: 'm-top' }, h('a', { href: '#' }, '← Giriş'), find, add), say, best, rail),
    scores, tip, panel);

  /* ---------- Yazılar ---------- */
  // Sayılar dönemin bütün şarkılarından çıkar; kalabalık galakside hepsinin gezegeni olmayabilir.
  const inRing = (k) => galaxy.all.filter((s) => monthOf(s.createdAt) === galaxy.months[k]).sort(oldFirst);
  const byArtist = (key) => galaxy.all.filter((s) => artistKey(s) === key).sort(oldFirst);
  const favourites = () => topArtists(galaxy.all).slice(0, 5);
  const planetsOf = (key) => { const drawn = new Set(galaxy.songs.map((s) => s.song.id)); return byArtist(key).filter((s) => drawn.has(s.id)); };
  const loved = () => bestSongs(galaxy.all);
  const scene = (v) => (v.kind === 'web' ? { kind: 'web', list: planetsOf(v.artist) } : v.kind !== 'best' ? v : loved().length ? { kind: 'web', best: true, list: loved() } : { kind: 'all' });
  /** Önceki ve Sonraki'nin gezdiği şarkılar */
  const line = () => {
    const l = view.kind === 'web' ? byArtist(view.artist) : view.kind === 'best' ? loved() : [];
    return l.some((s) => s.id === open.id) ? l : inRing(galaxy.months.indexOf(monthOf(open.createdAt)));
  };
  const month = (k, short) => monthName(galaxy.months[k], { short });

  function drawPause() {
    pause.hidden = !world;
    pause.textContent = world?.paused ? 'Döndür' : 'Durdur';
  }

  function draw() {
    const top = favourites();
    const gold = view.kind === 'best' ? loved() : [];
    el.classList.toggle('best', gold.length > 0);
    scores.replaceChildren(...gold.map((s) => h('b', { 'data-id': s.id }, String(s.rating))));
    best.hidden = view.kind === 'best' ? gold.length < 2 : !(top[0]?.count > 1);
    namesTitle.textContent = gold.length ? 'Puan sırası' : 'En çok eklediklerin';
    names.replaceChildren(...gold.map((s) => h('li', {}, h('button', { type: 'button', onclick: () => pick(s) }, h('span', {}, s.title), h('small', {}, String(s.rating))))));
    if (!gold.length) names.replaceChildren(...top.map((a) => h('li', {}, h('button', {
      type: 'button', 'aria-pressed': String(view.artist === a.key), onclick: () => go(view.artist === a.key ? { kind: 'all' } : { kind: 'web', artist: a.key }),
    }, h('span', {}, a.name), h('small', {}, fmt.format(a.count))))));
    rail.hidden = !songs.length;
    const span = yearsOf(songs);
    years.hidden = period === 'son' && !(songs.length > galaxy.all.length);
    years.replaceChildren(...[['son', 'Son aylar'], ...span.map((y) => [String(y), String(y)])].map(([v, label]) => h('option', { value: v, selected: v === period }, label)));
    months.replaceChildren(...[['Hepsi', { kind: 'all' }], ['En sevdiklerim', { kind: 'best' }], ...galaxy.months.map((_, k) => [month(k, true), { kind: 'ring', k }])].map(([label, v]) => h('button', {
      type: 'button', 'aria-pressed': String(v.kind === view.kind && v.k === view.k), onclick: () => go(v),
    }, label)));
    months.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    more.replaceChildren();
    say.classList.toggle('m-tell', view.kind === 'best' && !gold.length);
    say.classList.toggle('long', view.kind === 'web' && byArtist(view.artist)[0].creator.length > 24);
    if (!songs.length) drawEmpty();
    else if (view.kind === 'all') {
      head.textContent = `${fmt.format(galaxy.months.length)} ay, ${fmt.format(galaxy.all.length)} şarkı`;
      about.textContent = flat ? 'Bu tarayıcı üç boyutlu galaksiyi çizemedi, şarkıların liste olarak duruyor.' : `Her gezegen eklediğin bir şarkı, her yörünge bir ay. En içteki ${month(0)}.${galaxy.left ? ` Kalabalık aylarda en yeniler görünüyor, öbür ${fmt.format(galaxy.left)} şarkı Ara’da.` : ''}`;
    } else if (view.kind === 'ring') {
      const l = inRing(view.k);
      const [first] = topArtists(l);
      const drawn = flat ? l.length : galaxy.songs.filter((s) => s.ring === view.k).length;
      head.textContent = month(view.k);
      about.textContent = l.length === 1 ? `Bu ay tek şarkı ekledin: ${l[0].title}.`
        : `${fmt.format(l.length)} şarkı ekledin${first?.count > 1 ? `, en çok ${first.name}` : ''}. İlki ${l[0].title}, sonuncusu ${l.at(-1).title}.${drawn < l.length ? ` En yeni ${fmt.format(drawn)} tanesi görünüyor, hepsi Ara’da.` : ''}`;
    } else if (view.kind === 'best') {
      const scope = songs.length > galaxy.all.length ? (period === 'son' ? 'Son aylarda eklediklerin içinde p' : `${period} yılında eklediklerin içinde p`) : 'P';
      head.textContent = 'En sevdiklerim';
      about.textContent = !gold.length ? `Henüz ${LOVED} ve üstü puan verdiğin şarkı yok. Bir gezegene basıp puan ver, en yüksek 10 şarkın burada parlasın.`
        : gold.length === 1 ? `${LOVED} ve üstü puan verdiğin ilk şarkı ${gold[0].title}. Puan verdikçe yanına yenileri gelir.`
          : `${scope}uanı en yüksek ${gold.length} şarkı. En yükseği ${gold[0].rating} ile ${gold[0].title}.`;
    } else {
      const l = byArtist(view.artist);
      const names = [...new Set(l.map((s) => monthName(monthOf(s.createdAt))))];
      head.textContent = l[0].creator;
      about.textContent = `${fmt.format(l.length)} şarkı${l.length <= 4 ? `: ${l.map((s) => s.title).join(', ')}` : `, sonuncusu ${l.at(-1).title}`}. ${names.length > 1 ? `${names[0]} ile ${names.at(-1)} arasında` : `Hepsini ${names[0]} ayında`} ekledin.`;
    }
    const bad = music && (!['none', 'ok'].includes(music.status) || music.missing.length > 0);
    if (songs.length && (bad || music?.status === 'none') && view.kind === 'all') more.append(h('button', { type: 'button', class: 'm-link', onclick: actions.connect }, music?.missing.length ? 'Bir çalma listen okunamadı, nedenine bak' : bad ? 'Çalma listen yenilenemedi, nedenine bak' : 'Çalma listeni bağla, şarkılar kendiliğinden gelsin'));
    drawPause();
    if (flat && gold.length) list.replaceChildren(...gold.map((s) => row(s, list)));
    else if (flat) rows(list, '', PAGE, view.kind === 'ring' ? inRing(view.k) : view.kind === 'web' ? byArtist(view.artist) : songs);
  }

  function drawEmpty() {
    const waiting = !music;
    const linked = music?.status === 'ok' || music?.status === 'empty';
    head.textContent = waiting ? 'Şarkıların geliyor' : 'Galaksin boş';
    about.textContent = waiting ? 'Bir saniye sürer.' : linked ? 'Çalma listen bağlı ama içinde şarkı yok. Eklediğin ilk şarkı burada bir gezegen olacak.'
      : 'YouTube Music’teki bir çalma listeni bağla, eklediğin her şarkı burada bir gezegen olsun. İstersen şarkıları tek tek de ekleyebilirsin.';
    if (!waiting && !linked) more.append(h('button', { type: 'button', class: 'm-btn main', onclick: actions.connect }, 'Çalma listemi bağla'));
  }
  function swap() {
    say.classList.remove('fresh');
    void say.offsetWidth;
    say.classList.add('fresh');
  }

  /* ---------- Gezinme ---------- */
  function go(to) {
    view = to;
    world?.skip();
    world?.show(scene(to));
    draw();
    swap();
  }

  /** Puan kısa bir süre bekletilir; ok tuşuyla art arda değişince her adım ayrı kaydedilmez. */
  function rate(rating) {
    clearTimeout(rated?.timer);
    rated = { song: { ...open, rating }, timer: setTimeout(keep, 500) };
  }
  function keep() {
    if (!rated) return;
    const { song, timer } = rated;
    clearTimeout(timer);
    rated = null;
    actions.rate(song);
  }
  function fill(song) {
    open = song;
    songTitle.textContent = song.title;
    songTitle.className = song.title.length > 60 ? 'longer' : song.title.length > 18 ? 'long' : '';
    const n = song.creator ? byArtist(artistKey(song)).length : 0;
    who.hidden = !song.creator;
    who.firstChild.textContent = song.creator;
    who.lastChild.textContent = n > 1 ? `${fmt.format(n)} şarkısını göster` : '';
    who.disabled = n < 2;
    when.textContent = `${date.format(song.createdAt)} günü ekledin.`;
    score.value = rated?.song.id === song.id ? rated.song.rating : song.rating;
    note.hidden = !song.note;
    note.textContent = song.note;
    listen.href = openLink(song);
    prev.disabled = next.disabled = line().length < 2;
    if (flat) { const video = videoOf(song); face.hidden = !video; if (video) face.firstChild.src = song.cover; }
  }
  function pick(song) {
    keep();
    // Görünen dönemde olmayan şarkı aramadan açılabilir: önce onun yılına geçilir.
    if (!galaxy.songs.some((s) => s.song.id === song.id)) {
      if (!buildGalaxy(songs, { period, planets, must: song.id }).songs.some((s) => s.song.id === song.id)) period = String(new Date(song.createdAt).getFullYear());
      refresh({ kind: 'all' }, song.id);
    }
    const first = !open;
    if (first) from = document.activeElement;
    fill(song);
    world?.skip();
    world?.open(song);
    panel.classList.remove('on');
    void panel.offsetWidth;
    panel.classList.add('on');
    el.classList.add('opened');
    if (first) close.focus({ preventScroll: true, focusVisible: false });
  }
  function shut() {
    if (!open) return;
    keep();
    open = null;
    world?.close();
    panel.classList.remove('on');
    el.classList.remove('opened');
    (from?.isConnected && from !== document.body ? from : place.firstChild ?? find)?.focus?.({ preventScroll: true, focusVisible: false });
  }

  /* ---------- Listeler ---------- */
  function row(s, into) {
    const video = videoOf(s);
    return h('button', { type: 'button', class: 'm-item', onclick: () => { into.closest('dialog')?.close(); pick(s); } },
      video ? h('img', { src: `https://i.ytimg.com/vi/${video}/mqdefault.jpg`, alt: '', width: 52, height: 52, loading: 'lazy' }) : h('i', {}, s.title.slice(0, 1).toLocaleUpperCase('tr')),
      h('span', {}, h('b', {}, s.title), h('small', {}, s.creator)), s.rating > 0 && h('em', {}, String(s.rating)));
  }
  function rows(into, query, limit, from = songs) {
    const q = foldText(query.trim());
    const hit = from.filter((s) => foldText(`${s.creator} ${s.title}`).includes(q)).sort((a, b) => oldFirst(b, a));
    const out = [];
    let last = '';
    for (const s of hit.slice(0, limit)) {
      const m = monthOf(s.createdAt);
      if (m !== last) { out.push(h('h3', {}, monthName(m))); last = m; }
      out.push(row(s, into));
    }
    if (!hit.length) out.push(h('p', {}, songs.length ? `“${query.trim()}” bulunamadı. Sanatçının ya da şarkının adından bir parça yazmayı dene.` : 'Galaksinde henüz şarkı yok.'));
    if (hit.length > limit) out.push(h('button', { type: 'button', class: 'm-btn', onclick: () => rows(into, query, limit + PAGE, from) }, `${fmt.format(hit.length - limit)} şarkı daha`));
    into.replaceChildren(...out);
  }
  function search() {
    const result = h('div', { class: 'm-list' });
    const input = h('input', { id: 'm-find', type: 'search', autocomplete: 'off', enterkeyhint: 'search', oninput: () => { rows(result, input.value, PAGE); result.scrollTop = 0; } });
    const dialog = h('dialog', { class: 'm-dialog', 'aria-label': 'Şarkı ara', onclose: () => dialog.remove(), onclick: (e) => { if (e.target === dialog) dialog.close(); } },
      h('div', { class: 'm-sheet' }, h('div', { class: 'm-find' }, h('label', { for: 'm-find' }, 'Şarkı ya da sanatçı ara'), h('div', {}, input, h('button', { type: 'button', class: 'm-btn', onclick: () => dialog.close() }, 'Kapat'))), result));
    rows(result, '', PAGE);
    document.body.append(dialog);
    showDialog(dialog);
    input.focus();
  }

  /* ---------- Sahne ---------- */
  function refresh(to = view, must = open?.id ?? arriving) {
    const month0 = view.kind === 'ring' ? galaxy.months[view.k] : null;
    galaxy = buildGalaxy(songs, { period, planets, must });
    // Halkalı gezegen: en çok eklediğin sanatçılardan biri (en az üç şarkı).
    const ringed = new Set(favourites().filter((a) => a.count >= 3).map((a) => a.key));
    world?.set(galaxy.songs.map(({ song, ring }) => ({ song, ring, ringed: ringed.has(artistKey(song)) })).reverse(), galaxy.months.map((_, k) => month(k, true)), arriving);
    if (world) arriving = null;
    // Yeni bir ay başlayınca halkaların sırası kayar; açık olan ay açık kalır.
    let now = to;
    if (now.kind === 'ring' && now === view) { const k = galaxy.months.indexOf(month0); now = k < 0 ? { kind: 'all' } : { kind: 'ring', k }; }
    if (now.kind === 'web' && !byArtist(now.artist).length) now = { kind: 'all' };
    view = now;
    world?.show(scene(view));
    draw();
  }

  async function build() {
    if (building || world || flat) return;
    building = true;
    const canvas = h('canvas', { tabindex: 0, 'aria-label': 'Müzik galaksisi. Sağ ve sol ok tuşlarıyla döner. Şarkılara Ara düğmesindeki listeden de ulaşabilirsin.' });
    try {
      const [{ createGalaxy }, { coverOf }] = await Promise.all([import('./galaxy.js'), import('./galaxy-cover.js'),
        // Ay adları ve kapaksız gezegenler bu yazıyla çizilir; gecikirse sahne beklemez.
        Promise.race([document.fonts.load("800 104px 'Sofia Sans Extra Condensed Variable'", 'Aralık ğşİ').catch(() => {}), new Promise((r) => { setTimeout(r, 1500); })])]);
      place.replaceChildren(canvas);
      world = createGalaxy(canvas, {
        base: BASE, calm: calm.matches, cover: coverOf, on: {
          pick, empty: () => { if (open) shut(); else if (view.kind !== 'all') go({ kind: 'all' }); },
          hover(song, x, y) {
            tip.classList.toggle('on', !!song);
            if (!song) return;
            if (tip.dataset.id !== song.id) { tip.dataset.id = song.id; tip.firstChild.textContent = song.title; tip.lastChild.textContent = song.creator; }
            const w = tip.offsetWidth;
            tip.style.transform = `translate(${Math.min(innerWidth - w - 8, Math.max(8, x - w / 2))}px, ${Math.max(8, y - tip.offsetHeight - 10)}px)`;
          },
          scores(list) {
            for (const b of scores.children) {
              const at = list.find((a) => a.id === b.dataset.id);
              b.style.opacity = at?.o ?? 0;
              if (at) b.style.transform = `translate(${at.x}px, ${at.y}px) translateX(-50%)`;
            }
          },
          landed: (song) => actions.say(`${song.title}, ${monthName(monthOf(song.createdAt))} yörüngesine yerleşti.`),
          tone: (color) => el.style.setProperty('--a', color),
          lost() { world?.dispose(); world = null; place.replaceChildren(); setTimeout(() => { if (el.isConnected) build(); }, 600); },
        },
      });
      el.galaxy = world; // Denemeler sahneye buradan ulaşır.
    } catch (e) {
      console.warn('Üç boyutlu sahne açılamadı:', e.message);
      flat = true;
      place.replaceChildren();
      list.hidden = false;
      el.classList.add('flat');
    }
    building = false;
    refresh();
    if (open) world?.open(open);
    if (!el.isConnected) world?.sleep();
  }

  addEventListener('pagehide', keep);
  document.addEventListener('keydown', (e) => {
    if (!el.isConnected || document.querySelector('dialog[open]') || (e.target.matches('input, select, textarea') && !(e.key === 'Escape' && panel.contains(e.target)))) return;
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (by) { e.preventDefault(); if (open) { if (line().length > 1) step(by); } else world?.turn(by); }
    if (e.key === 'Escape') { if (open) shut(); else if (view.kind !== 'all') go({ kind: 'all' }); }
  });

  return {
    el,
    /** list: bütün müzik kayıtları (çalma listesindekilerle). state: çalma listesinin durumu, yüklenirken null. */
    update(list, state) {
      build();
      world?.wake();
      const same = list === known && state === music;
      music = state;
      known = list;
      if (same) return;
      songs = list;
      if (open) {
        const fresh = songs.find((s) => s.id === open.id);
        if (fresh) { refresh(); fill(fresh); return; }
        shut();
      }
      refresh();
    },
    /** Yeni şarkı bir sonraki update'te kuyruklu yıldızla gelir. */
    arrive(song) {
      arriving = song.id;
      if (open) shut();
      view = { kind: 'all' };
      if (!buildGalaxy([...songs, song], { period, planets, must: song.id }).songs.some((s) => s.song.id === song.id)) period = String(new Date(song.createdAt).getFullYear());
    },
    pick,
    leave() { world?.sleep(); tip.classList.remove('on'); },
  };
}
