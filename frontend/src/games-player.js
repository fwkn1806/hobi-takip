// Oyuncu profili: Steam profilindeki gibi kim olduğun, ne oynadığın, başarımların ve kartlarının seviyesi.
import { h } from './dom.js';
import { libraryParts, playerStats, steamId, TIERS } from './games-model.js';
import { heroOf } from './games-data.js';
import { BACK, dayText, hoursText, percentText, picture, scoreText } from './games-card.js';
import { timeAgo } from './manga-stats.js';

const whole = new Intl.NumberFormat('tr-TR');
const TOP = 8;
const BACKLOG = 12;

export function createPlayer({ links, unplayed }) {
  const el = h('main', { class: 'p-page' });
  let drawnFor = null;

  /** Yatay çubuk: en uzunu tam genişliktir, değer yanında yazar. */
  const bar = (value, max) => h('span', { class: 'p-bar', 'aria-hidden': 'true' }, h('i', { style: `width:${Math.max(1, (value / max) * 100)}%` }));
  const part = (title, note, ...children) => h('section', { class: 'p-part' }, h('div', { class: 'p-title' }, h('h2', {}, title), note && h('p', {}, note)), children);

  function banner(s, library) {
    const who = library?.player;
    const hero = s.games[0]?.hours ? heroOf(s.games[0]) : '';
    const face = h('span', { class: 'p-face' });
    if (who?.avatar) face.append(h('img', { src: who.avatar, alt: '', width: 184, height: 184, referrerpolicy: 'no-referrer', onerror: () => { face.innerHTML = BACK; } }));
    else face.innerHTML = BACK;
    return h('header', { class: 'p-banner' },
      hero && h('span', { class: 'p-hero', 'aria-hidden': 'true' }, h('img', { src: hero, alt: '', onerror: (e) => e.target.remove() })),
      face,
      h('div', { class: 'p-who' }, h('h1', {}, who?.name || 'Oyuncu profilim'),
        h('p', {}, who?.since ? `${dayText(who.since * 1000)} gününden beri Steam’de` : 'Kartlarından çıkan istatistikler'),
        !library?.games && library && h('button', { type: 'button', class: 'g-btn small', onclick: links }, 'Steam’i bağla')),
      who?.level != null && h('p', { class: 'p-level' }, h('span', {}, 'Steam seviyesi'), h('strong', {}, String(who.level))));
  }

  function recent(library) {
    const games = (library?.games ?? []).filter((g) => g.playedAt).slice(0, 5);
    if (!games.length) return '';
    const two = games.length && library.games.reduce((sum, g) => sum + (g.recent ?? 0), 0);
    return part('Son oynadıkların', two ? `Son iki haftada ${hoursText(two)} saat` : 'Son iki haftada oyun açmadın',
      h('ul', { class: 'p-recent' }, games.map((g) => {
        const feats = library.feats.get(steamId(g));
        const icons = [...(feats?.best ?? [])].sort((a, b) => b.at - a.at).filter((f) => f.icon).slice(0, 5);
        return h('li', {},
          h('span', { class: 'p-cover' }, picture(g)),
          h('div', { class: 'p-game' }, h('strong', {}, g.title), h('span', {}, [`${hoursText(g.hours)} saat`, g.recent && `iki haftada ${hoursText(g.recent)}`, `son oynama ${timeAgo(g.playedAt)}`].filter(Boolean).join(', '))),
          feats?.total > 0 && h('div', { class: 'p-feats' }, h('span', { class: 'p-line' }, 'Başarımlar', h('strong', {}, `${feats.done} / ${feats.total}`)), bar(feats.done, feats.total),
            icons.length > 0 && h('span', { class: 'p-icons' }, icons.map((f) => h('img', { src: f.icon, alt: f.name, title: f.name, width: 32, height: 32, loading: 'lazy', onerror: (e) => e.target.remove() })))));
      })));
  }

  /** Kitaplıkta duran ama hiç açılmamış oyunların kapakları. */
  function backlog(library) {
    const games = libraryParts(library?.games ?? []).unplayed;
    if (!games.length) return '';
    return part('Hiç oynamadıkların', `Kitaplığında ${whole.format(games.length)} oyun seni bekliyor`,
      h('ul', { class: 'p-wait' }, games.slice(0, BACKLOG).map((g) => h('li', { title: g.title }, h('span', { class: 'p-cover', role: 'img', 'aria-label': g.title }, picture(g))))),
      h('button', { type: 'button', class: 'g-btn', onclick: unplayed }, games.length > BACKLOG ? 'Hepsini gör ve albüme ekle' : 'Albüme ekle'));
  }

  function draw(items, library) {
    const s = playerStats(items, library);
    const top = s.games.filter((g) => g.hours > 0).slice(0, TOP);
    const number = (value, label) => h('div', {}, h('dd', {}, value), h('dt', {}, label));
    const most = Math.max(...s.tiers, 1);
    const connected = !!library?.games;
    el.replaceChildren(
      banner(s, library),
      !top.length ? h('p', { class: 'p-none' }, 'Henüz oynanmış bir oyunun yok. Kart ekledikçe burası dolacak.') : h('div', { class: 'p-body' },
        h('div', {},
          recent(library),
          part('En çok oynadıkların', '', h('ol', { class: 'p-bars' }, top.map((g) => h('li', {}, h('span', { class: 'p-mini' }, picture(g)), h('span', { class: 'p-line' }, h('span', {}, g.title), h('strong', {}, `${hoursText(g.hours)} saat`)), bar(g.hours, top[0].hours))))),
          s.rarest.length > 0 && part('En nadir başarımların', 'Yanındaki sayı, oyunu oynayanların yüzde kaçında olduğu', h('ul', { class: 'p-rare' }, s.rarest.map((f) => h('li', {},
            f.icon ? h('img', { src: f.icon, alt: '', width: 64, height: 64, loading: 'lazy', onerror: (e) => e.target.replaceWith(h('i')) }) : h('i'), h('div', {}, h('strong', {}, f.name), h('span', {}, f.game)), h('b', {}, percentText(f.percent)))))),
          backlog(library),
          connected && library.featsState === 'private' && h('p', { class: 'p-note' }, 'Steam başarımlarını göstermedi. Steam gizlilik ayarlarında “Oyun ayrıntıları” herkese açık olunca burada görünürler.')),
        h('aside', {},
          h('dl', { class: 'p-numbers' },
            number(hoursText(s.hours), 'saat oynadın'), number(whole.format(s.played), connected ? `oyun oynadın, kitaplığında ${whole.format(s.games.length)} var` : 'oyun oynadın'),
            s.feats > 0 && number(whole.format(s.feats), 'başarım açtın'), s.perfect > 0 && number(whole.format(s.perfect), 'oyunun bütün başarımları tamam'),
            number(whole.format(s.finished), 'oyun bitirdin'), s.rating !== null && number(scoreText(s.rating), 'ortalama puanın')),
          part('Kartlarının seviyesi', '', h('ul', { class: 'p-tiers' }, TIERS.map((t, i) => h('li', { 'data-tier': t.id }, h('i', { class: 'p-chip', 'aria-hidden': 'true' }), h('span', {}, t.name, h('small', {}, t.from ? `${t.from} saat ve üstü` : `${TIERS[1].from} saatten az`)), bar(s.tiers[i], most), h('strong', {}, String(s.tiers[i])))).reverse())),
          s.genres.length > 1 && part('Türlere göre saat', '', h('ul', { class: 'p-bars thin' }, s.genres.map(([name, hours]) => h('li', {}, h('span', { class: 'p-line' }, h('span', {}, name), h('strong', {}, hoursText(hours))), bar(hours, s.genres[0][1]))))))));
  }

  return {
    el,
    update(items, library) {
      if (drawnFor?.items === items && drawnFor.library === library) return;
      drawnFor = { items, library };
      draw(items, library);
    },
  };
}
