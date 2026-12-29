// Profil'in dağ manzarası ve zirveye çıkan altın yol. Telefon ve geniş ekran için iki ayrı sahne vardır;
// yolun noktaları o sahnenin görselindeki konumlardır.
import tall from './art/dag-dikey.webp';
import tallFront from './art/dag-dikey-on.webp';
import wide from './art/dag-genis.webp';
import wideFront from './art/dag-genis-on.webp';
import { h } from './dom.js';

// Telefon sahnesindeki yol; her rütbenin durduğu nokta stops'ta.
const CLIMB = [[199, 318], [245, 298], [268, 283], [270, 262], [275, 254], [302, 241], [319, 233], [344, 219], [351, 206], [348, 199], [333, 189], [326, 178], [343, 166], [361, 155], [362, 149], [347, 138]];
const TALL = { name: 'tall', size: [408, 452], points: [[160, 338], ...CLIMB], stops: [0, 1, 2, 5, 9, 12, 16], unit: 1, moon: [308, 120, 67], homes: [[347, 277], [245, 221], [350, 115]] };
// Geniş sahnede dağ sağdadır, yol ustanın durduğu kayalıktan başlayıp sis denizini geçer.
const across = ([x, y]) => [924 + x * 1.416, y * 1.416];
const WIDE = {
  name: 'wide', size: [1536, 640], points: [[700, 494], [772, 520], [858, 530], [946, 516], [1034, 490], [1116, 474], ...CLIMB.map(across)], stops: [0, 3, 7, 10, 14, 17, 21],
  unit: 1.5, moon: [...across([308, 120]), 95], homes: TALL.homes.map(across),
};
const LIT_AT = [2, 3, 5]; // Evlerin ışığı bu rütbelerde yanar.

/** Yolun başından itibaren uzunluklar. */
function lengths(points) {
  const out = [0];
  for (let i = 1; i < points.length; i++) out.push(out[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  return out;
}

/** Rütbeye ve bir sonrakine ne kadar kaldığına göre yoldaki yerin: { at: [x, y], walked: geçilen noktalar } */
function placeOnPath({ points, stops }, index, percent) {
  const far = lengths(points);
  const from = far[stops[index]];
  const to = far[stops[index + 1] ?? stops[index]];
  const goal = from + (to - from) * (percent / 100);
  let i = 0;
  while (i < points.length - 2 && far[i + 1] < goal) i++;
  const t = far[i + 1] > far[i] ? Math.min(1, (goal - far[i]) / (far[i + 1] - far[i])) : 0;
  const at = [0, 1].map((k) => points[i][k] + (points[i + 1][k] - points[i][k]) * t);
  return { at, walked: [...points.slice(0, i + 1), at] };
}

function drawPath(scene, index, percent) {
  const { points, stops, size, unit: u, moon, homes, name } = scene;
  const { at, walked } = placeOnPath(scene, index, percent);
  const line = (list) => list.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ');
  const [mx, my, mr] = moon;
  const open = (kind) => `<svg class="peak-path ${name} ${kind}" viewBox="0 0 ${size.join(' ')}" preserveAspectRatio="${name === 'wide' ? 'xMaxYMid' : 'xMidYMid'} slice">`;
  // Işık ve ay görselin üstüne karıştırılır; tarayıcı bunu ancak ayrı bir çizim olunca yapar.
  return `${index === stops.length - 1 ? `${open('blood')}<circle cx="${mx}" cy="${my}" r="${mr}" fill="#e2443a"/></svg>` : ''}
    ${open('light')}<defs><radialGradient id="moon-${name}"><stop offset=".45" stop-color="#ffe9b0" stop-opacity=".55"/><stop offset="1" stop-color="#ffe9b0" stop-opacity="0"/></radialGradient>
      <radialGradient id="lamp-${name}"><stop offset="0" stop-color="#ffb84d" stop-opacity=".8"/><stop offset="1" stop-color="#ff9a2e" stop-opacity="0"/></radialGradient></defs>
      ${index < stops.length - 1 ? `<circle class="moon-light" cx="${mx}" cy="${my}" r="${mr * 2}" fill="url(#moon-${name})"/>` : ''}
      ${homes.map(([x, y], i) => (index >= LIT_AT[i] ? `<circle cx="${x}" cy="${y}" r="${26 * u}" fill="url(#lamp-${name})"/>` : '')).join('')}</svg>
    ${open('trail')}<defs><radialGradient id="dark-${name}"><stop offset=".5" stop-color="#131d2c"/><stop offset="1" stop-color="#131d2c" stop-opacity="0"/></radialGradient></defs>
    ${homes.map(([x, y], i) => (index >= LIT_AT[i] ? '' : `<ellipse cx="${x}" cy="${y}" rx="${(i === 2 ? 13 : 21) * u}" ry="${(i === 2 ? 6 : 11) * u}" fill="url(#dark-${name})"/>`)).join('')}
    <polyline class="ahead" points="${line(points)}" stroke-width="${1.3 * u}" stroke-dasharray="${1 * u} ${4.5 * u}"/>
    <g class="walked"><polyline points="${line(walked)}" stroke-width="${1.7 * u}"/>
      ${stops.map((p, i) => `<circle class="${i <= index ? 'reached' : 'closed'}" cx="${points[p][0].toFixed(1)}" cy="${points[p][1].toFixed(1)}" r="${(i <= index ? 4.6 : 3.6) * u}" stroke-width="${1.3 * u}"/>`).join('')}</g>
    <g transform="translate(${at.map((n) => n.toFixed(1)).join(' ')})"><circle class="here-glow" r="${13 * u}"/><circle class="here" r="${5.6 * u}" stroke-width="${1.6 * u}"/></g></svg>`;
}

const layer = (cls, big, small, props) => h('picture', { class: cls }, h('source', { media: '(min-width: 700px)', srcset: big }), h('img', { src: small, alt: '', draggable: 'false', ...props }));

/** Dağ sahnesi. update(rütbe) yolu, evlerin ışığını, sisi ve ayı rütbeye göre yeniler. */
export function createPeak() {
  const path = h('div', { class: 'peak-overlay' });
  const el = h('div', { class: 'peak', 'aria-hidden': 'true' },
    layer('peak-back', wide, tall, { fetchpriority: 'high' }), h('i', { class: 'fog fog-far' }), path, h('i', { class: 'fog fog-near' }), layer('peak-front', wideFront, tallFront));
  let now = '';
  return {
    el,
    update({ index, percent }) {
      const key = `${index}:${percent.toFixed(1)}`;
      if (key === now) return;
      now = key;
      el.style.setProperty('--rise', ((index + percent / 100) / 6).toFixed(3));
      path.innerHTML = drawPath(TALL, index, percent) + drawPath(WIDE, index, percent);
    },
  };
}
