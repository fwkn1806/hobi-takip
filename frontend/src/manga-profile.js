import { h } from './dom.js';
import { brushTitle } from './manga-parts.js';
import { createPeak } from './manga-peak.js';
import { mangaStats, rankOf, RANKS } from './manga-stats.js';
import { today } from './model.js';
import { calendar, habits, levelOf, readLogs, shiftDay } from './reading-log.js';

const fmt = new Intl.NumberFormat('tr-TR');
const DAYS = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const longDay = (day) => new Date(`${day}T00:00`).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', weekday: 'long' });
const MID = matchMedia('(min-width: 700px)');
const WIDE = matchMedia('(min-width: 1100px)');

// Çerçevenin iki yanındaki altın bulut
const CLOUD = '<svg viewBox="0 0 96 46"><path d="M2 33h46c11 0 16-6 16-12 0-7-6-10-11-10-6 0-9 4-9 8s3 6 6 6 4-2 4-4"/><path d="M46 13C44 5 38 2 32 2 23 2 18 9 18 15c0 5 4 8 8 8s6-3 6-6-2-4-4-4"/><path d="M12 40h72M60 33h34M22 45h34"/></svg>';

/** Profil: dağ manzarası, rütbe, Qi ve okuma takvimi. */
export function createProfile(actions) {
  const peak = createPeak();
  const rankBox = h('div', { class: 'rank-box' });
  const facts = h('dl', { class: 'facts' });
  const grid = h('div', { class: 'cal' });
  const dayBox = h('div', { class: 'day-box' });
  const ladder = h('ol', { class: 'ladder' });
  let days = new Map();
  let picked = null; // Takvimde seçilen gün; boşsa bugün

  function drawRank(list) {
    const { chapters, series } = mangaStats(list);
    const rank = rankOf(chapters);
    peak.update(rank);
    const cloud = (side) => { const el = h('span', { class: `cloud ${side}`, 'aria-hidden': 'true' }); el.innerHTML = CLOUD; return el; };
    rankBox.replaceChildren(
      h('p', { class: 'rank-frame' }, cloud('left'), h('span', { class: 'hidden-text' }, 'Rütben: '), h('strong', {}, rank.name), cloud('right')),
      h('p', { class: 'qi-count' }, rank.goal ? `${fmt.format(chapters)} / ${fmt.format(rank.goal)} Qi` : `${fmt.format(chapters)} Qi`),
      h('div', { class: 'qi-bar', 'aria-hidden': 'true' }, h('i', { style: `width:${rank.percent}%` })),
      h('p', { class: 'qi-note' }, 'Okuduğun her bölüm bir Qi. ', rank.next ? `${rank.next} olmana ${fmt.format(rank.left)} bölüm kaldı.` : 'Murimin zirvesindesin.'));
    ladder.replaceChildren(...RANKS.map(([need, name], i) => h('li', { class: i < rank.index ? 'passed' : i === rank.index ? 'current' : null, 'aria-current': i === rank.index ? 'step' : null },
      h('strong', {}, name), h('span', {}, `${fmt.format(need)} Qi`))));
    return series;
  }

  function drawCalendar() {
    const now = today();
    const weeks = calendar(days, WIDE.matches ? 52 : MID.matches ? 32 : 17, now);
    const shown = weeks.flat().filter(Boolean);
    const busy = shown.filter((d) => d.n > 0);
    const top = busy.reduce((a, b) => (b.n > (a?.n ?? 0) ? b : a), null);
    const at = picked ?? now;
    // Ay adı, ayın ilk gününün düştüğü haftanın üstünde durur.
    const months = weeks.map((week, i) => {
      const first = week.find((d) => d?.day.endsWith('-01')) ?? (i === 0 && !weeks.slice(1, 3).some((w) => w.some((d) => d?.day.endsWith('-01'))) ? week[0] : null);
      return first && i < weeks.length - 1 ? h('span', { style: `grid-column:${i + 2}` }, new Date(`${first.day}T00:00`).toLocaleDateString('tr-TR', { month: 'short' })) : null;
    });
    grid.style.setProperty('--weeks', weeks.length);
    grid.replaceChildren(
      h('div', { class: 'cal-months', 'aria-hidden': 'true' }, months),
      h('div', { class: 'cal-grid', role: 'img', 'aria-label': busy.length ? `Son ${weeks.length} haftada ${busy.length} gün okudun. En çok okuduğun gün ${longDay(top.day)}, ${top.n} bölüm.` : `Son ${weeks.length} haftada yazılmış okuma yok.` },
        DAYS.map((d) => h('span', { class: 'cal-day' }, d)),
        weeks.map((week) => week.map((d) => h('i', d ? { class: `lv-${levelOf(d.n)}${d.day === at ? ' picked' : ''}`, 'data-day': d.day, title: `${longDay(d.day)}: ${d.n} bölüm` } : { class: 'later' })))),
      h('div', { class: 'cal-key', 'aria-hidden': 'true' }, 'Az', [0, 1, 2, 3, 4].map((n) => h('i', { class: `lv-${n}` })), 'Çok'));
    drawDay(at, now);
  }

  /** Seçili gün: kaç bölüm okunduğu ve elle düzeltme. */
  function drawDay(day, now) {
    const key = document.activeElement?.dataset?.key;
    const n = days.get(day) ?? 0;
    const go = (by) => () => { const next = shiftDay(day, by); picked = next === now ? null : next; drawCalendar(); };
    const step = (id, label, text, props) => h('button', { type: 'button', class: 'minus', 'data-key': id, 'aria-label': label, ...props }, text);
    dayBox.replaceChildren(
      step('day-back', 'Önceki gün', '‹', { onclick: go(-1) }),
      h('p', { role: 'status' }, h('strong', {}, `${fmt.format(n)} bölüm`), h('span', {}, day === now ? `Bugün, ${longDay(day)}` : longDay(day))),
      step('day-next', 'Sonraki gün', '›', { disabled: day >= now, onclick: go(1) }),
      h('div', { class: 'day-fix' },
        step('day-minus', 'O günden bir bölüm eksilt', '−', { disabled: n <= 0, onclick: () => actions.setDay(day, n - 1) }),
        step('day-plus', 'O güne bir bölüm ekle', '+', { onclick: () => actions.setDay(day, n + 1) })));
    if (key) [key, 'day-back'].map((k) => dayBox.querySelector(`[data-key="${CSS.escape(k)}"]:not(:disabled)`)).find(Boolean)?.focus({ preventScroll: true });
  }
  grid.addEventListener('click', (e) => {
    const { day } = e.target.dataset ?? {};
    if (!day) return;
    picked = day === today() ? null : day;
    drawCalendar();
  });
  for (const query of [MID, WIDE]) query.addEventListener('change', drawCalendar);

  const hint = h('p', { class: 'credit' });
  const el = h('div', { class: 'profile' },
    h('section', { class: 'peak-stage' }, peak.el, h('div', { class: 'peak-words' }, brushTitle('Profil'), rankBox)),
    h('div', { class: 'page' },
      h('section', { 'aria-labelledby': 'm-log' }, h('h2', { id: 'm-log', class: 'ruled' }, 'Okuma geçmişi'), h('div', { class: 'log' }, grid, h('div', { class: 'log-side' }, dayBox, facts)), hint),
      h('section', { 'aria-labelledby': 'm-ladder' }, h('h2', { id: 'm-ladder', class: 'ruled' }, 'Zirveye giden yol'), ladder)));

  return {
    el,
    update(list, logs) {
      days = readLogs(logs);
      const series = drawRank(list);
      const { week, streak, best } = habits(days);
      const fact = (label, value) => h('div', {}, h('dt', {}, label), h('dd', {}, value));
      facts.replaceChildren(fact('Son 7 gün', `${fmt.format(week)} bölüm`), fact('Üst üste', `${fmt.format(streak)} gün`), fact('En uzun', `${fmt.format(best)} gün`), fact('Okuduğun seri', fmt.format(series)));
      hint.textContent = days.size ? 'Serilerim’de +1’e bastıkça günün karesi koyulaşır. Yanlış bir gün varsa karesine basıp düzeltebilirsin.'
        : 'Takvim bugünden başlar: Serilerim’de +1’e her bastığında günün karesi kızarır. Daha önce okudukların Qi’na sayılır ama günü bilinmediği için burada görünmez.';
      drawCalendar();
    },
    /** Bölüm her açıldığında takvim bugünü gösterir. */
    open() { picked = null; },
  };
}
